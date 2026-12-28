import { Dimensions } from 'react-native';

/** What's known of an element that scrolls, on the web. */
type ScrollRecord = {
    /** Where it was when last looked at, in points. */
    at: number;
    /**
     * Why the app scrolled it after a resize: back to the section's place, or to show the control with
     * keyboard focus. Null once the player has moved it, because where it is counts as the place then.
     */
    heldFor: 'place' | 'control' | null;
    /** How many times it was somewhere that only the player could have put it. */
    playerMoves: number;
};

const records = new WeakMap<Element, ScrollRecord>();

/**
 * Looks at where a scroller is now, and works out whether the player moved it there. A browser tells of
 * a new size before any scrolling just ahead of it, so this doesn't wait for a scroll event.
 *
 * @param scroller - The element that scrolls.
 * @returns Its record, which later calls keep up to date.
 */
export function lookAtScroller(scroller: Element): ScrollRecord {
    let record = records.get(scroller);
    if (!record) {
        record = { at: 0, heldFor: null, playerMoves: 0 };
        records.set(scroller, record);
    }
    if (hasUnreportedSize()) return record;

    const y = scroller.scrollTop;
    // Keeps the old position to compare with, so that a lot of tiny moves still add up to one.
    if (Math.abs(y - record.at) < 1) return record;

    // Less room moves a scroller up to its end. A browser rounds the heights, but not where that is.
    const end = scroller.scrollHeight - scroller.clientHeight;
    const isCutShort = y < record.at && Math.abs(y - end) < 1;
    record.at = y;
    if (!isCutShort) {
        record.heldFor = null;
        record.playerMoves += 1;
    }
    return record;
}

/**
 * Scrolls after a resize, on the web, without that counting as the player's doing.
 *
 * @param scroller - The element that scrolls.
 * @param y - Where to, in points. It goes as far as it can.
 * @param heldFor - Why, as `ScrollRecord` has it.
 */
export function scrollForResize(scroller: Element, y: number, heldFor: 'place' | 'control') {
    const record = lookAtScroller(scroller);
    // Even going nowhere would stop a scroll that's still gliding.
    if (Math.abs(scroller.scrollTop - y) >= 1) scroller.scrollTop = y;
    record.at = scroller.scrollTop;
    record.heldFor = heldFor;
}

/**
 * Whether the page already has a new size that no event has told of yet, on the web. That happens
 * while the window is dragged, and can cut a scroller short.
 */
export function hasUnreportedSize(): boolean {
    const viewport = globalThis.visualViewport;
    if (!viewport) return false;

    // React Native Web works out the size it last heard of this way.
    const { width, height } = Dimensions.get('window');
    return (
        width !== Math.round(viewport.width * viewport.scale) ||
        height !== Math.round(viewport.height * viewport.scale)
    );
}
