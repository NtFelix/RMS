/** First visible element for a selector; hidden duplicates (e.g. the collapsed navigation) do not count. */
export function findVisible(selector: string): HTMLElement | null {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
        if (element.getClientRects().length > 0) return element;
    }
    return null;
}

/** Resolves with the first truthy result of `check`, which runs again on every DOM change; `null` once aborted. */
export function waitUntil<T>(check: () => T | null | false, signal: AbortSignal): Promise<T | null> {
    return new Promise((resolve) => {
        if (signal.aborted) return resolve(null);
        const initial = check();
        if (initial) return resolve(initial);

        const finish = (result: T | null) => {
            observer.disconnect();
            signal.removeEventListener('abort', onAbort);
            resolve(result);
        };
        const onAbort = () => finish(null);
        const observer = new MutationObserver(() => {
            const result = check();
            if (result) finish(result);
        });

        observer.observe(document.body, { childList: true, subtree: true });
        signal.addEventListener('abort', onAbort);
    });
}
