import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import {
    Platform,
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type ViewInstance,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { scaleText, useTextScale } from '@/hooks/use-text-scale';
import { colors, dropShadow, fonts } from '@/theme';

import { isFocusVisible } from './focus-visible';
import { plateFocusRing } from './sheet-plate/focus-ring';

/** The five sections of a character sheet with their labels, in display order. */
export const SHEET_TABS = [
    { key: 'play', label: 'Play' },
    { key: 'stats', label: 'Stats' },
    { key: 'spells', label: 'Spells' },
    { key: 'gear', label: 'Gear' },
    { key: 'character', label: 'Character' },
] as const;

/** One section of a character sheet. */
export type SheetTab = (typeof SHEET_TABS)[number]['key'];

type TabDefinition = (typeof SHEET_TABS)[number];

/** The most labels grow with the system text size. Five tabs still fit a 320-wide phone. */
const MAX_LABEL_SCALE = 1.4;

/** The narrowest window where equal tabs have room for "Character", and the design's phone width. */
const MIN_EQUAL_TABS_WIDTH = 390;

type SheetTabsProps = {
    activeTab: SheetTab;
    onSelect: (tab: SheetTab) => void;
    includeSpells?: boolean;
};

type WebKeyEvent = {
    key: string;
    preventDefault: () => void;
};

/** A tab button as React Native Web hands it over: the DOM element, which focuses on request. */
type WebFocusable = { focus: (options?: { preventScroll?: boolean }) => void };

/**
 * The attached navigation bar under a character sheet's header plate. Shows five outline-icon tabs
 * for spellcasters, or four widened tabs with Spells omitted for characters without spellcasting.
 * Uses roving `tabIndex` and arrow/Home/End keyboard navigation on web.
 *
 * @param props.activeTab - The currently selected sheet section.
 * @param props.onSelect - Called with the chosen tab when pressed or navigated by keyboard.
 * @param props.includeSpells - Whether to include the Spells tab. Defaults to true.
 */
export function SheetTabs({ activeTab, onSelect, includeSpells = true }: SheetTabsProps) {
    const visibleTabs = includeSpells
        ? SHEET_TABS
        : SHEET_TABS.filter((tab) => tab.key !== 'spells');
    const rovingTab = visibleTabs.some((tab) => tab.key === activeTab)
        ? activeTab
        : visibleTabs[0].key;
    const tabRefs = useRef<Partial<Record<SheetTab, ViewInstance | null>>>({});
    // Set when a tab goes while it has keyboard focus, such as Spells after a refresh drops the
    // character's last spell. The browser would drop focus to the top of the page.
    const focusedTabRemoved = useRef(false);

    useEffect(() => {
        if (!focusedTabRemoved.current) return;
        focusedTabRemoved.current = false;
        // preventScroll stops the browser scrolling the sheet to the tab bar.
        (tabRefs.current[rovingTab] as unknown as WebFocusable | null)?.focus({
            preventScroll: true,
        });
    });

    const handleKeyDown = (index: number, event: WebKeyEvent) => {
        let nextIndex: number | null = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % visibleTabs.length;
        else if (event.key === 'ArrowLeft')
            nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = visibleTabs.length - 1;

        if (nextIndex === null) return;
        event.preventDefault();
        const nextTab = visibleTabs[nextIndex].key;
        onSelect(nextTab);
        tabRefs.current[nextTab]?.focus();
    };

    return (
        <View role="tablist" aria-label="Sheet sections" style={styles.bar}>
            {visibleTabs.map((tab, index) => (
                <TabButton
                    key={tab.key}
                    tab={tab}
                    selected={tab.key === activeTab}
                    focusable={tab.key === rovingTab}
                    tabRef={(node) => {
                        tabRefs.current[tab.key] = node;
                    }}
                    onPress={() => onSelect(tab.key)}
                    onKeyDown={(event) => handleKeyDown(index, event)}
                    onUnmount={() => {
                        if (hasWebFocus(tabRefs.current[tab.key])) focusedTabRemoved.current = true;
                    }}
                />
            ))}
        </View>
    );
}

/** Whether a tab button holds keyboard focus on the web. */
function hasWebFocus(node: unknown): boolean {
    return Platform.OS === 'web' && node != null && node === globalThis.document?.activeElement;
}

type TabButtonProps = {
    tab: TabDefinition;
    selected: boolean;
    focusable: boolean;
    tabRef: (node: ViewInstance | null) => void;
    onPress: () => void;
    onKeyDown: (event: WebKeyEvent) => void;
    onUnmount: () => void;
};

function TabButton({
    tab,
    selected,
    focusable,
    tabRef,
    onPress,
    onKeyDown,
    onUnmount,
}: TabButtonProps) {
    const scale = useTextScale(MAX_LABEL_SCALE);
    const { width } = useWindowDimensions();
    // Equal tabs would split "Character" across two lines here, so each tab fits its own word.
    const fitsText = scale > 1 || width < MIN_EQUAL_TABS_WIDTH;
    const [pressed, setPressed] = useState(false);
    const [focusVisible, setFocusVisible] = useState(false);
    const ink = selected ? colors.structural : colors.onStructural;
    // Roving tabIndex is web-only: on Android React Native maps tabIndex=-1 to focusable=false,
    // which clears the click listener and blocks TalkBack activation.
    const webProps =
        Platform.OS === 'web' ? ({ tabIndex: focusable ? 0 : -1, onKeyDown } as object) : undefined;
    const handleUnmount = useEffectEvent(onUnmount);
    // A layout effect's cleanup runs before React removes the button, while it can still hold focus.
    useLayoutEffect(() => () => handleUnmount(), []);

    return (
        <Pressable
            ref={tabRef}
            testID={`sheet-tab-${tab.key}`}
            role="tab"
            aria-selected={selected}
            onPress={onPress}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            onFocus={(event) => setFocusVisible(isFocusVisible(event))}
            onBlur={() => setFocusVisible(false)}
            style={[
                styles.tab,
                fitsText && styles.tabFitsText,
                selected ? styles.tabSelected : styles.tabIdle,
                pressed && { boxShadow: `inset 0 0 0 2px ${ink}` },
                focusVisible && plateFocusRing,
            ]}
            {...webProps}
        >
            <TabIcon tab={tab.key} color={ink} />
            <Text
                allowFontScaling={false}
                style={[
                    scaleText(LABEL_TEXT, scale),
                    selected ? styles.labelSelected : styles.labelIdle,
                ]}
            >
                {tab.label}
            </Text>
        </Pressable>
    );
}

function TabIcon({ tab, color }: { tab: SheetTab; color: string }) {
    return (
        <Svg
            aria-hidden
            testID={`tab-icon-${tab}`}
            width={16}
            height={16}
            viewBox="0 0 16 16"
            fill="none"
            strokeWidth={1.8}
        >
            {tab === 'play' && <Path d="M13 3 5.5 10.5M3.5 8.5l4 4M5 11l-2.5 2.5" stroke={color} />}
            {tab === 'stats' && (
                <>
                    <Path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z" stroke={color} />
                    <Path d="M8 4.8l3 5.2H5z" stroke={color} />
                </>
            )}
            {tab === 'spells' && (
                <Path
                    d="M8 2.5c.5 3 1.5 4.5 5 5-3.5.5-4.5 2-5 5-.5-3-1.5-4.5-5-5 3.5-.5 4.5-2 5-5z"
                    stroke={color}
                />
            )}
            {tab === 'gear' && (
                <>
                    <Path d="M3.5 6.5h9l-.8 7h-7.4z" stroke={color} />
                    <Path d="M6 6.5V5a2 2 0 0 1 4 0v1.5" stroke={color} />
                </>
            )}
            {tab === 'character' && (
                <>
                    <Circle cx="8" cy="5.3" r="2.6" stroke={color} />
                    <Path d="M3 14c.6-3 2.5-4.6 5-4.6s4.4 1.6 5 4.6" stroke={color} />
                </>
            )}
        </Svg>
    );
}

/** Label size before the system text size is applied. */
const LABEL_TEXT = { fontSize: 11.5, lineHeight: 13.2 };

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        gap: 5,
        paddingTop: 2,
        paddingHorizontal: 12,
        paddingBottom: 9,
        backgroundColor: colors.structural,
        boxShadow: dropShadow(5, 'accent'),
    },
    tab: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minHeight: 44,
        paddingTop: 8,
        paddingBottom: 7,
        paddingHorizontal: 2,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    tabFitsText: {
        flexBasis: 'auto',
    },
    tabIdle: {
        backgroundColor: colors.chipOnPlate,
    },
    tabSelected: {
        backgroundColor: colors.card,
    },
    labelIdle: {
        fontFamily: fonts.semiBold,
        color: colors.onStructural,
    },
    labelSelected: {
        fontFamily: fonts.bold,
        color: colors.structural,
    },
});
