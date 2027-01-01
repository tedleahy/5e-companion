import { StyleSheet, View } from 'react-native';

import type { CharacterSheet, Resource, Spell } from '@/api/character-sheet';
import { ordinal } from '@/characters/display';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { FindField } from '@/components/find-field';
import { Block } from '@/components/sheet-blocks/block';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useCharacterSearch } from '@/hooks/use-character-search';
import { useCounters } from '@/hooks/use-counters';
import { useStackedRows } from '@/hooks/use-text-scale';

import { NoMatches } from '../no-matches';
import { CastingCard } from './casting-card';
import { SpellSlotsBlock } from './spell-slots-block';

type SpellGroup = {
    level: number | null;
    spells: Spell[];
};

/**
 * The Spells tab: casting cards, shared spell slots, a live find field, and castable spells
 * grouped by level in the API's order. A wide sheet shows Play beside it, so there the shared slots are
 * left to Play's Resources. Casting cards always count their own uses.
 */
export function SpellsTab({ sheet }: { sheet: CharacterSheet }) {
    const [search, setSearch] = useCharacterSearch(sheet.id);
    const layout = useBreakpoint();
    const enlarged = useStackedRows();
    const besidePlay = layout !== 'phone';
    // A portrait tablet's columns are as narrow as a phone.
    const sideBySide =
        sheet.spellcasting.length > 1 && besidePlay && layout !== 'tablet' && !enlarged;

    // An odd last card has a row to itself.
    const pairedCards = sheet.spellcasting.length - (sheet.spellcasting.length % 2);

    const prepares = sheet.spellcasting.some(({ preparation }) => preparation !== null);
    const resources = useCounters(sheet, { besidePlay });
    const slotResources = resources.filter(({ kind }) => kind === 'spell_slots');
    const castableSpells = sheet.spells.filter(({ paths }) =>
        paths.some(({ prepared }) => prepared),
    );
    const trimmed = search.trim();
    const visibleSpells = trimmed
        ? castableSpells.filter(({ name }) => name.toLowerCase().includes(trimmed.toLowerCase()))
        : castableSpells;
    const groups = groupSpellsByLevel(visibleSpells);
    const noMatches =
        groups.length > 0
            ? null
            : prepares
              ? `No prepared spells match “${trimmed}”`
              : `No spells match “${trimmed}”`;

    return (
        <>
            {sheet.spellcasting.length > 0 && (
                <View
                    testID="casting-cards"
                    style={[styles.cards, sideBySide && styles.sideBySide]}
                >
                    {sheet.spellcasting.map((source, index) => (
                        <CastingCard
                            key={source.id}
                            source={source}
                            classes={sheet.classes}
                            resources={resources}
                            spells={sheet.spells}
                            sideBySide={sideBySide && index < pairedCards}
                        />
                    ))}
                </View>
            )}
            {!besidePlay && slotResources.length > 0 && <SpellSlotsBlock slots={slotResources} />}
            {castableSpells.length > 0 && (
                <>
                    <FindField
                        value={search}
                        placeholder={prepares ? 'Find a prepared spell' : 'Find a spell'}
                        onChangeText={setSearch}
                        onClear={() => setSearch('')}
                    />
                    <NoMatches message={noMatches} />
                    {groups.map(({ level, spells }) => (
                        <Block
                            key={level === null ? 'other' : String(level)}
                            title={levelTitle(level)}
                            note={levelNote(level, spells, resources)}
                        >
                            {spells.map((spell, index) => (
                                <ActionRow
                                    key={spell.paths[0]?.id ?? spell.name}
                                    name={spell.name}
                                    summary={spell.summary}
                                    marks={spell.marks}
                                    ruled={index > 0}
                                />
                            ))}
                        </Block>
                    ))}
                </>
            )}
        </>
    );
}

/** Groups spells by level while preserving the API's order of both levels and spells. */
function groupSpellsByLevel(spells: Spell[]): SpellGroup[] {
    const groups = new Map<number | null, Spell[]>();
    for (const spell of spells) {
        const list = groups.get(spell.level);
        if (list) list.push(spell);
        else groups.set(spell.level, [spell]);
    }
    return [...groups.entries()].map(([level, list]) => ({ level, spells: list }));
}

function levelTitle(level: number | null): string {
    if (level === null) return 'Other spells';
    if (level === 0) return 'Cantrips';
    return `${ordinal(level)} level`;
}

/**
 * The dim note at the right of a spell level's heading: "At will" for cantrips, the remaining
 * slots for a slot level, or "Cast at Nth" when Pact magic upcasts spells in that block.
 */
function levelNote(
    level: number | null,
    spells: Spell[],
    resources: Resource[],
): string | undefined {
    if (level === null) return undefined;
    if (level === 0) return 'At will';

    const slot = resources.find(
        ({ kind, slot_level }) => kind === 'spell_slots' && slot_level === level,
    );
    if (slot) {
        if (slot.unlimited) return 'Unlimited';
        return `${slot.current} ${slot.current === 1 ? 'slot' : 'slots'} left`;
    }

    const pact = resources.find(({ kind }) => kind === 'pact_magic');
    if (
        pact &&
        pact.slot_level !== null &&
        pact.slot_level > level &&
        spells.some(({ paths }) =>
            paths.some((path) => path.prepared && path.cast_at_level === pact.slot_level),
        )
    ) {
        return `Cast at ${ordinal(pact.slot_level)}`;
    }

    return undefined;
}

const styles = StyleSheet.create({
    cards: {
        flexDirection: 'column',
        // The space between blocks on the sheet, so stacked cards look like any other two blocks.
        gap: 13,
    },
    sideBySide: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
});
