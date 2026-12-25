import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { CharacterSheet } from '@/api/character-sheet';
import { hasSpellAccess, sheetSections, type SheetTab } from '@/components/sheet-tabs';
import type { Breakpoint } from '@/hooks/use-breakpoint';

import { SECTION_CONTENT } from './sections';
import { Warnings } from './warnings';

type SheetColumnsProps = {
    sheet: CharacterSheet;
    layout: Breakpoint;
    tab: SheetTab;
    panelId: string;
};

/**
 * The columns under a wide sheet's strip: the sections that are always on screen, then the selected
 * tab's. Each scrolls on its own. They fill a row that the caller lays out.
 *
 * @param props.sheet - The character to show.
 * @param props.layout - The window's layout, which can't be the phone's.
 * @param props.tab - The selected tab, from `selectedSheetTab` for the same layout.
 * @param props.panelId - The id for the selected tab's column, which the tab's `aria-controls` names.
 */
export function SheetColumns({ sheet, layout, tab, panelId }: SheetColumnsProps) {
    const { permanent, tabs } = sheetSections(layout, hasSpellAccess(sheet));
    const sections = [...permanent, ...tabs.filter(({ key }) => key === tab)];

    return sections.map(({ key, label }) => {
        const Content = SECTION_CONTENT[key];
        const isPanel = key === tab;
        return (
            // Keyed by section, so that a newly chosen tab is a new scroller, starting at the top.
            <ScrollView
                key={key}
                testID={`sheet-column-${key}`}
                id={isPanel ? panelId : undefined}
                role={isPanel ? 'tabpanel' : 'region'}
                aria-label={label}
                style={styles.column}
                contentContainerStyle={sheetBodyStyle}
                keyboardShouldPersistTaps="handled"
            >
                {/* Play never leaves the screen, so a tab switch can't hide them here. */}
                {key === 'play' && <Warnings warnings={sheet.warnings} />}
                <Content sheet={sheet} />
                {/* Lets the end of the column scroll clear of the system navigation bar. */}
                <SafeAreaView testID="sheet-bottom-inset" edges={['bottom']} />
            </ScrollView>
        );
    });
}

/** The space around and between a section's blocks, on a phone and in a column. */
export const sheetBodyStyle = {
    paddingTop: 17,
    paddingHorizontal: 12,
    paddingBottom: 16,
    gap: 13,
};

const styles = StyleSheet.create({
    // An equal share of the row, however wide the content.
    column: {
        flexGrow: 1,
        flexShrink: 1,
        width: 0,
    },
});
