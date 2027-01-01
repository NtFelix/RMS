import { act, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { MAX_JE_INSEL, planeInsel, verteileAufInseln, type PortfolioHaus } from "./insel";
import { Portfolio } from "./portfolio";

const haus = (id: string, ort: string | null, belegung: boolean[] = [true, false, true]): PortfolioHaus => ({
  id,
  name: `Haus ${id}`,
  ort,
  belegung,
});

describe("verteileAufInseln", () => {
  it("macht aus jedem Ort eine Insel, Häuser ohne Ort zuletzt", () => {
    const inseln = verteileAufInseln([haus("1", null), haus("2", "Musterstadt"), haus("3", "Beispielort"), haus("4", " Musterstadt ")]);
    expect(inseln.map((i) => [i.ort, i.haeuser.map((h) => h.id)])).toEqual([
      ["Beispielort", ["3"]],
      ["Musterstadt", ["2", "4"]],
      [null, ["1"]],
    ]);
  });

  it("verteilt einen großen Ort auf mehrere Inseln, ohne ein Haus zu verlieren", () => {
    const viele = Array.from({ length: MAX_JE_INSEL * 2 + 1 }, (_, i) => haus(String(i), "Musterstadt"));
    const inseln = verteileAufInseln(viele);
    expect(inseln.map((i) => i.haeuser.length)).toEqual([MAX_JE_INSEL, MAX_JE_INSEL, 1]);
    expect(new Set(inseln.flatMap((i) => i.haeuser.map((h) => h.id))).size).toBe(viele.length);
  });
});

describe("planeInsel", () => {
  it("stellt die höchsten Häuser nach hinten und lässt alle im Bild", () => {
    const insel = planeInsel("Musterstadt", [haus("klein", "x", [true]), haus("a", "x"), haus("b", "x"), haus("hoch", "x", Array(24).fill(true))]);
    expect(insel.haeuser[0].haus.id).toBe("hoch");
    for (const { rahmen } of insel.haeuser) {
      expect(rahmen.x).toBeGreaterThanOrEqual(insel.rahmen.x);
      expect(rahmen.y + rahmen.h).toBeLessThanOrEqual(insel.rahmen.y + insel.rahmen.h + 0.2);
    }
  });
});

describe("Portfolio", () => {
  it("verlinkt jedes Haus und nennt seine Belegung", () => {
    render(<Portfolio haeuser={[haus("1", "Musterstadt"), haus("2", "Musterstadt", [])]} gefiltert={false} />);
    const insel = screen.getByRole("list", { name: "Musterstadt" });
    expect(within(insel).getByRole("link", { name: "Haus 1, 2 von 3 belegt" })).toHaveAttribute("href", "/haeuser/1");
    expect(within(insel).getByRole("link", { name: "Haus 2, Keine Wohnungen" })).toHaveAttribute("href", "/haeuser/2");
  });

  it("nennt unter dem Ort die Fläche seiner Häuser, unbekannte zählt sie nicht", () => {
    render(
      <Portfolio
        haeuser={[{ ...haus("1", "Musterstadt"), flaeche: 350 }, { ...haus("2", "Musterstadt"), flaeche: 580.5 }, haus("3", "Musterstadt"), haus("4", "Beispielort")]}
        gefiltert={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "Musterstadt" }).nextElementSibling).toHaveTextContent("930,5 m²");
    expect(screen.getByRole("heading", { name: "Beispielort" }).nextElementSibling).toBeNull();
  });

  it("unterscheidet leeren Bestand und leeres Filterergebnis", () => {
    const { rerender } = render(<Portfolio haeuser={[]} gefiltert={false} />);
    expect(screen.getByText("Noch keine Häuser angelegt")).toBeInTheDocument();
    rerender(<Portfolio haeuser={[]} gefiltert />);
    expect(screen.getByText("Kein Haus passt zu Suche und Filter")).toBeInTheDocument();
  });
});

describe("Infokarte beim Verweilen", () => {
  const mitInfos: PortfolioHaus = {
    ...haus("1", "Musterstadt"),
    anschrift: "Musterweg 1, 12345 Musterstadt",
    flaeche: 350,
    mieten: { soll: 2880, proQm: 11.73, leerstand: 680 },
  };
  const link = () => within(screen.getByRole("list", { name: "Musterstadt" })).getByRole("link", { name: /Haus 1/ });
  const flaeche = () => link().firstElementChild!;
  // jsdom kennt pointerType nicht
  const zeiger = (art: "mouse" | "touch", ziel: Element = flaeche()) => {
    const ereignis = createEvent.pointerOver(ziel);
    Object.defineProperty(ereignis, "pointerType", { value: art });
    fireEvent(ziel, ereignis);
  };
  const warte = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("öffnet erst nach einer Weile und zeigt, was am Schild fehlt", () => {
    render(<Portfolio haeuser={[mitInfos]} gefiltert={false} />);
    zeiger("mouse");
    warte(500);
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
    warte(200);
    const karte = screen.getByTestId("haus-infokarte");
    expect(karte).toHaveTextContent("Musterweg 1, 12345 Musterstadt");
    expect(within(karte).getByText("Soll-Miete/Monat").parentElement).toHaveTextContent("2.880 €");
    expect(within(karte).getByText("Miete pro m²").parentElement).toHaveTextContent("11,73 €");
    expect(within(karte).getByText("Größe").parentElement).toHaveTextContent("350 m²");
    expect(within(karte).getByText("Leerstand/Monat").parentElement).toHaveTextContent("680 €");
  });

  it("bleibt beim Überfahren und beim Tippen zu", () => {
    render(<Portfolio haeuser={[mitInfos]} gefiltert={false} />);
    zeiger("mouse");
    warte(300);
    fireEvent.pointerLeave(flaeche());
    warte(2000);
    zeiger("touch");
    warte(2000);
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
  });

  it("öffnet mit der Tabulatortaste, aber nicht bei jedem Fokus", () => {
    render(<Portfolio haeuser={[mitInfos]} gefiltert={false} />);
    act(() => link().focus());
    fireEvent.keyUp(link(), { key: "Escape" });
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
    fireEvent.keyUp(link(), { key: "Tab" });
    expect(screen.getByTestId("haus-infokarte")).toBeInTheDocument();
    // Auch vorgelesen: die Karte beschreibt den Link, solange sie offen ist
    expect(link()).toHaveAccessibleDescription(/Soll-Miete/);
    act(() => link().blur());
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
    expect(link()).not.toHaveAttribute("aria-describedby");
  });

  it("nennt ohne Wohnungen keine Mieten von 0 €", () => {
    render(<Portfolio haeuser={[{ ...mitInfos, belegung: [], flaeche: 0, mieten: { soll: 0, proQm: 0, leerstand: 0 } }]} gefiltert={false} />);
    zeiger("mouse");
    warte(700);
    const karte = screen.getByTestId("haus-infokarte");
    expect(karte).toHaveTextContent("WohnungenNoch keine");
    expect(karte).not.toHaveTextContent("€");
  });

  it("weicht dem Kontextmenü, sperrt aber den Klick ins Haus nicht", () => {
    render(
      <Portfolio
        haeuser={[mitInfos]}
        gefiltert={false}
        hausHuelle={(_haus, kind) => (
          <ContextMenu>
            <ContextMenuTrigger asChild>{kind}</ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem>Bearbeiten</ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        )}
      />,
    );
    zeiger("mouse");
    warte(700);
    expect(screen.getByTestId("haus-infokarte")).toBeInTheDocument();
    // Das Kontextmenü hält den Zustand am Link; stünde dort die Infokarte, wäre der Klick ins Haus gesperrt
    expect(link()).toHaveAttribute("data-state", "closed");

    fireEvent.contextMenu(flaeche());
    warte(100);
    expect(screen.getByRole("menuitem", { name: "Bearbeiten" })).toBeInTheDocument();
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
    zeiger("mouse", document.querySelector(".insel-link")!.firstElementChild!);
    warte(1000);
    expect(screen.queryByTestId("haus-infokarte")).not.toBeInTheDocument();
  });
});
