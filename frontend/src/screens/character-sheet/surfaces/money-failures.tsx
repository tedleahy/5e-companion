import { StyleSheet, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { MoneyWrite } from '@/api/character-sheet-writes';
import type { WriteFailure } from '@/api/character-writer';
import { ApiError } from '@/api/client';
import { COINS } from '@/components/sheet-blocks/coin-tiles';
import { WarningStrip } from '@/components/warning-strip';
import { useAnnouncement } from '@/hooks/use-announcement';
import { useCharacterWriter } from '@/hooks/use-character-writer';

/**
 * A strip for each coin whose last change wasn't saved, or may not have been. Nothing here sends one
 * again, because a spend whose reply was lost could already have been made.
 *
 * @param props.sheet - The character, whose sheet is in the query cache.
 */
export function MoneyFailures({ sheet }: { sheet: CharacterSheet }) {
    const [{ failures }] = useCharacterWriter(sheet.id);
    const strips = COINS.flatMap(([coin]) => {
        const failure = failures[`money/${coin}`];
        return failure ? [{ coin, ...failureText(failure, sheet) }] : [];
    });
    useAnnouncement(strips.map(({ lead, detail }) => `${lead} ${detail}`).join(' ') || null);

    return strips.map(({ coin, lead, detail }) => (
        <View key={coin} role="alert" style={styles.strip}>
            <WarningStrip lead={lead} detail={detail} inBlock />
        </View>
    ));
}

/** What happened to a change to money, and what the player can rely on now. */
function failureText({ reason, error, body }: WriteFailure, { money }: CharacterSheet) {
    const { kind, coin, amount } = body as MoneyWrite;
    const change = kind === 'gain' ? 'added' : 'spent';
    const lost = `${amount} ${coin} may already be ${change}.`;
    const notMade = `${amount} ${coin} wasn't ${change}.`;

    switch (reason) {
        case 'unconfirmed':
            return {
                lead: lost,
                detail: `The connection dropped. There is ${money[coin]} ${coin} now, so check before trying again.`,
            };
        case 'unreachable':
            return {
                lead: lost,
                detail: 'The connection dropped, so the balance here may be out of date.',
            };
        // A browser can send a request again by itself when the connection drops. Rails refuses the
        // second one as stale, although the first was saved.
        case 'stale':
            return {
                lead: `${amount} ${coin} may not have been ${change}.`,
                detail: `The sheet had changed. There is ${money[coin]} ${coin} now, so check before trying again.`,
            };
        case 'refused':
            return { lead: notMade, detail: refusalText(error) };
    }
}

/** Why Rails refused a change. Only a 422 has a sentence for the player. */
function refusalText(error: Error | null) {
    const status = error instanceof ApiError ? error.status : null;
    if (status === 422) return error!.message;
    return status === 401 ? "You're not signed in." : 'Something went wrong.';
}

const styles = StyleSheet.create({ strip: { marginTop: 10 } });
