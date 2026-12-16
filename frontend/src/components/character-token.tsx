import { StyleSheet, Text, View } from 'react-native';

import { initial } from '@/characters/display';
import { colors, fonts, offsetShadow, onInk, typography } from '@/theme';

type CharacterTokenProps = {
    name: string | null;
    size?: 56 | 64;
    draft?: boolean;
    ink?: string;
    level?: number;
    onPlate?: boolean;
};

/**
 * A round token showing the first letter of a name. The letter is decoration: the name beside the
 * token is what screen readers announce. On the character sheet it takes the character's stored
 * hex ink, a contrast-targeted initial, an optional level badge, and a card ring when sitting on
 * the structural plate.
 *
 * @param props.name - The character name, or null for an unnamed draft with an empty token.
 * @param props.size - The token diameter in points. A 64-point token uses the larger initial.
 * @param props.draft - Whether to draw an outlined draft ring instead of a filled character token.
 * @param props.ink - Stored hex fill color for a sheet token. Defaults to structural ink.
 * @param props.level - Total character level for the lower-right badge; omitted when unset or zero.
 * @param props.onPlate - Whether to draw a 2-point card ring so a structural token stays visible on
 *   the structural plate.
 */
export function CharacterToken({
    name,
    size = 56,
    draft = false,
    ink,
    level,
    onPlate = false,
}: CharacterTokenProps) {
    const fill = ink ?? colors.structural;
    const initialColor = ink ? onInk(ink, colors.paper) : colors.onStructural;
    const showLevel = level !== undefined && level > 0 && !draft;

    return (
        <View
            style={[
                styles.token,
                { width: size, height: size },
                draft
                    ? styles.draftToken
                    : [
                          styles.characterToken,
                          { backgroundColor: fill },
                          onPlate && styles.onPlateShadow,
                      ],
            ]}
        >
            <Text
                aria-hidden
                maxFontSizeMultiplier={1.3}
                style={[
                    size === 64 ? typography.initialDesktop : typography.initialPhone,
                    draft ? styles.draftInitial : { color: initialColor },
                ]}
            >
                {initial(name)}
            </Text>
            {showLevel && (
                <View aria-hidden style={styles.levelBadge}>
                    <Text maxFontSizeMultiplier={1.3} style={styles.levelDigit}>
                        {level}
                    </Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    token: {
        position: 'relative',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 999,
    },
    characterToken: {
        backgroundColor: colors.structural,
        boxShadow: offsetShadow(4, 'accent'),
    },
    // A structural token on a structural plate disappears without a card ring separating them.
    onPlateShadow: {
        boxShadow: `0 0 0 2px ${colors.card}, ${offsetShadow(4, 'accent')}`,
    },
    draftToken: {
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(4, 'rule'),
    },
    draftInitial: {
        color: colors.structural,
    },
    levelBadge: {
        position: 'absolute',
        bottom: -7,
        right: -7,
        width: 23,
        height: 23,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        boxShadow: `0 0 0 2px ${colors.structural}`,
    },
    levelDigit: {
        fontFamily: fonts.bold,
        fontSize: 11.5,
        lineHeight: 11.5,
        color: colors.text,
    },
});
