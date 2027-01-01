/**
 * The controls on the header plates. The sheet swaps one plate for another as it scrolls or the
 * window changes, so naming each control lets keyboard focus move to its twin on the other plate.
 */
export type PlateControl =
    | 'back'
    | 'hit-points'
    | 'armor'
    | 'initiative'
    | 'speed'
    | 'fourth-stat'
    | 'concentration'
    | 'status'
    | 'condition'
    | 'rest'
    | 'menu';

/**
 * Which status a `status` mark shows, or `several` for the one mark on a compact plate that stands for
 * more than one. A condition can have any key, so its prefix keeps it apart.
 */
export type PlateStatus = `condition:${string}` | 'exhaustion' | 'inspiration' | 'several';

/**
 * Props that name a plate control. React Native Web writes `dataSet` as `data-*` attributes, which
 * may repeat, unlike ids: the tall plate can have several status marks. React Native's types leave
 * `dataSet` out, and native platforms ignore it.
 *
 * @param control - The control's name, or undefined for one that isn't on a plate.
 * @param status - Which status a `status` mark shows. Leave it out for any other control.
 */
export function plateControlProps(control: PlateControl | undefined, status?: PlateStatus): object {
    return { dataSet: { plateControl: control, plateStatus: status } };
}

/**
 * Finds the control to move keyboard focus to when a plate control goes, on the web. That's the one
 * with the same name, and among several status marks, the one for the same status. A status without a
 * mark of its own, such as on a compact plate, gets the first mark there is.
 *
 * @param plate - The part of the page that holds the plate, once the control has gone.
 * @param removed - The control that went.
 * @returns The control, or null when the plate has none by that name.
 */
export function findPlateTwin(plate: Element, removed: Element): Element | null {
    const control = removed.getAttribute('data-plate-control');
    if (!control) return null;

    const status = removed.getAttribute('data-plate-status');
    const twins = [...plate.querySelectorAll(`[data-plate-control="${control}"]`)];
    return (
        twins.find((twin) => twin.getAttribute('data-plate-status') === status) ?? twins[0] ?? null
    );
}
