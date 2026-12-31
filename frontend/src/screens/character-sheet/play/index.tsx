import { Fragment } from 'react';

import type { CharacterSheet, Resource, SheetAction } from '@/api/character-sheet';
import { ACTION_TYPE_LABELS, ordinal, resourceSummary } from '@/characters/display';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { AttackTable } from '@/components/sheet-blocks/attack-table';
import { Block, GroupLabel } from '@/components/sheet-blocks/block';
import { ResourceRow } from '@/components/sheet-blocks/resource-row';
import { hasPips } from '@/components/sheet-blocks/resource-uses';
import { useCounters, type Counter } from '@/hooks/use-counters';
import { usePressVerb } from '@/hooks/use-press-verb';

import { SlotGrid } from './slot-grid';

/** The Play tab: what a character can spend, attack with and do. Leaves out a block with no rows. */
export function PlayTab({ sheet }: { sheet: CharacterSheet }) {
    const { attacks, actions } = sheet;
    const resources = useCounters(sheet);
    return (
        <>
            {resources.length > 0 && <Resources resources={resources} />}
            {attacks.length > 0 && (
                <Block title="Attacks">
                    <AttackTable attacks={attacks} />
                </Block>
            )}
            {actions.length > 0 && <Actions actions={actions} />}
        </>
    );
}

function Resources({ resources }: { resources: Counter[] }) {
    const slots = resources.filter(({ kind }) => kind === 'spell_slots');
    const hasBoxes = resources.some(hasPips);
    const pressVerb = usePressVerb();

    return (
        <Block title="Resources" note={hasBoxes ? `${pressVerb} a box to spend` : undefined}>
            {resources.map((resource, index) => {
                if (resource.kind === 'spell_slots' && slots.length > 1) {
                    // The grid has every level, so only the first of them draws it.
                    return resource === slots[0] ? (
                        <SlotGrid key={resource.id} slots={slots} ruled={index > 0} />
                    ) : null;
                }

                return (
                    <ResourceRow
                        key={resource.id}
                        {...resourceText(resource)}
                        current={resource.current}
                        maximum={resource.maximum}
                        unlimited={resource.unlimited}
                        onChange={resource.onChange}
                        failure={resource.failure}
                        ruled={index > 0}
                    />
                );
            })}
        </Block>
    );
}

/** A resource's name and line. A lone level of spell slots reads as the grid would, in one row. */
function resourceText(resource: Resource) {
    const { kind, name, slot_level } = resource;
    const summary = resourceSummary(resource);
    if (kind !== 'spell_slots' || slot_level === null) return { name, summary };

    return {
        name: 'Spell slots',
        summary: `${ordinal(slot_level)} level, ${summary.toLowerCase()}`,
    };
}

function Actions({ actions }: { actions: SheetAction[] }) {
    return (
        <Block title="Actions">
            {actions.map(({ id, type, name, summary, marks }, index) => (
                <Fragment key={id}>
                    {/* The API sends each type's actions together. */}
                    {type !== actions[index - 1]?.type && (
                        <GroupLabel first={index === 0}>{ACTION_TYPE_LABELS[type]}</GroupLabel>
                    )}
                    <ActionRow name={name} summary={summary} marks={marks} ruled={index > 0} />
                </Fragment>
            ))}
        </Block>
    );
}
