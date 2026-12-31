import type { ReactElement } from 'react';

import { SurfaceContext } from '@/components/sheet-containers/surface-context';

/**
 * Renders `ui` as if it were on a sheet with nothing open.
 *
 * @param ui - The plate or control to render.
 * @param open - Called with what each control opens.
 */
export function withSurfaces(ui: ReactElement, open: (surface: string, control?: string) => void) {
    return (
        <SurfaceContext
            value={{
                opened: null,
                open,
                openerRef: () => {},
                returnFocusTo: { current: null },
                panel: { width: 0, top: 0, endInset: 0 },
            }}
        >
            {ui}
        </SurfaceContext>
    );
}
