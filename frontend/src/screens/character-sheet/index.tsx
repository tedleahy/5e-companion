import { Link } from 'expo-router';
import { useRef } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, MissingConfigError } from '@/api/client';
import { SecondaryButton } from '@/components/buttons';
import { Paper } from '@/components/paper';
import { useCharacterSheet } from '@/hooks/use-character-sheet';
import {
    FailedNotice,
    Loading,
    MessageBody,
    MisconfiguredNotice,
    Notice,
    SignedOutNotice,
} from '@/screens/characters/list-messages';

import { Plate } from './plate';

/**
 * One character's sheet. A sheet that has loaded stays on screen when refreshing it fails, so a
 * player doesn't lose it in the middle of a session.
 *
 * @param props.id - The character's id from the URL, which may not be a real one.
 */
export function CharacterSheetScreen({ id }: { id: string }) {
    const { data, error, refetch } = useCharacterSheet(id);
    const body = useRef<ViewInstance>(null);

    const retry = () => {
        // The spinner replaces Try again, and on the web a focused button that goes drops focus to
        // the top of the page. The space around both stays, so it takes focus instead.
        if (Platform.OS === 'web') body.current?.focus();
        void refetch();
    };

    return (
        <Paper>
            <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
                <ScrollView contentContainerStyle={styles.grow}>
                    <Plate title={data?.name ?? 'Character'} />
                    <View ref={body} tabIndex={-1} style={[styles.body, styles.grow]}>
                        {!data && <MissingSheet error={error} onRetry={retry} />}
                    </View>
                </ScrollView>
            </SafeAreaView>
        </Paper>
    );
}

type MissingSheetProps = {
    error: Error | null;
    onRetry: () => void;
};

/**
 * What stands in for a sheet that hasn't arrived.
 *
 * @param props.error - Why it can't arrive, or null while it loads.
 * @param props.onRetry - Repeats the request, for the Try again button.
 */
function MissingSheet({ error, onRetry }: MissingSheetProps) {
    if (!error) return <Loading status="Loading character…" />;

    if (error instanceof MissingConfigError) {
        return <MisconfiguredNotice variable={error.variable} />;
    }

    const status = error instanceof ApiError ? error.status : null;
    if (status === 401) return <SignedOutNotice />;
    if (status === 404) return <NotFoundNotice />;

    return <FailedNotice title="Couldn't load this character" onRetry={onRetry} />;
}

/**
 * The notice for a 404. The API answers the same way whether the character never existed, was
 * deleted or is someone else's, so the copy names every case and confirms none.
 */
function NotFoundNotice() {
    return (
        <Notice title="Character not found">
            <MessageBody>
                The link may be wrong, or the character may have been deleted or belong to another
                account.
            </MessageBody>
            <Link href="/" dismissTo asChild>
                <SecondaryButton
                    label="Back to characters"
                    size="medium"
                    role="link"
                    style={styles.backToCharacters}
                />
            </Link>
        </Notice>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    // Lets the loading spinner center itself in the space the sheet will fill.
    grow: {
        flexGrow: 1,
    },
    body: {
        paddingTop: 17,
        paddingHorizontal: 12,
        paddingBottom: 16,
        // It only takes focus from Try again, so a ring around it would mean nothing. The browser's
        // own ring has the style auto, which ignores the width.
        outlineStyle: 'solid',
        outlineWidth: 0,
    },
    backToCharacters: {
        alignSelf: 'flex-start',
        marginTop: 14,
    },
});
