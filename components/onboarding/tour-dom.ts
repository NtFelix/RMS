/** First visible element for a selector; hidden duplicates (e.g. the collapsed navigation) do not count. */
export function findVisible(selector: string): HTMLElement | null {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
        if (element.getClientRects().length > 0) return element;
    }
    return null;
}

/** Dialogs, sheets and menus stay in the DOM with data-state="closed" while their closing animation runs. */
export function isOpen(selector: string): boolean {
    const element = findVisible(selector);
    return element !== null && element.dataset.state !== 'closed';
}

/**
 * Resolves with the first truthy result of `check`, which runs again on every DOM change. Resolves with `null` when
 * the timeout is over or the signal aborts, so the caller has to look at `signal.aborted` to tell the two apart.
 */
export function waitUntil<T>(check: () => T | null | false, signal: AbortSignal, timeout?: number): Promise<T | null> {
    return new Promise((resolve) => {
        if (signal.aborted) return resolve(null);
        const initial = check();
        if (initial) return resolve(initial);

        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = (result: T | null) => {
            observer.disconnect();
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            resolve(result);
        };
        const onAbort = () => finish(null);
        const observer = new MutationObserver(() => {
            const result = check();
            if (result) finish(result);
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-state', 'disabled', 'id'],
        });
        signal.addEventListener('abort', onAbort);
        if (timeout !== undefined) timer = setTimeout(() => finish(null), timeout);
    });
}
