import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createObjekteUebersicht, mockPathname, renderInObjekteRahmen } from "@/__tests__/utils/objekte-rahmen";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import { leuchtendeWohnungen } from "./bestandshaus";
import { ObjekteAnsichtPille } from "./objekte-ansicht-pille";
import { ObjekteRahmenProvider, useObjekteSteuerung } from "./objekte-rahmen";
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

describe("ObjekteRail: Bestand und Ansicht", () => {
  it.each([
    ["/haeuser", "Häuser"],
    ["/wohnungen", "Wohnungen"],
    ["/haeuser/h1", "Häuser"],
    ["/haeuser/h1/wohnungen/w1", "Häuser"],
  ])("%s: Bestand ist %s", (pathname, aktiv) => {
    zeige({}, pathname);
    // "Häuser" steht in einem Haus auch in der Breadcrumb
    const bestand = within(screen.getByRole("link", { name: "Wohnungen" }).parentElement!);
    for (const name of ["Häuser", "Wohnungen"]) {
      const link = bestand.getByRole("link", { name });
      if (name === aktiv) expect(link).toHaveAttribute("aria-current", "page");
      else expect(link).not.toHaveAttribute("aria-current");
    }
  });

  it("führt aus einem Haus in jede Ansicht der Häuser", () => {
    zeige({}, "/haeuser/h1");
    expect(screen.getByRole("link", { name: "Karte" })).toHaveAttribute("href", "/haeuser?tab=portfolio");
    expect(screen.getByRole("link", { name: "Tabelle" })).toHaveAttribute("href", "/haeuser?tab=houses");
    expect(screen.getByRole("link", { name: "Auswertung" })).toHaveAttribute("href", "/haeuser?tab=overview");
  });

  it("bietet für Wohnungen keine Karte an", () => {
    zeige({}, "/wohnungen");
    expect(screen.queryByRole("link", { name: "Karte" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tabelle" })).toHaveAttribute("href", "/wohnungen?tab=apartments");
  });
});

describe("ObjekteAnsichtPille", () => {
  const setTab = jest.fn();
  const setFilter = jest.fn();
  function Liste() {
    useObjekteSteuerung({ liste: "haeuser", tab: "portfolio", setTab, filter: "all", setFilter, filterCounts: {} });
    return null;
  }
  const pille = (pathname: string, geladen = true) => {
    mockPathname(pathname);
    return render(
      <ObjekteRahmenProvider daten={createObjekteUebersicht()}>
        <ObjekteAnsichtPille />
        {geladen && <Liste />}
      </ObjekteRahmenProvider>,
    );
  };

  it("schaltet die offene Liste um", async () => {
    pille("/haeuser");
    expect(screen.getByRole("button", { name: "Karte" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Tabelle" }));
    expect(setTab).toHaveBeenCalledWith("houses");
  });

  it("steht schon vor den Daten da, aber gesperrt", () => {
    pille("/haeuser", false);
    for (const name of ["Karte", "Tabelle", "Auswertung"]) expect(screen.getByRole("button", { name })).toBeDisabled();
  });

  it("fehlt auf der Seite eines Hauses", () => {
    pille("/haeuser/h1", false);
    expect(screen.queryByRole("group", { name: "Ansicht" })).not.toBeInTheDocument();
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
