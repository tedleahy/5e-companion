import type { CharacterSheet } from '@/api/character-sheet';
import { Block } from '@/components/sheet-blocks/block';
import { CoinTiles } from '@/components/sheet-blocks/coin-tiles';

/** The Gear tab: money, then the character's items. */
export function GearTab({ sheet }: { sheet: CharacterSheet }) {
    return (
        <Block title="Money" note="Tap to change">
            <CoinTiles money={sheet.money} />
        </Block>
    );
}
