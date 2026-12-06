// Class strings of the agents overview and its loading skeleton. They live in a module without "use client", so
// the server-rendered loading.tsx can use the same values as AgentList and the cards cannot drift apart.

export const AGENT_GRID_CLASS = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"

export const AGENT_CARD_PLACEHOLDER_CLASS = "h-48 animate-pulse rounded-lg border bg-muted/40"

// Results view: run list left, detail right; below xl they stack because the secondary rail takes width.
export const AGENT_RESULTS_GRID_CLASS = "grid grid-cols-1 gap-6 xl:grid-cols-12"
