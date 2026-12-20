import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CharacterSheet, Resource, Spell } from '@/api/character-sheet';
import { ordinal } from '@/characters/display';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { FindField } from '@/components/find-field';
import { Block } from '@/components/sheet-blocks/block';
import { colors, offsetShadow, typography } from '@/theme';

import { CastingCard } from './casting-card';
import { SpellSlotsBlock } from './spell-slots-block';

type SpellGroup = {
    level: number | null;
    spells: Spell[];
};

/**
 * The Spells tab: casting cards, shared spell slots, a live find field, and castable spells
 * grouped by level in the API's order.
 */
export function SpellsTab({ sheet }: { sheet: CharacterSheet }) {
    const [searchState, setSearchState] = useState({ id: sheet.id, query: '' });
    const search = searchState.id === sheet.id ? searchState.query : '';
    const setSearch = (query: string) => setSearchState({ id: sheet.id, query });

    const prepares = sheet.spellcasting.some(({ preparation }) => preparation !== null);
    const slotResources = sheet.resources.filter(({ kind }) => kind === 'spell_slots');
    const castableSpells = sheet.spells.filter(({ paths }) =>
        paths.some(({ prepared }) => prepared),
    );
    const trimmed = search.trim();
    const visibleSpells = trimmed
        ? castableSpells.filter(({ name }) => name.toLowerCase().includes(trimmed.toLowerCase()))
        : castableSpells;
    const groups = groupSpellsByLevel(visibleSpells);

    return (
        <>
            {sheet.spellcasting.map((source) => (
                <CastingCard
                    key={source.id}
                    source={source}
                    classes={sheet.classes}
                    resources={sheet.resources}
                    spells={sheet.spells}
                />
            ))}
            {slotResources.length > 0 && <SpellSlotsBlock slots={slotResources} />}
            {castableSpells.length > 0 && (
                <>
                    <FindField
                        value={search}
                        placeholder={prepares ? 'Find a prepared spell' : 'Find a spell'}
                        onChangeText={setSearch}
                        onClear={() => setSearch('')}
                    />
                    {groups.length > 0 ? (
                        groups.map(({ level, spells }) => (
                            <Block
                                key={level === null ? 'other' : String(level)}
                                title={levelTitle(level)}
                                note={levelNote(level, spells, sheet.resources)}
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
                        ))
                    ) : (
                        <View role="status" style={styles.emptyCard}>
                            <Text style={[typography.body, styles.emptyText]}>
                                {prepares
                                    ? `No prepared spells match “${trimmed}”`
                                    : `No spells match “${trimmed}”`}
                            </Text>
                        </View>
                    )}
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
    emptyCard: {
        paddingVertical: 11,
        paddingHorizontal: 12,
        backgroundColor: colors.card,
        borderWidth: 2,
        borderColor: colors.structural,
        boxShadow: offsetShadow(5, 'accent'),
    },
    emptyText: {
        color: colors.dim,
    },
});
