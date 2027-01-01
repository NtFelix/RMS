import { haeuserAusWohnungen } from "./haeuser-aus-wohnungen";

it("nennt jedes Haus einmal, nach Namen sortiert, und lässt Wohnungen ohne Haus oder Hausnamen weg", () => {
  expect(
    haeuserAusWohnungen([
      { haus_id: "h10", Haeuser: { name: "Musterhaus 10" } },
      { haus_id: "h2", Haeuser: [{ name: "Musterhaus 2" }] },
      { haus_id: "h10", Haeuser: { name: "Musterhaus 10" } },
      { haus_id: null, Haeuser: null },
      { haus_id: "h3", Haeuser: null },
    ]),
  ).toEqual([{ id: "h2", name: "Musterhaus 2" }, { id: "h10", name: "Musterhaus 10" }]);
});
