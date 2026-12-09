// Classes shared by the storage stat of the rail (cloud-storage-rail.tsx) and the loading skeleton of the page
// (app/(dashboard)/dateien/skeleton.tsx, a server module). No "use client": constants of a client module cannot be
// read on the server.

// The hint under the storage value has the same height in every state (loading, no storage in the plan, no limit,
// limit with progress bar: 6 px bar + 6 px gap + one 16 px text line). The limit arrives client-side after hydration;
// a hint that changed its height would push the other rail sections down.
export const STORAGE_HINT_CLASS = "flex min-h-7 flex-col gap-1.5"
