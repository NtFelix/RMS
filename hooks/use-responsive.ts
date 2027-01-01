"use client";

import { useLayoutEffect, useState } from 'react';

/**
 * Prüft, ob der Inhalt eines Elements breiter ist als das Element selbst.
 *
 * Gemessen wird, sobald das Element im DOM hängt (auch wenn das erst nach der Hydration passiert),
 * und danach bei jeder Größenänderung von Element oder erstem Kind: Fenster, Anmeldung, Feature-Flags,
 * nachgeladene Schrift.
 */
export function useIsOverflowing(): {
    ref: (element: HTMLDivElement | null) => void;
    isOverflowing: boolean;
} {
    const [element, setElement] = useState<HTMLDivElement | null>(null);
    const [isOverflowing, setIsOverflowing] = useState(false);

    useLayoutEffect(() => {
        if (!element) return;

        const checkOverflow = () => setIsOverflowing(element.scrollWidth > element.clientWidth);
        checkOverflow();

        const observer = new ResizeObserver(checkOverflow);
        observer.observe(element);
        if (element.firstElementChild) observer.observe(element.firstElementChild);
        return () => observer.disconnect();
    }, [element]);

    return { ref: setElement, isOverflowing };
}
