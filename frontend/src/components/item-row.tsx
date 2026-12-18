import { StyleSheet, View } from 'react-native';

import type { Item } from '@/api/character-sheet';
import { itemMark } from '@/characters/display';
import { colors } from '@/theme';

import { ActionRow } from './action-row';

type ItemRowProps = {
    item: Item;
    items: Item[];
    ruled?: boolean;
};

/**
 * One item, with what's inside it indented underneath when it's a container. Containers are always
 * open for now.
 *
 * @param props.item - The item to show.
 * @param props.items - All of the character's items, to find a container's contents in.
 * @param props.ruled - Whether to draw a rule above the row. Every row in a block but its first.
 */
export function ItemRow({ item, items, ruled }: ItemRowProps) {
    const mark = itemMark(item);
    const contents = items.filter(({ container_id }) => container_id === item.id);

    return (
        <>
            <ActionRow
                name={item.name}
                quantity={item.quantity}
                summary={item.summary}
                marks={mark ? [{ label: mark, tone: 'ok' }] : []}
                expanded={item.is_container || undefined}
                ruled={ruled}
            />
            {contents.length > 0 && (
                <View testID="nest" style={styles.nest}>
                    {contents.map((inner, index) => (
                        <ItemRow key={inner.id} item={inner} items={items} ruled={index > 0} />
                    ))}
                </View>
            )}
        </>
    );
}

const styles = StyleSheet.create({
    nest: {
        marginLeft: 10,
        marginBottom: 2,
        paddingLeft: 12,
        borderLeftWidth: 2,
        borderLeftColor: colors.rule,
    },
});
