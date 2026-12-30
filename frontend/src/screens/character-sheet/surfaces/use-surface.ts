import { useCallback, useRef, useState, type RefObject } from 'react';
import type { ViewInstance } from 'react-native';

import type { CharacterSheet } from '@/api/character-sheet';
import type { Opened, SurfaceName } from '@/components/sheet-containers/surface-context';

import type { SurfaceContent } from '.';

type UseSurfaceOptions = {
    sheet: CharacterSheet | undefined;
    content: SurfaceContent;
    bodyRef: RefObject<ViewInstance | null>;
};

/**
 * Keeps track of the sheet's one open surface and the control that gets focus when it closes. Its
 * `opening` changes whenever a control replaces what's open, even with the same surface.
 *
 * @param options.sheet - The character, whose status marks come and go while Status is open.
 * @param options.content - The surfaces there are.
 * @param options.bodyRef - What gets focus when the opener has gone and nothing replaces it.
 */
export function useSurface({ sheet, content, bodyRef }: UseSurfaceOptions) {
    const [opened, setOpened] = useState<(Opened & { opening: number }) | null>(null);
    const isOpen = useRef(false);
    const returnFocusTo = useRef<ViewInstance | null>(null);

    const openerRef = useCallback(
        (view: ViewInstance | null) => {
            // React takes the ref off the opener as the surface closes, just before focus goes back
            // to it. While the surface is open, though, the opener has really gone.
            if (view) returnFocusTo.current = view;
            else if (isOpen.current) returnFocusTo.current = bodyRef.current;
        },
        [bodyRef],
    );

    const open = (surface: SurfaceName, control?: string) => {
        if (!content[surface]) return;
        isOpen.current = true;
        setOpened((last) => ({ surface, control, opening: (last?.opening ?? 0) + 1 }));
    };
    const close = () => {
        isOpen.current = false;
        setOpened(null);
    };

    // Condition takes over from a status mark that has gone.
    const isMarkGone =
        opened?.surface === 'status' && (!sheet || !hasStatus(sheet, opened.control));

    return {
        opened: opened && isMarkGone ? { ...opened, control: undefined } : opened,
        open,
        close,
        openerRef,
        returnFocusTo,
    };
}

/** Whether the sheet has a mark for a status, by its `PlateStatus` name. */
function hasStatus(sheet: CharacterSheet, status: string | undefined) {
    if (status === 'exhaustion') return sheet.exhaustion_level > 0;
    if (status === 'inspiration') return sheet.inspiration;
    return sheet.conditions.some(({ key }) => status === `condition:${key}`);
}
