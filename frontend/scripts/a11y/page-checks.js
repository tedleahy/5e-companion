/* global axe, document, getComputedStyle, IntersectionObserver, requestAnimationFrame, window */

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
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const scrolling = [...document.querySelectorAll(':not(textarea, select)')].filter(
            (element) => ['auto', 'scroll'].includes(getComputedStyle(element).overflowY),
        );
        return Math.max(
            ...[document.documentElement, ...scrolling].map(
                (element) => element.scrollHeight - element.clientHeight,
            ),
        );
    }

    /** Every violation on the page, as `{ rule, name, detail }`. */
    async function violations() {
        // Tapping a disabled control does nothing. React Native Web also lets taps through its box but
        // not its children, so it would measure as small as its text.
        const controls = [...document.querySelectorAll(CONTROLS)].filter(
            (control) =>
                control.checkVisibility({ visibilityProperty: true }) &&
                !control.matches(':disabled, [aria-disabled=true]'),
        );
        return [
            ...(await axeViolations()),
            ...smallHitAreas(controls),
            ...(await overlaps(controls)),
        ];
    }

    async function axeViolations() {
        const results = await axe.run({ runOnly: WCAG_TAGS, elementRef: true });
        return results.violations.flatMap(({ id, nodes }) =>
            nodes.map(({ element, failureSummary, html }) => ({
                rule: id,
                name: nameOf(element),
                detail: oneLine(`${failureSummary} ${html}`),
            })),
        );
    }

    function smallHitAreas(controls) {
        // Snapshot every visible element box once so answeringLength can probe every box edge
        // crossing a control's axis, and fall back to quarter-point sampling when a non-rectangular
        // or clipped hit region overlaps the probe segment.
        const boxes = [];
        for (const element of document.querySelectorAll('*')) {
            const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
            if (width <= 0 || height <= 0) continue;

            const style = getComputedStyle(element);
            const hasRadius = style.borderRadius !== '0px' && style.borderRadius !== '';
            const clipsRegion =
                style.clipPath !== 'none' ||
                style.clip !== 'auto' ||
                (hasRadius && style.overflow !== 'visible');
            const nonRectangularHit =
                style.pointerEvents !== 'none' &&
                style.visibility === 'visible' &&
                (clipsRegion ||
                    style.transform !== 'none' ||
                    element instanceof window.SVGElement ||
                    hasRadius);
            boxes.push({ element, left, right, top, bottom, clipsRegion, nonRectangularHit });
        }

        return controls.flatMap((control) => {
            const { left, right, top, bottom } = control.getBoundingClientRect();
            const x = (left + right) / 2;
            const y = (top + bottom) / 2;
            const width = answeringLength(control, (offset) => [x + offset, y], {
                origin: x,
                perp: y,
                axisStart: 'left',
                axisEnd: 'right',
                perpStart: 'top',
                perpEnd: 'bottom',
                boxes,
            });
            const height = answeringLength(control, (offset) => [x, y + offset], {
                origin: y,
                perp: x,
                axisStart: 'top',
                axisEnd: 'bottom',
                perpStart: 'left',
                perpEnd: 'right',
                boxes,
            });
            if (Math.min(width, height) >= MIN_SIZE - ROUNDING) return [];

            return {
                rule: 'hit-area',
                name: nameOf(control),
                detail: `answers across ${Math.round(width)} by ${Math.round(height)}`,
            };
        });
    }

    /**
     * How far `control` answers along one line through its center, in points. Stops counting at
     * `MIN_SIZE`, because each point takes a while to look up and a row is hundreds wide.
     *
     * Walks outward across coarse samples plus every element-box entry and exit crossing the probe
     * line, then refines by binary search at `STEP` before the first miss. When an overlapping
     * element has a clipped or non-rectangular hit region (such as `clip-path`, `transform`,
     * `border-radius`, or SVG geometry), falls back to full `STEP`-point walking so narrow
     * non-rectangular obstructions cannot fall between coarse samples.
     *
     * @param control - The element that has to be hit, directly or through something inside it.
     * @param pointAt - Returns the `[x, y]` that is a signed distance from the center.
     * @param axis - Probe line geometry and page element boxes used to place edge samples.
     */
    function answeringLength(control, pointAt, axis) {
        const STEP = 0.25;
        const COARSE_STEPS = 8;
        const MAX_STEPS = MIN_SIZE / STEP;
        const answers = (steps) => control.contains(elementAt(...pointAt(steps * STEP)));
        if (!answers(0)) return 0;

        // Collect all box entry/exit steps along `direction` (+1 or -1) within [1, limit], and
        // flag when any overlapping element has a non-rectangular or clipped hit region.
        const inspectAxis = (direction, limit) => {
            const { origin, perp, axisStart, axisEnd, perpStart, perpEnd, boxes } = axis;
            const spanStart = direction === 1 ? origin : origin - limit * STEP;
            const spanEnd = direction === 1 ? origin + limit * STEP : origin;
            const steps = [];
            let fineWalk = false;

            for (const box of boxes) {
                if (perp < box[perpStart] || perp >= box[perpEnd]) continue;
                const a = box[axisStart];
                const b = box[axisEnd];
                if (b <= spanStart || a >= spanEnd) continue;

                if (
                    box.clipsRegion ||
                    (box.nonRectangularHit &&
                        !control.contains(box.element) &&
                        !box.element.contains(control))
                ) {
                    fineWalk = true;
                    break;
                }

                if (direction === 1) {
                    const enter = Math.ceil((a - origin) / STEP);
                    if (enter >= 1 && enter <= limit && origin + enter * STEP < b) {
                        steps.push(enter);
                    }
                    const exit = Math.ceil((b - origin) / STEP);
                    if (exit >= 1 && exit <= limit) steps.push(exit);
                } else {
                    const enter = Math.floor((origin - b) / STEP) + 1;
                    if (enter >= 1 && enter <= limit && origin - enter * STEP >= a) {
                        steps.push(enter);
                    }
                    const exit = Math.floor((origin - a) / STEP) + 1;
                    if (exit >= 1 && exit <= limit) steps.push(exit);
                }
            }
            return { steps, fineWalk };
        };

        // Largest step count in [0, limit] before the first miss in `direction` (+1 or -1).
        const reach = (direction, limit) => {
            const { steps, fineWalk } = inspectAxis(direction, limit);
            if (fineWalk) {
                let reached = 0;
                while (reached < limit && answers(direction * (reached + 1))) reached += 1;
                return reached;
            }

            const probes = new Set(steps);
            for (let step = COARSE_STEPS; step < limit; step += COARSE_STEPS) probes.add(step);
            probes.add(limit);
            const sorted = [...probes].sort((first, second) => first - second);

            let low = 0;
            let high = 0;
            for (const next of sorted) {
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

    window.pageChecks = { verticalOverflow, violations };
}
