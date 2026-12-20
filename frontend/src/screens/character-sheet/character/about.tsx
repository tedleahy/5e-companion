import { StyleSheet, Text, View } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import { alignmentLabel, firstName } from '@/characters/display';
import { Heading } from '@/components/heading';
import { Block } from '@/components/sheet-blocks/block';
import { LabeledValues } from '@/components/sheet-blocks/labeled-values';
import { colors, fonts } from '@/theme';

/**
 * Who the character is: short facts, then a paragraph for each longer one. Leaves out whatever the
 * player hasn't written, and draws nothing when that's all of it.
 */
export function About({ sheet: { name, alignment, profile } }: { sheet: CharacterSheet }) {
    const facts = written([
        ['Alignment', alignment && alignmentLabel(alignment)],
        ['Age', profile.age],
        ['Height', profile.height],
        ['Appearance', profile.appearance],
    ]);
    const paragraphs = written([
        ['Personality traits', profile.personality_traits],
        ['Ideals', profile.ideals],
        ['Bonds', profile.bonds],
        ['Flaws', profile.flaws],
        ['Allies', profile.allies],
        ['Enemies', profile.enemies],
    ]);
    if (facts.length === 0 && paragraphs.length === 0) return null;

    return (
        <Block title={`About ${firstName(name)}`}>
            {facts.length > 0 && <LabeledValues values={facts} />}
            {paragraphs.map(({ label, value }, index) => (
                <View
                    key={label}
                    testID="paragraph"
                    style={(facts.length > 0 || index > 0) && styles.ruled}
                >
                    <Heading level={3} style={styles.heading}>
                        {label}
                    </Heading>
                    <Text style={styles.text}>{value}</Text>
                </View>
            ))}
        </Block>
    );
}

/** Keeps the fields that have a value, in order. The API can send empty text as well as null. */
function written(fields: [label: string, value: string | null][]) {
    return fields.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

const styles = StyleSheet.create({
    ruled: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1.5,
        borderTopColor: colors.rule,
    },
    heading: {
        marginBottom: 3,
        fontFamily: fonts.bold,
        fontSize: 11.5,
        color: colors.structural,
    },
    text: {
        fontFamily: fonts.medium,
        fontSize: 12.5,
        lineHeight: 18.75,
        color: colors.text,
    },
});
