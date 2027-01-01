import { StyleSheet, Text, View } from 'react-native';

import type { CastingSource, Resource, SheetClass, Spell } from '@/api/character-sheet';
import {
    castingTiles,
    numberWord,
    ordinal,
    resourceSummary,
    restLabel,
} from '@/characters/display';
import { SecondaryButton } from '@/components/buttons';
import { Heading } from '@/components/heading';
import { NumberTiles } from '@/components/sheet-blocks/number-tiles';
import { ResourceRow } from '@/components/sheet-blocks/resource-row';
import { RowText } from '@/components/sheet-blocks/row-text';
import type { Counter } from '@/hooks/use-counters';
import { useStackedRows } from '@/hooks/use-text-scale';
import { colors, offsetShadow, typography } from '@/theme';

type CastingCardProps = {
    source: CastingSource;
    classes: SheetClass[];
    resources: Counter[];
    spells: Spell[];
    sideBySide?: boolean;
};

/**
 * One spellcasting statistics card on the Spells tab: the source's name and detail, its ability,
 * save DC and attack tiles, and any preparation count or source-specific uses. Shared spell slot
 * levels live in their own block below the cards.
 *
 * @param props.source - The casting source to render.
 * @param props.classes - The character's classes, used to name a subclass's always-prepared spells.
 * @param props.resources - The resources the card may count, resolved through
 *   `source.resource_ids`.
 * @param props.spells - The character's spells, used to name a single-use casting resource's spell.
 * @param props.sideBySide - Whether it shares a row with another card. It takes half the row, with
 *   Change under the prepared total and each hint under its uses.
 */
export function CastingCard({
    source,
    classes,
    resources,
    spells,
    sideBySide = false,
}: CastingCardProps) {
    const enlarged = useStackedRows();
    const stacked = enlarged || sideBySide;
    const resourcesById = new Map(resources.map((resource) => [resource.id, resource]));
    const cardResources = source.resource_ids
        .map((id) => resourcesById.get(id))
        .filter((resource): resource is Counter =>
            Boolean(resource && resource.kind !== 'spell_slots'),
        );
    const hasRows = source.preparation !== null || cardResources.length > 0;

    return (
        <View testID="casting-card" style={[styles.card, sideBySide ? styles.half : styles.full]}>
            <View style={styles.head}>
                <Heading level={2} style={[typography.rowName, styles.name]}>
                    {source.name}
                </Heading>
                <Text style={[typography.rowSummary, styles.detail]}>{source.detail}</Text>
            </View>
            <View style={styles.stats}>
                <NumberTiles tiles={castingTiles(source)} />
            </View>
            {hasRows && (
                <View style={styles.rows}>
                    {source.preparation && (
                        <View
                            testID="preparation-row"
                            style={[styles.prepRow, stacked && styles.prepRowStacked]}
                        >
                            <RowText
                                {...preparationCopy(source.name, source.preparation, classes)}
                                stacked={stacked}
                            />
                            <SecondaryButton
                                label="Change"
                                aria-label={`Change prepared ${source.name} spells`}
                                size="medium"
                            />
                        </View>
                    )}
                    {cardResources.map((resource, index) => (
                        <ResourceRow
                            key={resource.id}
                            {...cardResourceText(source, resource, spells)}
                            current={resource.current}
                            maximum={resource.maximum}
                            unlimited={resource.unlimited}
                            onChange={resource.onChange}
                            failure={resource.failure}
                            ruled={source.preparation !== null || index > 0}
                            summaryBelow={sideBySide}
                        />
                    ))}
                </View>
            )}
        </View>
    );
}

/**
 * Formats the preparation count and any always-prepared subclass note for a preparing caster.
 *
 * @param sourceName - The casting card's name, matched against `classes` to pick up the subclass.
 * @param preparation - The preparation counts from the casting source.
 * @param classes - The character's classes.
 */
function preparationCopy(
    sourceName: string,
    preparation: NonNullable<CastingSource['preparation']>,
    classes: SheetClass[],
) {
    const { prepared, limit, always_prepared } = preparation;
    const name = limit === null ? `${prepared} prepared` : `${prepared} of ${limit} prepared`;
    if (always_prepared <= 0) return { name, summary: null };

    const subclass = classes.find((cls) => cls.name === sourceName)?.subclass_name;
    const label = subclass ?? 'always-prepared';
    const summary =
        always_prepared === 1
            ? `Plus 1 ${label} spell, which doesn't count`
            : `Plus ${always_prepared} ${label} spells, which don't count`;
    return { name, summary };
}

/**
 * A count as a resource title, such as `Two slots`, with counts up to ten spelled out.
 *
 * @param count - How many there are.
 * @param noun - The singular noun, which gets an `s` for any count but one.
 */
function countTitle(count: number, noun: string): string {
    const word = numberWord(count);
    return `${word[0].toUpperCase()}${word.slice(1)} ${count === 1 ? noun : `${noun}s`}`;
}

/**
 * Writes a resource's title and subtitle for inside a casting card, avoiding repeating the card's
 * own name when the resource shares it.
 *
 * @param source - The casting card hosting the resource.
 * @param resource - The non-slot resource referenced by `source.resource_ids`.
 * @param spells - The character's spells, checked to name a once-per-rest casting's spell.
 */
function cardResourceText(source: CastingSource, resource: Resource, spells: Spell[]) {
    const { kind, name, maximum, unlimited, reset_on, slot_level } = resource;

    if (kind === 'pact_magic') {
        const title = !unlimited && maximum !== null ? countTitle(maximum, 'slot') : 'Pact slots';
        const summary =
            slot_level !== null
                ? `Always cast at ${ordinal(slot_level)} level, ${restLabel(reset_on).toLowerCase()}`
                : resourceSummary(resource);
        return { name: title, summary };
    }

    const title =
        name !== source.name
            ? name
            : !unlimited && maximum !== null
              ? countTitle(maximum, 'casting')
              : 'Uses';

    if (!unlimited && maximum === 1 && (reset_on === 'short_rest' || reset_on === 'long_rest')) {
        const matchingSpells = spells.filter(({ paths }) =>
            paths.some((path) => path.uses_resource_id === resource.id),
        );
        if (matchingSpells.length === 1) {
            return {
                name: title,
                summary: `${matchingSpells[0].name}, once per ${restLabel(reset_on).toLowerCase()}`,
            };
        }
    }

    return { name: title, summary: resourceSummary(resource) };
}

const styles = StyleSheet.create({
    card: {
        paddingVertical: 10,
        paddingHorizontal: 11,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    full: {
        width: '100%',
    },
    // Too wide for three in a row, and growing evenly makes two equal cards.
    half: {
        flexGrow: 1,
        flexBasis: '40%',
    },
    head: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        columnGap: 8,
    },
    name: {
        color: colors.text,
    },
    detail: {
        marginLeft: 'auto',
        color: colors.dim,
    },
    stats: {
        marginTop: 9,
    },
    rows: {
        // Matches the mockup's transparent top border and padding under the stat tiles.
        marginTop: 22,
    },
    prepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingBottom: 11,
    },
    prepRowStacked: {
        flexDirection: 'column',
        alignItems: 'flex-start',
    },
});
