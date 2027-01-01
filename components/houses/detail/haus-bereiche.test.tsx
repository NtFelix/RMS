import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useKautionenSichtbar } from "@/hooks/use-kaution-flag";
import { createObjekteUebersicht, mockPathname, renderInObjekteRahmen } from "@/__tests__/utils/objekte-rahmen";
import { letzteMonate } from "@/lib/haus-verlauf";
import type { HausDetailRechte } from "@/lib/server/haus-detail";
import type { HausBuchung } from "@/lib/server/haus-bereiche";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { HausAbrechnungenBereich } from "./haus-abrechnungen";
import { erlaubteBereiche } from "./haus-bereiche";
import { HausFinanzenBereich } from "./haus-finanzen";
import { HausReiter } from "./haus-reiter";

jest.mock("@/hooks/use-kaution-flag", () => ({ useKautionenSichtbar: jest.fn(() => false) }));

const HAUS = { id: "h1", name: "Testhaus" };
const rechte = (an: Partial<HausDetailRechte>) => an as HausDetailRechte;
const ALLE = rechte({ wohnungenAnsehen: true, finanzenAnsehen: true, kautionenAnsehen: true, betriebskostenAnsehen: true, zaehlerAnsehen: true });

afterEach(() => jest.restoreAllMocks());

describe("HausReiter", () => {
  it("verlinkt alle erlaubten Bereiche und markiert den offenen", () => {
    mockPathname("/haeuser/h1/abrechnungen");
    render(<HausReiter bereiche={erlaubteBereiche("h1", ALLE)} />);
    expect(screen.getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Übersicht", "/haeuser/h1"],
      ["Wohnungen & Mieter", "/haeuser/h1/wohnungen"],
      ["Finanzen", "/haeuser/h1/finanzen"],
      ["Abrechnungen", "/haeuser/h1/abrechnungen"],
      ["Zähler", "/haeuser/h1/zaehler"],
    ]);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Abrechnungen");
  });

  it("zeigt Kautionen erst mit dem Schalter, zwischen Finanzen und Abrechnungen", () => {
    mockPathname("/haeuser/h1/kautionen/k1");
    jest.mocked(useKautionenSichtbar).mockReturnValueOnce(true);
    render(<HausReiter bereiche={erlaubteBereiche("h1", ALLE)} />);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Übersicht", "Wohnungen & Mieter", "Finanzen", "Kautionen", "Abrechnungen", "Zähler"]);
    expect(screen.getByRole("link", { name: "Kautionen" })).toHaveAttribute("aria-current", "true");
  });

  it("zeigt nur Bereiche mit Leserecht, ohne einen einzigen gar keine Reiter", () => {
    mockPathname("/haeuser/h1");
    const { rerender } = render(<HausReiter bereiche={erlaubteBereiche("h1", rechte({ zaehlerAnsehen: true }))} />);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Übersicht", "Zähler"]);
    rerender(<HausReiter bereiche={erlaubteBereiche("h1", rechte({}))} />);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("rechnet eine einzelne Wohnung zu Wohnungen & Mieter, ohne sie als diese Seite auszugeben", () => {
    mockPathname("/haeuser/h1/wohnungen/w1");
    render(<HausReiter bereiche={erlaubteBereiche("h1", ALLE)} />);
    expect(screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current")).map((l) => [l.textContent, l.getAttribute("aria-current")])).toEqual([
      ["Wohnungen & Mieter", "true"],
    ]);
  });
});

describe("HausFinanzenBereich", () => {
  const monate = letzteMonate("2026-12-31");
  const buchung = (i: number): HausBuchung => ({ id: `f${i}`, name: `Buchung ${i}`, datum: "2026-12-01", betrag: 10, einnahme: i % 2 === 0, wohnung: "EG" });
  const ergebnis = {
    status: "ok" as const,
    daten: { monate, einnahmen: [...Array(11).fill(0), 1000], ausgaben: [...Array(11).fill(0), 250], hatBuchungen: true, buchungen: Array.from({ length: 30 }, (_, i) => buchung(i)) },
  };

  it("nennt den Überschuss, lädt weitere Buchungen nach und erklärt, was fehlt", async () => {
    renderInObjekteRahmen(<HausFinanzenBereich haus={HAUS} ergebnis={ergebnis} />, {
      pathname: "/haeuser/h1/finanzen",
      daten: createObjekteUebersicht({ hausNamen: { h1: "Testhaus" } }),
    });
    expect(screen.getByText(/^750,00\s€$/)).toBeInTheDocument();
    expect(screen.getByText(/Buchungen ohne Wohnung stehen unter Finanzen/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Testhaus" })).toHaveAttribute("href", "/haeuser/h1");
    expect(screen.getAllByText(/^Buchung \d+$/)).toHaveLength(25);
    await userEvent.click(screen.getByRole("button", { name: "Weitere 5 anzeigen" }));
    expect(screen.getAllByText(/^Buchung \d+$/)).toHaveLength(30);
  });

  it("nennt die gefilterte Wohnung und führt zurück zu allen Buchungen des Hauses", () => {
    render(<HausFinanzenBereich haus={HAUS} wohnung={{ id: "w1", name: "EG links" }} ergebnis={ergebnis} />);
    expect(screen.getByText("Nur EG links")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toContain("/haeuser/h1/finanzen");
  });

  it("zeigt eine negative Ausgabe als Zufluss, passend zur Summe", () => {
    const erstattung: HausBuchung = { id: "e", name: "Erstattung", datum: "2026-12-01", betrag: -150, einnahme: false, wohnung: null };
    render(<HausFinanzenBereich haus={HAUS} ergebnis={{ status: "ok", daten: { ...ergebnis.daten, buchungen: [erstattung] } }} />);
    expect(screen.getByText("Erstattung").closest("li")).toHaveTextContent(/Ausgabe \+150,00\s€$/);
  });

  it("meldet einen Ladefehler", () => {
    render(<HausFinanzenBereich haus={HAUS} ergebnis={{ status: "fehler" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("konnte nicht geladen werden");
  });
});

describe("HausAbrechnungenBereich", () => {
  it("summiert Kostenarten und Zählerkosten", () => {
    const abrechnung = {
      id: "n1", startdatum: "2025-01-01", enddatum: "2025-12-31", nebenkostenart: ["Grundsteuer", "Müll"], betrag: [800, 100],
      zaehlerkosten: { kaltwasser: 100 }, gesamt_flaeche: 100,
    } as unknown as OptimizedNebenkosten;
    render(<HausAbrechnungenBereich haus={HAUS} ergebnis={{ status: "ok", daten: [abrechnung] }} />);
    const karte = within(screen.getByRole("list", { name: "Abrechnungen des Hauses" }));
    expect(karte.getByText(/^1\.000,00\s€$/)).toBeInTheDocument();
    expect(karte.getByText(/^10,00\s€ pro m²$/)).toBeInTheDocument();
    expect(karte.getByRole("button", { name: "Abrechnung 01.01.2025 – 31.12.2025 öffnen" })).toBeInTheDocument();
  });
});
