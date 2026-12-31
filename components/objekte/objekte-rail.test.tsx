import { act, render, screen } from "@testing-library/react";
import { createObjekteUebersicht, mockPathname, renderInObjekteRahmen } from "@/__tests__/utils/objekte-rahmen";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import { leuchtendeWohnungen } from "./bestandshaus";
import { ObjekteRahmenProvider } from "./objekte-rahmen";
import { ObjekteRail } from "./objekte-rail";

afterEach(() => jest.restoreAllMocks());

const kennzahlen = () => screen.getByTestId("objekte-kennzahlen");
const zeige = (daten: Partial<ObjekteUebersicht>, pathname = "/haeuser") =>
  renderInObjekteRahmen(<div />, { pathname, daten: createObjekteUebersicht(daten) });

describe("ObjekteRail: Kennzahlen", () => {
  it("zeigt die Zahlen des Servers", () => {
    zeige({ haeuser: 3, wohnungen: 14, freieWohnungen: 4, mieteProQm: 13.888 });
    expect(kennzahlen()).toHaveTextContent("3 Häuser");
    expect(kennzahlen()).toHaveTextContent("14 Wohnungen");
    expect(kennzahlen()).toHaveTextContent("4freifreie Wohnungen");
    expect(kennzahlen()).toHaveTextContent("13,89 €Ø Miete pro m²");
    expect(screen.getByRole("meter", { name: "Belegung" })).toHaveAttribute("aria-valuetext", "71 %");
  });

  it("nennt ein einzelnes Haus und eine einzelne Wohnung in der Einzahl", () => {
    zeige({ haeuser: 1, wohnungen: 1 });
    expect(kennzahlen()).toHaveTextContent(/1 Haus1 Wohnung(?!en)/);
  });

  it("zeigt eine echte Null und ohne Wohnungen keine erfundene Belegung", () => {
    zeige({ haeuser: 3 });
    expect(kennzahlen()).toHaveTextContent("0freifreie Wohnungen");
    expect(screen.getByRole("meter", { name: "Belegung" })).toHaveAttribute("aria-valuetext", "–");
  });

  it("zeigt Striche statt falscher Nullen, wenn die Daten fehlen", () => {
    zeige({ verfuegbar: false });
    expect(kennzahlen()).toHaveTextContent("– Häuser– WohnungenBelegung––freifreie Wohnungen–Ø Miete pro m²");
    expect(kennzahlen()).not.toHaveTextContent("0");
  });

  it("zeigt die Beschriftungen sofort und die Zahlen, sobald sie da sind", async () => {
    mockPathname("/haeuser");
    let liefern!: (daten: ObjekteUebersicht) => void;
    const daten = new Promise<ObjekteUebersicht>((resolve) => (liefern = resolve));
    await act(async () => {
      render(
        <ObjekteRahmenProvider daten={daten}>
          <ObjekteRail />
        </ObjekteRahmenProvider>,
      );
    });
    for (const text of ["Häuser", "Wohnungen", "Belegung", "Ø Miete pro m²"]) expect(kennzahlen()).toHaveTextContent(text);
    expect(kennzahlen()).not.toHaveTextContent(/\d/);

    await act(async () => liefern(createObjekteUebersicht({ haeuser: 2, wohnungen: 5 })));
    expect(kennzahlen()).toHaveTextContent("2 Häuser");
    expect(kennzahlen()).toHaveTextContent("5 Wohnungen");
  });

  it.each([
    ["/haeuser", true],
    ["/wohnungen", true],
    ["/haeuser/h1", false],
    ["/haeuser/h1/wohnungen/w1", false],
  ])("%s: gezeichnetes Haus sichtbar = %s", (pathname, sichtbar) => {
    zeige({ haeuser: 1 }, pathname);
    expect(screen.getByTestId("uebersicht-haus").classList.contains("opacity-0")).toBe(!sichtbar);
  });
});

describe("leuchtendeWohnungen", () => {
  it.each([
    [0, 0, 0],
    [14, 14, 0],
    [14, 0, 3],
    [14, 4, 2],
    [100, 1, 2],
    [100, 99, 1],
  ])("%s Wohnungen, davon %s frei: %s von 3 hell", (wohnungen, freieWohnungen, hell) => {
    expect(leuchtendeWohnungen({ wohnungen, freieWohnungen })).toBe(hell);
  });
});
