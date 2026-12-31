import { render, screen, within } from "@testing-library/react";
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
    expect(screen.getByText("2 Häuser · 2 von 3 Wohnungen belegt")).toBeInTheDocument();
  });

  it("unterscheidet leeren Bestand und leeres Filterergebnis", () => {
    const { rerender } = render(<Portfolio haeuser={[]} gefiltert={false} />);
    expect(screen.getByText("Noch keine Häuser angelegt")).toBeInTheDocument();
    rerender(<Portfolio haeuser={[]} gefiltert />);
    expect(screen.getByText("Kein Haus passt zu Suche und Filter")).toBeInTheDocument();
  });
});
