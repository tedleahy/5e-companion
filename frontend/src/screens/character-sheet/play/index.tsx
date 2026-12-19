import { Fragment } from 'react';

import type { CharacterSheet, Resource, SheetAction } from '@/api/character-sheet';
import { ACTION_TYPE_LABELS, resourceSummary } from '@/characters/display';
import { ActionRow } from '@/components/sheet-blocks/action-row';
import { AttackTable } from '@/components/sheet-blocks/attack-table';
import { Block, GroupLabel } from '@/components/sheet-blocks/block';
import { MAX_PIPS } from '@/components/sheet-blocks/pip-row';
import { ResourceRow } from '@/components/sheet-blocks/resource-row';

import { SlotGrid } from './slot-grid';

/** The Play tab: what a character can spend, attack with and do. Leaves out a block with no rows. */
export function PlayTab({ sheet: { resources, attacks, actions } }: { sheet: CharacterSheet }) {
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

function Resources({ resources }: { resources: Resource[] }) {
    const slots = resources.filter(({ kind }) => kind === 'spell_slots');
    // A bigger pool shows a count between two buttons, so it has no box to tap.
    const hasBoxes = resources.some(({ maximum }) => maximum <= MAX_PIPS);

    return (
        <Block title="Resources" note={hasBoxes ? 'Tap a box to spend' : undefined}>
            {resources.map((resource, index) => {
                if (resource === slots[0]) {
                    return <SlotGrid key={resource.id} slots={slots} ruled={index > 0} />;
                }
                // The grid above already has the other levels.
                if (resource.kind === 'spell_slots') return null;

                return (
                    <ResourceRow
                        key={resource.id}
                        name={resource.name}
                        summary={resourceSummary(resource)}
                        current={resource.current}
                        maximum={resource.maximum}
                        ruled={index > 0}
                    />
                );
            })}
        </Block>
    );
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
