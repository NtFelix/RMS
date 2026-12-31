/** @jest-environment node */

/**
 * Tests für die Mieter-Seite (Server Component): Kautionsmanagement (GH-6) und Objekt-Umfang (am Ende der Datei).
 * Kautionsmanagement:
 * - Das Modulrecht `kautionen: ansehen` wird zusätzlich geladen und als Prop `canViewKautionen` weitergereicht.
 * - Der Fallback-Select (RPC-Fehler) liest das Altfeld `kaution` NICHT, sonst würde ein RPC-Fehler das Modulrecht umgehen.
 * - Ohne Modulrecht wird `kaution` auch aus den RPC-Zeilen entfernt (zusätzlich zur Datenbank).
 * Alle Daten sind synthetische Platzhalter.
 */

import React from "react";
import { hasPermission } from "@/lib/permissions";
import { fetchWithRpcFallback } from "@/lib/data-fetching";
import MieterPage from "./page";

const mockFrom = jest.fn();
const mockRpc = jest.fn();

jest.mock("@/lib/server/route-access", () => ({
  requireAuthenticatedUser: jest.fn(async () => ({ supabase: { from: (...args: unknown[]) => mockFrom(...args), rpc: (...args: unknown[]) => mockRpc(...args) } })),
}));

jest.mock("@/lib/data-fetching", () => ({
  fetchWithRpcFallback: jest.fn(),
}));

jest.mock("@/app/mieter-actions", () => ({ handleSubmit: jest.fn() }));
jest.mock("./client-wrapper", () => ({ __esModule: true, default: () => null }));
jest.mock("./skeleton", () => ({ MieterSkeleton: () => null }));

const mockHasPermission = hasPermission as jest.Mock;
const mockFetchWithRpcFallback = fetchWithRpcFallback as jest.Mock;

/** Awaitable Supabase query mock (`select` -> `in` -> `await`). */
function queryResult(data: unknown[]) {
  const query: Record<string, unknown> = {
    in: jest.fn(() => query),
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) => resolve({ data, error: null }),
  };
  return query;
}

/** Renders the async content component of the page and returns the props of the client view. */
async function renderPageProps(): Promise<Record<string, unknown>> {
  const suspense = MieterPage() as React.ReactElement<{ children: React.ReactElement }>;
  const content = suspense.props.children;
  const view = (await (content.type as (props: unknown) => Promise<React.ReactElement>)(content.props)) as React.ReactElement;
  return view.props as Record<string, unknown>;
}

function allow(rights: Record<string, boolean>) {
  mockHasPermission.mockImplementation(async (modul: string, aktion: string) => rights[`${modul}:${aktion}`] ?? false);
}

const MIETER_RECHTE = { "mieter:ansehen": true, "mieter:erstellen": true, "mieter:bearbeiten": true, "mieter:loeschen": true };

beforeEach(() => {
  jest.clearAllMocks();
  mockRpc.mockResolvedValue({ data: null, error: null }); // get_accessible_haeuser_ids: unrestricted
  mockFrom.mockImplementation(() => ({ select: jest.fn(() => queryResult([])) }));
});

describe("MieterPage - Kaution (GH-6)", () => {
  it("loads the module right kautionen:ansehen and passes it on as canViewKautionen", async () => {
    mockFetchWithRpcFallback.mockResolvedValue([]);

    allow({ ...MIETER_RECHTE, "kautionen:ansehen": true });
    expect((await renderPageProps()).canViewKautionen).toBe(true);
    expect(mockHasPermission).toHaveBeenCalledWith("kautionen", "ansehen");

    allow({ ...MIETER_RECHTE });
    expect((await renderPageProps()).canViewKautionen).toBe(false);
  });

  it("does not grant the module right through the tenant rights (kautionen:ansehen decides alone)", async () => {
    mockFetchWithRpcFallback.mockResolvedValue([]);
    allow({ ...MIETER_RECHTE, "mieter:bearbeiten": true });

    expect((await renderPageProps()).canViewKautionen).toBe(false);
  });

  it("selects explicit tenant columns without the legacy field kaution in the fallback", async () => {
    // RPC schlägt fehl -> Fallback wird ausgeführt (die RPC-Wrapper-Funktion ruft ihn mit der Fallback-Funktion auf).
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, _rpc: string, _args: unknown, fallback: () => Promise<unknown>) => fallback());
    const selectCalls: string[] = [];
    mockFrom.mockImplementation(() => ({
      select: jest.fn((columns: string) => {
        selectCalls.push(columns);
        return queryResult([]);
      }),
    }));
    allow({ ...MIETER_RECHTE, "kautionen:ansehen": true });

    await renderPageProps();

    // GH-30: name, email und telefonnummer kommen aus der eingebetteten Person, nicht mehr als Spalten von "Mieter"
    const mieterSelect = selectCalls.find((columns) => columns.includes("person:Personen!fk_mieter_person"));
    expect(mieterSelect).toBeDefined();
    expect(mieterSelect).not.toMatch(/kaution/i);
    expect(mieterSelect).not.toMatch(/\*/);
    expect(mieterSelect).not.toMatch(/bewerbung_|telefonnummer|\bstatus\b|\bname\b/);
  });

  it("keeps the deposit of the RPC row with the module right", async () => {
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, rpc: string) =>
      rpc === "get_mieter_details_overview"
        ? [{ id: "t1", name: "Test Mieter", wohnung_id: null, kaution: { amount: 1500, status: "Erhalten" } }]
        : []
    );
    allow({ ...MIETER_RECHTE, "kautionen:ansehen": true });

    const props = await renderPageProps();
    const tenants = props.initialTenants as Array<{ id: string; kaution?: unknown }>;

    expect(tenants).toHaveLength(1);
    expect(tenants[0].kaution).toEqual({ amount: 1500, status: "Erhalten" });
  });

  it("removes the deposit from the RPC rows without the module right (in addition to the database)", async () => {
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, rpc: string) =>
      rpc === "get_mieter_details_overview"
        ? [{ id: "t1", name: "Test Mieter", wohnung_id: null, kaution: { amount: 1500, status: "Erhalten" } }]
        : []
    );
    allow({ ...MIETER_RECHTE });

    const props = await renderPageProps();
    const tenants = props.initialTenants as Array<{ id: string; kaution?: unknown }>;

    expect(tenants).toHaveLength(1);
    expect(tenants[0].kaution).toBeNull();
  });

  it("sets the status of every mieter row to 'mieter', also when the legacy column still says 'bewerber'", async () => {
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, rpc: string) =>
      rpc === "get_mieter_details_overview"
        ? [
            { id: "t1", name: "Test Mieter", wohnung_id: null, status: "bewerber" },
            { id: "t2", name: "Test Mieter 2", wohnung_id: null },
          ]
        : []
    );
    allow({ ...MIETER_RECHTE });

    const props = await renderPageProps();
    const tenants = props.initialTenants as Array<{ id: string; status?: unknown }>;

    expect(tenants.map((t) => t.status)).toEqual(["mieter", "mieter"]);
  });
});

describe("MieterPage - Objekt-Umfang", () => {
  type Zeile = Record<string, unknown>;

  const DATEN: Record<string, Zeile[]> = {
    Wohnungen: [
      { id: "w1", haus_id: "h1", name: "Wohnung 1" },
      { id: "w2", haus_id: "h2", name: "Wohnung 2" },
    ],
    Mieter: [
      { id: "m1", wohnung_id: "w1" },
      { id: "m2", wohnung_id: "w2" },
      { id: "m-ohne", wohnung_id: null },
    ],
  };

  /** Query-Mock, der `in` wirklich anwendet, damit ein fehlender Filter im Ergebnis sichtbar wird. */
  function filterbar(rows: Zeile[]): unknown {
    return {
      in: (column: string, values: unknown[]) => filterbar(rows.filter((row) => values.includes(row[column]))),
      then: (resolve: (value: { data: Zeile[]; error: null }) => unknown) => resolve({ data: rows, error: null }),
    };
  }

  const ids = (rows: unknown) => (rows as Array<{ id: string }>).map((row) => row.id);

  /** Ergebnisse der Fallback-Abfragen selbst: Der Nachfilter der Seite würde Lücken darin sonst verdecken. */
  let fallback: Record<string, unknown>;

  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    fallback = {};
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    allow({ ...MIETER_RECHTE });
    mockFrom.mockImplementation((table: string) => ({ select: () => filterbar(DATEN[table]) }));
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, rpc: string, _args: unknown, run: () => Promise<unknown>) => {
      fallback[rpc] = await run();
      return fallback[rpc];
    });
  });

  afterEach(() => consoleError.mockRestore());

  async function lade() {
    const props = await renderPageProps();
    return {
      seite: { wohnungen: ids(props.initialWohnungen), mieter: ids(props.initialTenants) },
      abfrage: { wohnungen: ids(fallback.get_mieter_wohnungen_overview), mieter: ids(fallback.get_mieter_details_overview) },
    };
  }

  const NICHTS = { wohnungen: [], mieter: [] };

  it("lädt bei einem Fehler der Umfangs-RPC kein Haus statt aller und protokolliert ihn (fail-closed)", async () => {
    const error = { message: "rpc kaputt" };
    mockRpc.mockResolvedValue({ data: null, error });

    expect(await lade()).toEqual({ seite: NICHTS, abfrage: NICHTS });
    expect(consoleError).toHaveBeenCalledWith("get_accessible_haeuser_ids fehlgeschlagen:", error);
  });

  it("filtert bei einem Fehler der Umfangs-RPC auch die Zeilen der Overview-RPCs", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "rpc kaputt" } });
    mockFetchWithRpcFallback.mockImplementation(async (_supabase: unknown, rpc: string) =>
      rpc === "get_mieter_details_overview" ? [{ id: "m1", wohnung_id: "w1" }] : [{ id: "w1", haus_id: "h1" }]
    );

    const props = await renderPageProps();

    expect(props.initialWohnungen).toEqual([]);
    expect(props.initialTenants).toEqual([]);
  });

  it("lädt bei leerer Liste keine Zeilen", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });

    expect(await lade()).toEqual({ seite: NICHTS, abfrage: NICHTS });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("lädt bei eingeschränkter Liste nur die Häuser im Umfang", async () => {
    mockRpc.mockResolvedValue({ data: ["h1"], error: null });

    const nurH1 = { wohnungen: ["w1"], mieter: ["m1"] };
    expect(await lade()).toEqual({ seite: nurH1, abfrage: nurH1 });
  });

  it("lädt keine Mieter, wenn die Häuser im Umfang keine Wohnung haben", async () => {
    mockRpc.mockResolvedValue({ data: ["h-ohne-wohnung"], error: null });

    expect(await lade()).toEqual({ seite: NICHTS, abfrage: NICHTS });
  });

  it("lädt keine Mieter und protokolliert es, wenn die Wohnungen im Umfang nicht geladen werden können", async () => {
    mockRpc.mockResolvedValue({ data: ["h1"], error: null });
    const error = { message: "Abfrage kaputt" };
    let umfangsAbfragen = 0;
    mockFrom.mockImplementation((table: string) => ({
      select: (columns: string) => {
        if (table !== "Wohnungen" || columns !== "id") return filterbar(DATEN[table]);
        umfangsAbfragen += 1;
        return { in: () => Promise.resolve({ data: null, error }) };
      },
    }));

    const { seite, abfrage } = await lade();

    expect(seite).toEqual(NICHTS);
    expect(abfrage.mieter).toEqual([]);
    expect(umfangsAbfragen).toBe(1);
    expect(consoleError).toHaveBeenCalledWith("Wohnungen im Objekt-Umfang konnten nicht geladen werden:", error);
  });

  it("lädt bei null alle Häuser", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });

    const alles = { wohnungen: ["w1", "w2"], mieter: ["m1", "m2", "m-ohne"] };
    expect(await lade()).toEqual({ seite: alles, abfrage: alles });
  });
});
