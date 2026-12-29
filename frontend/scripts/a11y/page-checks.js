/* global axe, document, getComputedStyle, IntersectionObserver, requestAnimationFrame, window */
// cspell:words scrollers

// check-pages.js runs this file inside the page, so it can't import or export anything.
{
    const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
    const CONTROLS =
        'a[href], button, input, select, textarea, [role=button], [role=link], [role=tab], ' +
        '[role=radio], [role=checkbox], [role=switch], [role=slider], [role=spinbutton]';

    /** The smallest size a control can answer across, in points. */
    const MIN_SIZE = 44;
    /** How far browsers' rounding can move an edge, in points. */
    const ROUNDING = 0.5;

    /**
     * The most that any element, or the page itself, can scroll vertically, in points. Waits for
     * the page to lay itself out in its new size first. A text area or list box that scrolls its own
     * content doesn't count, because the whole control is still on screen.
     */
    async function verticalOverflow() {
        // The first frame lets React respond to the resize, and the second draws its response.
        await twoFrames();
        return Math.max(
            ...verticalScrollers().map((element) => element.scrollHeight - element.clientHeight),
        );
    }

    function twoFrames() {
        return new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
    }

    /**
     * The page or the element being checked, and everything in it that scrolls up and down or would
     * with more content.
     */
    function verticalScrollers(root = document) {
        const scrollers = [...root.querySelectorAll(':not(textarea, select)')].filter((element) =>
            ['auto', 'scroll'].includes(getComputedStyle(element).overflowY),
        );
        return [root === document ? document.documentElement : root, ...scrollers];
    }

    /**
     * Everything too wide or tall for its place, as `{ rule, name, detail }`: a page or column with
     * content past its side, and a control with content outside it. Run it before the window grows,
     * because a scrollbar takes width that growing gives back.
     *
     * @param within - A CSS selector for the one element to check, or null for the whole page.
     */
    async function misfits(within) {
        const root = rootOf(within);
        await document.fonts.ready;
        // Lets a component that measures itself respond to its new width.
        await twoFrames();
        const sideways = verticalScrollers(root)
            .map((element) => ({ element, extra: element.scrollWidth - element.clientWidth }))
            .filter(({ extra }) => extra > 0)
            .map(({ element, extra }) => ({
                rule: 'sideways-scroll',
                name: element === document.documentElement ? 'page' : nameOf(element).slice(0, 40),
                detail: `content is ${extra} wider than its ${element.clientWidth}`,
            }));
        return [...sideways, ...visibleControls(root).flatMap(contentOutside)];
    }

    /** The part of a control's content that's furthest outside it, or nothing when it all fits. */
    function contentOutside(control) {
        const all = [...control.querySelectorAll('*')];
        // Hit areas, corner badges and text for screen readers are meant to leave the layout.
        const lifted = all.filter((part) => getComputedStyle(part).position === 'absolute');
        const box = control.getBoundingClientRect();
        const [furthest] = all
            .filter((part) => !lifted.some((parent) => parent.contains(part)))
            .map((part) => ({ part, partBox: part.getBoundingClientRect() }))
            // An element that isn't drawn has an empty box at the window's corner.
            .filter(({ partBox }) => partBox.width > 0 && partBox.height > 0)
            .map(({ part, partBox }) => ({
                part,
                distance: Math.max(
                    box.left - partBox.left,
                    partBox.right - box.right,
                    box.top - partBox.top,
                    partBox.bottom - box.bottom,
                ),
            }))
            .sort((first, second) => second.distance - first.distance);
        if (!furthest || furthest.distance <= ROUNDING) return [];

        const partName = nameOf(furthest.part) || furthest.part.dataset.testid || 'something';
        return {
            rule: 'outside',
            name: nameOf(control),
            detail: `"${partName}" is ${furthest.distance.toFixed(1)} outside it`,
        };
    }

    /**
     * Every violation on the page, as `{ rule, name, detail }`.
     *
     * @param within - A CSS selector for the one element to check, or null for the whole page.
     */
    async function violations(within) {
        const root = rootOf(within);
        // Tapping a disabled control does nothing. React Native Web also lets taps through its box but
        // not its children, so it would measure as small as its text.
        const controls = visibleControls(root).filter(
            (control) => !control.matches(':disabled, [aria-disabled=true]'),
        );
        return [
            ...(await axeViolations(root)),
            ...smallHitAreas(controls),
            ...(await overlaps(controls)),
        ];
    }

    function rootOf(within = null) {
        return within === null ? document : document.querySelector(within);
    }

    function visibleControls(root) {
        return [...root.querySelectorAll(CONTROLS)].filter((control) =>
            control.checkVisibility({ visibilityProperty: true }),
        );
    }

    /** Whether something matching `selector` shows inside the element that `within` finds. */
    function isVisible(within, selector) {
        const matches = document.querySelector(within)?.querySelectorAll(selector) ?? [];
        // A transparent control still answers taps, so only this check counts opacity.
        return [...matches].some((element) =>
            element.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        );
    }

    async function axeViolations(root) {
        const results = await axe.run(root, { runOnly: WCAG_TAGS, elementRef: true });
        return results.violations.flatMap(({ id, nodes }) =>
            nodes.map(({ element, failureSummary, html }) => ({
                rule: id,
                name: nameOf(element),
                detail: oneLine(`${failureSummary} ${html}`),
            })),
        );
    }

    function smallHitAreas(controls) {
        return controls.flatMap((control) => {
            const { left, right, top, bottom } = shownBox(control);
            const x = (left + right) / 2;
            const y = (top + bottom) / 2;
            const width = answeringLength(control, (offset) => [x + offset, y]);
            const height = answeringLength(control, (offset) => [x, y + offset]);
            if (Math.min(width, height) >= MIN_SIZE - ROUNDING) return [];

            return {
                rule: 'hit-area',
                name: nameOf(control),
                detail: `answers across ${Math.round(width)} by ${Math.round(height)}`,
            };
        });
    }

    /** The part of a control's box that shows, such as the first lines of a field that's folded. */
    function shownBox(control) {
        let { left, right, top, bottom } = control.getBoundingClientRect();
        for (let box = control.parentElement; box !== document.body; box = box.parentElement) {
            if (getComputedStyle(box).overflowY !== 'hidden') continue;
            const clip = box.getBoundingClientRect();
            left = Math.max(left, clip.left);
            right = Math.min(right, clip.right);
            top = Math.max(top, clip.top);
            bottom = Math.min(bottom, clip.bottom);
        }
        return { left, right, top, bottom };
    }

    /**
     * How far `control` answers along one line through its center, in points. Stops counting at
     * `MIN_SIZE`, because each point takes a while to look up and a row is hundreds wide.
     *
     * Probes outward in 1-point coarse steps (`4 * 0.25`) so any obstruction at least 1 point wide
     * lands on a sample regardless of CSS clipping or transforms, then refines by binary search at
     * `0.25` points before the first miss.
     *
     * @param control - The element that has to be hit, directly or through something inside it.
     * @param pointAt - Returns the `[x, y]` that is a signed distance from the center.
     */
    function answeringLength(control, pointAt) {
        const STEP = 0.25;
        // 1 point: guarantees every >= 1px obstruction hits a coarse sample without CSS heuristics.
        const COARSE_STEPS = 4;
        const MAX_STEPS = MIN_SIZE / STEP;
        const answers = (steps) => control.contains(elementAt(...pointAt(steps * STEP)));
        if (!answers(0)) return 0;

        // Largest step count in [0, limit] before the first miss in `direction` (+1 or -1).
        const reach = (direction, limit) => {
            let low = 0;
            let high = 0;
            while (low < limit) {
                const next = Math.min(low + COARSE_STEPS, limit);
                if (answers(direction * next)) {
                    low = next;
                } else {
                    high = next;
                    break;
                }
            }
            if (high === 0) return limit;

            while (high - low > 1) {
                const mid = (low + high) >> 1;
                if (answers(direction * mid)) low = mid;
                else high = mid;
            }
            return low;
        };

        // Center counts as one step, so positive + negative need at most MAX_STEPS - 1 more.
        const positive = reach(1, MAX_STEPS - 1);
        const remaining = MAX_STEPS - 1 - positive;
        const negative = remaining > 0 ? reach(-1, remaining) : 0;
        return (1 + positive + negative) * STEP;
    }

    /**
     * The element that a tap at a point reaches, or undefined outside the window.
     * `document.elementFromPoint` finds whatever touches the 1 by 1 square that starts at the
     * point, which makes a control look up to a point larger. This takes the topmost element whose
     * box has the point itself. That's usually the first, and listing the rest is slow.
     */
    function elementAt(x, y) {
        const hasPoint = (element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect();
            return x >= left && x < right && y >= top && y < bottom;
        };
        const first = document.elementFromPoint(x, y);
        if (!first || hasPoint(first)) return first;

        return document.elementsFromPoint(x, y).find(hasPoint);
    }

    async function overlaps(controls) {
        const areas = await Promise.all(
            controls.map(async (control) => ({
                name: nameOf(control),
                box: await areaOf(control),
            })),
        );
        return areas.flatMap((first, index) =>
            areas.slice(index + 1).flatMap((second) => {
                const width = sharedLength(first.box, second.box, 'left', 'right');
                const height = sharedLength(first.box, second.box, 'top', 'bottom');
                if (width <= ROUNDING || height <= ROUNDING) return [];
                // Sharing all of one control's area means it's wholly inside the other.
                const isInside = ({ left, right, top, bottom }) =>
                    width >= right - left - ROUNDING && height >= bottom - top - ROUNDING;
                if (isInside(first.box) || isInside(second.box)) return [];

                return {
                    rule: 'overlap',
                    name: first.name,
                    detail: `shares ${Math.round(width)} by ${Math.round(height)} with "${second.name}"`,
                };
            }),
        );
    }

    /** The smallest box around the parts of a control, itself included, that take pointer events. */
    async function areaOf(control) {
        const parts = [control, ...control.querySelectorAll('*')].filter((element) => {
            const { pointerEvents, visibility } = getComputedStyle(element);
            return pointerEvents !== 'none' && visibility === 'visible';
        });
        const boxes = (await Promise.all(parts.map(visibleBox)))
            // An element that isn't drawn, or is all clipped, has an empty box at the window's corner.
            .filter(({ width, height }) => width > 0 && height > 0);
        return {
            left: Math.min(...boxes.map(({ left }) => left)),
            right: Math.max(...boxes.map(({ right }) => right)),
            top: Math.min(...boxes.map(({ top }) => top)),
            bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
        };
    }

    /**
     * The part of an element's box that nothing around it clips, since a tap on the rest misses it.
     * An IntersectionObserver gives the browser's own answer, so this needn't work out what clips.
     */
    function visibleBox(element) {
        return new Promise((resolve) => {
            new IntersectionObserver(([{ intersectionRect }], observer) => {
                observer.disconnect();
                resolve(intersectionRect);
            }).observe(element);
        });
    }

    /** How much of one direction two boxes share. Zero or less means they're apart. */
    function sharedLength(first, second, start, end) {
        return Math.min(first[end], second[end]) - Math.max(first[start], second[start]);
    }

    /** What the output calls an element: its `aria-label`, or its text without one. */
    function nameOf(element) {
        // An SVG element has no innerText.
        return oneLine(
            element.getAttribute('aria-label') || (element.innerText ?? element.textContent),
        );
    }

    function oneLine(text) {
        return text.replace(/\s+/g, ' ').trim();
    }

    window.pageChecks = { isVisible, misfits, verticalOverflow, violations };
}
