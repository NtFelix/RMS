// Class strings of the agents overview and its loading skeleton. They live in a module without "use client", so
// the server-rendered loading.tsx can use the same values as AgentList and the cards cannot drift apart.

export const AGENT_GRID_CLASS = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"

// Height of AgentCard with a description of one line (measured 218.5 px at 1280 and 1920 px; without description
// 185 px, two lines 238 px; the grid row takes the tallest card). The card has no fixed height, so this follows its
// structure: if the card changes, measure again (agent-layout-classes.test.tsx pins the anchors).
export const AGENT_CARD_PLACEHOLDER_CLASS = "h-[220px] animate-pulse rounded-lg border bg-muted/40"

// Agent list in the rail of the results view. The number of agents is unknown while the page loads, and the "Status"
// section sits below, so a list that grows with the data would push it down when the agents arrive. The list has a
// floor of four rows (all agents + three) and scrolls from eight rows on instead of growing. The skeleton uses the
// same class with four placeholder rows, so loading and loaded state are equally high for up to four rows. The
// negative margin offsets the padding, which only keeps the focus ring of the rows from being clipped by the
// scroll container (floor = 4 rows of 32 px + 3 gaps of 4 px + 2 x 4 px padding).
export const AGENT_RAIL_LIST_CLASS =
  "-mx-1 -my-1 flex min-h-[9.25rem] max-h-[16.25rem] flex-col gap-1 overflow-y-auto px-1 py-1"

// Results view: run list left, detail right; below xl they stack because the secondary rail takes width.
export const AGENT_RESULTS_GRID_CLASS = "grid grid-cols-1 gap-6 xl:grid-cols-12"
