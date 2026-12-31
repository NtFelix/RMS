import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

describe("ObjekteRail: Ansicht", () => {
  const ZIELE = {
    Karte: "/haeuser?tab=portfolio",
    Häuser: "/haeuser?tab=houses",
    Wohnungen: "/wohnungen",
    Auswertung: "/objekte/auswertung",
  };
  // "Häuser" steht in einem Haus auch in der Breadcrumb
  const eintrag = (name: string) => within(screen.getByRole("link", { name: "Karte" }).parentElement!).getByRole("link", { name });

  it.each([
    ["/haeuser", "Karte"],
    ["/wohnungen", "Wohnungen"],
    ["/objekte/auswertung", "Auswertung"],
    ["/haeuser/h1", "Karte"],
    ["/haeuser/h1/wohnungen/w1", "Karte"],
  ])("%s: %s ist markiert, alle Einträge führen an ihr Ziel", (pathname, aktiv) => {
    zeige({}, pathname);
    for (const [name, href] of Object.entries(ZIELE)) {
      expect(eintrag(name)).toHaveAttribute("href", href);
      if (name === aktiv) expect(eintrag(name)).toHaveAttribute("aria-current", "page");
      else expect(eintrag(name)).not.toHaveAttribute("aria-current");
    }
  });

  it("markiert die gewählte Ansicht der Häuser schon, bevor ihre Seite geladen ist", async () => {
    const pfad = mockPathname("/objekte/auswertung");
    const rahmen = () => (
      <ObjekteRahmenProvider daten={createObjekteUebersicht()}>
        <ObjekteRail />
      </ObjekteRahmenProvider>
    );
    const { rerender } = render(rahmen());
    await userEvent.click(eintrag("Häuser"));
    pfad.mockReturnValue("/haeuser");
    rerender(rahmen());
    expect(eintrag("Häuser")).toHaveAttribute("aria-current", "page");
    expect(eintrag("Karte")).not.toHaveAttribute("aria-current");
  });

  it("zeigt in der Auswertung keine Filter und die kurze Breadcrumb", () => {
    zeige({}, "/objekte/auswertung");
    expect(screen.queryByTestId("filter-all")).not.toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent(/Objekte.*Auswertung/);
    expect(screen.getByRole("banner")).not.toHaveTextContent("Häuser");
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
