/**
 * The controls that both header plates show. The sheet swaps one plate for the other as it scrolls,
 * so naming each control lets keyboard focus move to its twin on the other plate.
 */
export type PlateControl = 'back' | 'hit-points' | 'armor' | 'concentration' | 'status';

/** The DOM attribute that holds a plate control's name on the web. */
export const PLATE_CONTROL_ATTRIBUTE = 'data-plate-control';

/**
 * Props that name a plate control. React Native Web writes `dataSet` as `data-*` attributes, which
 * may repeat, unlike ids: the tall plate can have several status marks. React Native's types leave
 * `dataSet` out, and native platforms ignore it.
 *
 * @param control - The control's name, or undefined for a control with no twin on the other plate.
 */
export function plateControlProps(control: PlateControl | undefined): object {
    return { dataSet: { plateControl: control } };
}
