/** @jest-environment node */

/** Häuserliste zum Neuladen der Tabelle: dieselben Zahlen wie lib/server/haeuser-liste. Alle Daten sind synthetisch. */

import { GET } from "./route";

const DATEN: Record<string, unknown[]> = {
  Haeuser: [{ id: "h1", name: "Musterhaus" }],
  Wohnungen: [
    { id: "w1", name: "EG", haus_id: "h1", groesse: 50, miete: 500 },
    { id: "w2", name: "Keller", haus_id: "h1", groesse: null, miete: 400 },
  ],
  Mieter: [
    { id: "m1", wohnung_id: "w1", auszug: "2016-01-01" },
    { id: "m2", wohnung_id: "w1", auszug: null },
  ],
};

jest.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: jest.fn(async () => ({
    from: (tabelle: string) => ({ select: async () => ({ data: DATEN[tabelle], error: null }) }),
  })),
}));
jest.mock("@/lib/object-scope", () => ({ getAccessibleHaeuserIds: jest.fn(async () => null) }));

describe("GET /api/haeuser", () => {
  it("zählt nach einem Mieterwechsel den aktuellen Mieter und rechnet Wohnungen ohne Größe nicht in die Miete pro m²", async () => {
    const [haus] = await (await GET()).json();
    expect(haus).toMatchObject({ totalApartments: 2, freeApartments: 1, pricePerSqm: "10,00", rent: "900,00" });
  });
});
