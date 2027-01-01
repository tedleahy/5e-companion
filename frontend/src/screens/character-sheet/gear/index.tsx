import { use } from 'react';

import type { CharacterSheet, Item } from '@/api/character-sheet';
import { FindField } from '@/components/find-field';
import { Block } from '@/components/sheet-blocks/block';
import { CoinTiles } from '@/components/sheet-blocks/coin-tiles';
import { ItemRow } from '@/components/sheet-blocks/item-row';
import { SurfaceContext } from '@/components/sheet-containers/surface-context';
import { useCharacterSearch } from '@/hooks/use-character-search';
import { usePressVerb } from '@/hooks/use-press-verb';

import { NoMatches } from '../no-matches';
import { MoneyFailures } from '../surfaces/money-failures';

/** How many items a character can be attuned to at once, under the 5e rules. */
const ATTUNEMENT_LIMIT = 3;

/**
 * The Gear tab: money, a live find field, then the character's items grouped as Equipped, Attuned
 * and Carried, with containers open in place. Leaves out a group with no items.
 */
export function GearTab({ sheet }: { sheet: CharacterSheet }) {
    const [search, setSearch] = useCharacterSearch(sheet.id);
    const pressVerb = usePressVerb();
    const { opened } = use(SurfaceContext);

    const trimmed = search.trim();
    const shown = trimmed ? matchingItems(sheet.items, trimmed) : sheet.items;
    // An attuned item shows only under Attuned, so it's left out of its container's contents.
    const nested = shown.filter(({ attuned }) => !attuned);
    const loose = nested.filter(({ container_id }) => container_id === null);
    const attunedCount = sheet.items.filter(({ attuned }) => attuned).length;
    const groups = [
        { title: 'Equipped', items: loose.filter(({ equipped }) => equipped) },
        {
            title: 'Attuned',
            items: shown.filter(({ attuned }) => attuned),
            note: `${attunedCount} of ${ATTUNEMENT_LIMIT}`,
        },
        { title: 'Carried', items: loose.filter(({ equipped }) => !equipped) },
    ].filter(({ items }) => items.length > 0);

    const noMatches = groups.length === 0 ? `No items match “${trimmed}”` : null;

    return (
        <>
            <Block title="Money" note={`${pressVerb} to change`}>
                <CoinTiles money={sheet.money} />
                {/* The open pad shows them itself. */}
                {opened?.surface !== 'money' && <MoneyFailures sheet={sheet} />}
            </Block>
            {sheet.items.length > 0 && (
                <>
                    <FindField
                        value={search}
                        placeholder="Find an item"
                        onChangeText={setSearch}
                        onClear={() => setSearch('')}
                    />
                    <NoMatches message={noMatches} />
                </>
            )}
            {groups.map(({ title, items, note }) => (
                <Block key={title} title={title} note={note}>
                    {items.map((item, index) => (
                        <ItemRow key={item.id} item={item} items={nested} ruled={index > 0} />
                    ))}
                </Block>
            ))}
        </>
    );
}

/**
 * The items a search keeps, in the API's order: each one whose name contains `query`, ignoring
 * case, with everything inside it and the containers it's in. An attuned item counts as loose,
 * since it shows only under Attuned.
 */
function matchingItems(items: Item[], query: string): Item[] {
    const needle = query.toLowerCase();
    const byId = new Map(items.map((item) => [item.id, item]));
    const containerOf = (item: Item) =>
        item.attuned || item.container_id === null ? undefined : byId.get(item.container_id);
    const matches = (item: Item) => item.name.toLowerCase().includes(needle);

    const kept = new Set<Item>();
    for (const item of items) {
        let inMatch = false;
        for (let node: Item | undefined = item; node && !inMatch; node = containerOf(node)) {
            inMatch = matches(node);
        }
        if (!inMatch) continue;
        // A container already kept has had its own containers kept too.
        for (let node: Item | undefined = item; node && !kept.has(node); node = containerOf(node)) {
            kept.add(node);
        }
    }
    return items.filter((item) => kept.has(item));
}
