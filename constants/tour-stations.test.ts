import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { TOUR_STATIONS, getTourStations } from "./tour-stations";

const ROOT = path.resolve(__dirname, "..");
// Ids can also come from a constant, so only the quoted value counts
const searchTerm = (selector: string) => (selector.startsWith("#") ? `"${selector.slice(1)}"` : selector.slice(1, -1));

describe("TOUR_STATIONS", () => {
  it.each(TOUR_STATIONS)("$id: Seite und markierte Elemente gibt es in der App", ({ path: route, elements }) => {
    expect(existsSync(path.join(ROOT, "app/(dashboard)", route, "page.tsx"))).toBe(true);
    for (const selector of elements) {
      // Throws if grep finds nothing
      const files = execFileSync("grep", ["-rlF", "--include=*.tsx", "--exclude=*.test.tsx", searchTerm(selector), "app", "components"], { cwd: ROOT });
      expect(String(files).trim()).not.toBe("");
    }
  });
});

it("zeigt Mitgliedern nur Stationen ihrer Module", () => {
  expect(getTourStations(null)).toHaveLength(3);
  expect(getTourStations(new Set(["mieter"])).map(({ id }) => id)).toEqual(["mieter", "dashboard"]);
  expect(getTourStations(new Set()).map(({ id }) => id)).toEqual(["dashboard"]);
});
