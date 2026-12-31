import type { House } from "@/components/tables/house-table";
import { filterHaeuser } from "./filter-haeuser";

const haeuser: House[] = [
  { id: "1", name: "Alpha", ort: "Musterstadt", freeApartments: 0 },
  { id: "2", name: "Beta", ort: "Beispielort", freeApartments: 2 },
  { id: "3", name: "Gamma", ort: "", freeApartments: undefined },
];
const ids = (opts: Parameters<typeof filterHaeuser>[1]) => filterHaeuser(haeuser, opts).map((h) => h.id);

describe("filterHaeuser", () => {
  it("filtert nach Belegung, Ort und Suche", () => {
    expect(ids({ filter: "all" })).toEqual(["1", "2", "3"]);
    expect(ids({ filter: "full" })).toEqual(["1"]);
    expect(ids({ filter: "vacant" })).toEqual(["2"]);
    expect(ids({ cityFilter: ["Musterstadt"] })).toEqual(["1"]);
    expect(ids({ searchQuery: "BEISPIEL" })).toEqual(["2"]);
    expect(ids({ filter: "vacant", searchQuery: "alpha" })).toEqual([]);
  });
});
