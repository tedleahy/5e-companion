import type { Resource } from '@/api/character-sheet';
import { ordinal, restLabel } from '@/characters/display';
import { Block } from '@/components/sheet-blocks/block';
import { ResourceRow } from '@/components/sheet-blocks/resource-row';
import type { Counter } from '@/hooks/use-counters';

type SpellSlotsBlockProps = {
    slots: Counter[];
};

/**
 * The Spells tab's dedicated Spell slots block: one row per slot level with its uses left and pips,
 * headed by when the slots recover.
 *
 * @param props.slots - The character's `spell_slots` resources, in the API's order. Must be
 *   non-empty.
 */
export function SpellSlotsBlock({ slots }: SpellSlotsBlockProps) {
    return (
        <Block title="Spell slots" note={restLabel(slots[0].reset_on)}>
            {slots.map((slot, index) => (
                <ResourceRow
                    key={slot.id}
                    name={
                        slot.slot_level === null ? slot.name : `${ordinal(slot.slot_level)} level`
                    }
                    controlLabel={slot.name}
                    summary={slotSummary(slot)}
                    current={slot.current}
                    maximum={slot.maximum}
                    unlimited={slot.unlimited}
                    onChange={slot.onChange}
                    failure={slot.failure}
                    ruled={index > 0}
                />
            ))}
        </Block>
    );
}

function slotSummary({ current, maximum, unlimited }: Resource): string {
    if (unlimited) return 'Unlimited';
    if (maximum === null) return `${current} left`;
    return `${current} of ${maximum} left`;
}
