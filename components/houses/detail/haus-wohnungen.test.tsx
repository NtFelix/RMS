import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { useModalStore } from "@/hooks/use-modal-store";
import type { HausDetail, HausDetailMieter, HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { HausWohnungenBereich } from "./haus-wohnungen";

jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn() }));

const mieter = (id: string, name: string): HausDetailMieter => ({ id, name, email: null, einzug: "2024-01-01", auszug: null, mietverhaeltnisId: null });
const wohnung = (id: string, name: string, aktuelleMieter: HausDetailMieter[]): HausDetailWohnung => ({
  id, name, groesse: 50, miete: 500, haus_id: "h1", status: aktuelleMieter.length > 0 ? "vermietet" : "frei", mieterVerlauf: aktuelleMieter, aktuelleMieter,
});
const WG = wohnung("w1", "WG", [mieter("m1", "Erika Muster"), mieter("m2", "Max Beispiel"), mieter("m3", "Jona Muster"), mieter("m4", "Kim Test")]);
const LEER = wohnung("w2", "Dach", []);

function detail(rechte: Partial<HausDetailRechte>, wohnungen = [WG, LEER]): HausDetail {
  const belegt = wohnungen.filter((w) => w.status === "vermietet").length;
  return {
    haus: { id: "h1", name: "Testhaus", strasse: null, plz: null, ort: null, groesse: null },
    wohnungen,
    kennzahlen: { wohnungen: wohnungen.length, belegt, frei: wohnungen.length - belegt, flaeche: 100, wohnflaeche: 100, sollMiete: 1000, istMiete: 500, leerstandMiete: 500, mieteProQm: 10 },
    rechte: { wohnungenAnsehen: true, mieterAnsehen: true, mieterErstellen: true, ...rechte } as HausDetailRechte,
    hausAnzahl: 1,
    haeuserAuswahl: [],
    wohnungsLimit: { anzahl: 2, limit: 10, berechtigt: true, sperrgrund: "" },
  };
}

afterEach(() => (useModalStore as unknown as jest.Mock).mockReset());

describe("HausWohnungenBereich", () => {
  it("zeigt jede Wohnung mit allen Mietern und führt zu ihr", () => {
    render(<HausWohnungenBereich detail={detail({})} />);
    expect(screen.getByText("1 frei")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WG" })).toHaveAttribute("href", "/haeuser/h1/wohnungen/w1");
    const leute = within(screen.getByRole("list", { name: "Mieter in WG" })).getAllByRole("listitem");
    expect(leute.map((l) => l.textContent)).toEqual(["EMErika Muster", "MBMax Beispiel", "JMJona Muster", "+1 weitere"]);
    expect(leute[3]).toHaveAttribute("title", "Kim Test");
    expect(screen.getByText("Nicht vermietet")).toBeInTheDocument();
  });

  it("öffnet über das Plus den Mieterdialog mit dieser Wohnung", async () => {
    const openTenantModal = jest.fn();
    // jest.setup.js ersetzt den Store durch eine leere Attrappe
    (useModalStore as unknown as jest.Mock).mockImplementation((waehle: (s: object) => unknown) => waehle({ openTenantModal }));
    render(<HausWohnungenBereich detail={detail({})} />);
    await userEvent.click(screen.getByRole("button", { name: "Mieter in Dach hinzufügen" }));
    expect(openTenantModal).toHaveBeenCalledWith({ status: "mieter", wohnung_id: "w2" }, [WG, LEER]);
  });

  it("nennt ohne mieter:ansehen keine Namen und bietet ohne mieter:erstellen kein Plus an", () => {
    render(<HausWohnungenBereich detail={detail({ mieterAnsehen: false, mieterErstellen: false })} />);
    expect(screen.queryByText(/Muster|Beispiel/)).not.toBeInTheDocument();
    expect(screen.getByText("Kein Zugriff")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Mieter in/ })).not.toBeInTheDocument();
  });

  it("lädt ohne Wohnungen zum Anlegen ein", () => {
    render(<HausWohnungenBereich detail={detail({}, [])} />);
    expect(screen.getByText(/Lege die erste Wohnung an/)).toBeInTheDocument();
    expect(screen.queryByText("Miete und Flächen")).not.toBeInTheDocument();
  });
});

describe("Vertragsstand in der Liste", () => {
  const staende = { v1: { beginn: "2024-01-01", stand: { art: "endet" as const, text: "Gekündigt zum 31.03.2027" } } };
  const MIT = wohnung("w1", "WG", [{ ...mieter("m1", "Erika Muster"), mietverhaeltnisId: "v1" }]);
  const OHNE = wohnung("w3", "EG", [mieter("m2", "Max Beispiel")]);
  const zeige = async (rechte: Partial<HausDetailRechte> = {}) => {
    await act(async () => {
      render(<HausWohnungenBereich detail={detail({ mieterBearbeiten: true, ...rechte }, [MIT, OHNE, LEER])} vertraege={Promise.resolve(staende)} />);
    });
  };
  afterEach(() => jest.mocked(useFeatureFlagEnabled).mockReset());

  it("nennt mit Schalter den Stand und bietet fehlende Verträge zum Anlegen an", async () => {
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(true);
    await zeige();
    expect(screen.getByText("Gekündigt zum 31.03.2027")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Mietvertrag anlegen/ }).map((b) => b.textContent)).toEqual(["Mietvertrag anlegen für EG"]);
  });

  it("sagt ohne das Recht dazu nur, dass kein Vertrag erfasst ist", async () => {
    jest.mocked(useFeatureFlagEnabled).mockReturnValue(true);
    await zeige({ mieterBearbeiten: false });
    expect(screen.getByText("kein Vertrag erfasst")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Mietvertrag anlegen/ })).not.toBeInTheDocument();
  });

  it("zeigt ohne Schalter nichts von Verträgen", async () => {
    await zeige();
    expect(screen.queryByText(/Vertrag|Gekündigt/)).not.toBeInTheDocument();
  });
});
