import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeatureFlagEnabled, usePostHog } from "posthog-js/react";
import { mieterZusammenfuehrenAction, mietverhaeltnisAnlegenAction } from "@/app/mietverhaeltnis-actions";
import { toast } from "@/hooks/use-toast";
import { letzteMonate } from "@/lib/haus-verlauf";
import type { HausVertrag } from "@/lib/mietvertrag";
import type { HausDetail, HausDetailMieter, HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { MietvertragDetail } from "./mietvertrag-detail";
import { WohnungDetail } from "./wohnung-detail";

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRouter = { push: mockPush, replace: mockReplace, refresh: jest.fn() };
jest.mock("next/navigation", () => ({ ...jest.requireActual("next/navigation"), useRouter: () => mockRouter, usePathname: () => "/haeuser/h1/wohnungen/w1" }));
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn(), usePostHog: jest.fn() }));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));
jest.mock("@/app/mietverhaeltnis-actions", () => ({
  mietverhaeltnisAnlegenAction: jest.fn(),
  mieterZusammenfuehrenAction: jest.fn(),
  getMietverhaeltnisUebersichtAction: jest.fn(),
}));
jest.mock("@/app/mietverhaeltnis-dokument-actions", () => ({ getVertragsdokumentAction: jest.fn(async () => ({ success: true, data: null })) }));

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const HEUTE = "2027-01-01";
const ALLE_RECHTE = {
  wohnungenAnsehen: true, wohnungBearbeiten: true, mieterAnsehen: true, mieterErstellen: true, mieterBearbeiten: true,
  finanzenAnsehen: true, zaehlerAnsehen: true,
} as HausDetailRechte;
const mieter = (id: string, name: string, extra: Partial<HausDetailMieter> = {}): HausDetailMieter => ({
  id, name, email: null, einzug: "2024-01-01", auszug: null, mietverhaeltnisId: null, ...extra,
});
const ERIKA = mieter("m1", "Erika Muster", { einzug: "2025-04-15" });
const MAX = mieter("m2", "Max Beispiel");
const wohnung = (aktuelleMieter: HausDetailMieter[], extra: Partial<HausDetailWohnung> = {}): HausDetailWohnung => ({
  id: "w1", name: "EG links", groesse: 50, miete: 900, haus_id: "h1", status: aktuelleMieter.length > 0 ? "vermietet" : "frei", mieterVerlauf: aktuelleMieter, aktuelleMieter, ...extra,
});
const vertrag = (extra: Partial<HausVertrag> = {}): HausVertrag => ({
  id: "v1", beginn: "2024-01-01", befristetBis: null, kuendigungEingang: null, kuendigungZum: null, ende: null, flaeche: null, dokumentId: null,
  stand: { art: "laeuft", text: "Unbefristet" }, miete: 950, mieten: [{ gueltigAb: "2026-01-01", betrag: 950, grund: null }, { gueltigAb: "2024-01-01", betrag: 900, grund: null }],
  mieter: [{ id: "m2", name: "Max Beispiel", seit: "2024-01-01", bis: null, zugeordnet: true }], ...extra,
});

const schalter = (an: boolean) => {
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(an);
  jest.mocked(usePostHog).mockReturnValue({ onFeatureFlags: (cb: () => void) => (cb(), () => {}) } as unknown as ReturnType<typeof usePostHog>);
};

async function zeigeWohnung(w: HausDetailWohnung, { rechte = ALLE_RECHTE, vertraege = [] as HausVertrag[] } = {}) {
  const detail = {
    haus: { id: "h1", name: "Testhaus", strasse: null, plz: null, ort: null, groesse: null },
    wohnungen: [w, { ...wohnung([]), id: "w2", name: "Dach" }],
    kennzahlen: { sollMiete: 1800 },
    rechte,
  } as unknown as HausDetail;
  const ok = <T,>(daten: T) => Promise.resolve({ status: "ok" as const, daten });
  const leer = Array(12).fill(0);
  await act(async () => {
    render(
      <WohnungDetail
        detail={detail}
        wohnung={w}
        heute={HEUTE}
        vertraege={rechte.mieterAnsehen ? ok(Object.fromEntries(vertraege.map((v) => [v.id, v]))) : null}
        finanzen={
          rechte.finanzenAnsehen
            ? ok({ monate: letzteMonate(HEUTE), einnahmen: [...leer.slice(1), 900], ausgaben: leer, hatBuchungen: true, buchungen: [{ id: "f1", name: "Dezembermiete", datum: "2026-12-01", betrag: 900, einnahme: true, wohnung: "EG links" }] })
            : null
        }
        kautionen={null}
        zaehler={rechte.zaehlerAnsehen ? ok([{ id: "z1", typ: "strom", einheit: "kWh", nummer: "S1", aktiv: true, wohnung: { id: "w1", name: "EG links" }, letzteAblesung: null }]) : null}
      />,
    );
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  schalter(true);
  jest.mocked(mietverhaeltnisAnlegenAction).mockResolvedValue({ success: true, data: { mietverhaeltnisId: "v9" } });
  jest.mocked(mieterZusammenfuehrenAction).mockResolvedValue({ success: true } as never);
});

describe("WohnungDetail", () => {
  it("zeigt Vertrag, Finanzen und Zähler als Karten und führt zu den Einzelheiten", async () => {
    await zeigeWohnung(wohnung([{ ...MAX, mietverhaeltnisId: "v1" }]), { vertraege: [vertrag(), vertrag({ id: "v0", stand: { art: "beendet", text: "Beendet" } })] });
    expect(screen.getByText("950,00 € kalt")).toBeInTheDocument();
    expect(screen.getByText("seit 01.01.2026, vorher 900,00 €")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vertrag öffnen" })).toHaveAttribute("href", "/haeuser/h1/wohnungen/w1/vertrag/v1");
    expect(screen.getByRole("link", { name: "Alle Buchungen dieser Wohnung" })).toHaveAttribute("href", "/haeuser/h1/finanzen?wohnung=w1");
    expect(screen.getByText("Dezembermiete")).toBeInTheDocument();
    expect(screen.getByText("Zähler (1)")).toBeInTheDocument();
    expect(screen.queryByText(/Abrechnung/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mietvertrag anlegen" })).not.toBeInTheDocument();
  });

  it("zeigt ohne Schalter die Mieter und nichts von Verträgen", async () => {
    schalter(false);
    await zeigeWohnung(wohnung([MAX]), { vertraege: [vertrag()] });
    expect(screen.getByText("Max Beispiel")).toBeInTheDocument();
    expect(screen.queryByText(/vertrag/i)).not.toBeInTheDocument();
  });

  it("lässt ohne Leserechte die Karten weg und nennt keine Mieter", async () => {
    await zeigeWohnung(wohnung([]), { rechte: { wohnungenAnsehen: true } as HausDetailRechte });
    expect(screen.getByText("Keine Berechtigung, Mieter zu sehen.")).toBeInTheDocument();
    expect(screen.queryByText(/Finanzen|Zähler|Mietvertrag/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("listet Einzelverträge einer WG je Zeile", async () => {
    await zeigeWohnung(wohnung([MAX, ERIKA].map((m, i) => ({ ...m, mietverhaeltnisId: `v${i + 1}` }))), {
      vertraege: [vertrag({ id: "v2", beginn: "2025-04-15", mieter: [{ id: "m1", name: "Erika Muster", seit: "2025-04-15", bis: null, zugeordnet: true }] }), vertrag()],
    });
    const liste = within(screen.getByRole("list", { name: "Mietverträge der Wohnung" }));
    expect(liste.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/haeuser/h1/wohnungen/w1/vertrag/v1", "/haeuser/h1/wohnungen/w1/vertrag/v2"]);
  });

  it.each([["erstellen", { mieterErstellen: false }], ["bearbeiten", { mieterBearbeiten: false }]])("bietet ohne mieter:%s keinen neuen Vertrag an", async (_recht, fehlt) => {
    await zeigeWohnung(wohnung([MAX]), { rechte: { ...ALLE_RECHTE, ...fehlt } });
    expect(screen.getByText("Für diese Wohnung ist noch kein Mietvertrag erfasst.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mietvertrag anlegen" })).not.toBeInTheDocument();
  });
});

describe("Neuer Mietvertrag", () => {
  const oeffnen = async () => {
    await zeigeWohnung(wohnung([ERIKA, MAX]));
    await userEvent.click(screen.getByRole("button", { name: "Mietvertrag anlegen" }));
    return within(screen.getByRole("dialog"));
  };

  it("legt ihn über die zuerst eingezogene Person an und ordnet die übrigen ab ihrem Einzug zu", async () => {
    const dialog = await oeffnen();
    await userEvent.click(dialog.getByRole("button", { name: "Vertrag anlegen" }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/haeuser/h1/wohnungen/w1/vertrag/v9", { scroll: false }));
    expect(mietverhaeltnisAnlegenAction).toHaveBeenCalledWith({ mieterId: "m2", vertragsbeginn: "2024-01-01", befristetBis: null, miete: 900 });
    expect(jest.mocked(mieterZusammenfuehrenAction).mock.calls).toEqual([[{ mieterId: "m1", zielMietverhaeltnisId: "v9", datum: "2025-04-15", rolle: "mitmieter" }]]);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("nennt, wer nicht zugeordnet wurde, statt Erfolg zu melden", async () => {
    jest.mocked(mieterZusammenfuehrenAction).mockResolvedValue({ success: false, error: { code: "MV004", message: "Geht nicht." } } as never);
    const dialog = await oeffnen();
    await userEvent.click(dialog.getByRole("button", { name: "Vertrag anlegen" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", description: expect.stringContaining("Erika Muster: Geht nicht.") })));
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("speichert ohne Mieter oder mit ungültiger Miete nichts", async () => {
    const dialog = await oeffnen();
    for (const feld of dialog.getAllByRole("checkbox")) await userEvent.click(feld);
    await userEvent.clear(dialog.getByLabelText("Kaltmiete pro Monat (€)"));
    await userEvent.type(dialog.getByLabelText("Kaltmiete pro Monat (€)"), "-5");
    await userEvent.click(dialog.getByRole("button", { name: "Vertrag anlegen" }));
    expect(dialog.getByText("Wähle mindestens eine Person aus.")).toBeInTheDocument();
    expect(dialog.getByLabelText("Kaltmiete pro Monat (€)")).toHaveAttribute("aria-invalid", "true");
    expect(mietverhaeltnisAnlegenAction).not.toHaveBeenCalled();
  });

  it("bleibt bei einem Fehler der Datenbank offen", async () => {
    jest.mocked(mietverhaeltnisAnlegenAction).mockResolvedValue({ success: false, error: { code: "MV012", message: "Gehört schon dazu." } } as never);
    const dialog = await oeffnen();
    await userEvent.click(dialog.getByRole("button", { name: "Vertrag anlegen" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Gehört schon dazu." })));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(mieterZusammenfuehrenAction).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe("MietvertragDetail", () => {
  const zeige = (props: Partial<React.ComponentProps<typeof MietvertragDetail>> = {}) =>
    act(async () => {
      render(<MietvertragDetail haus={{ id: "h1", name: "Testhaus" }} wohnung={wohnung([{ ...MAX, mietverhaeltnisId: "v1" }, ERIKA])} vertrag={vertrag()} fruehere={[]} heute={HEUTE} darfBearbeiten kautionen={null} darfKautionAnlegen {...props} />);
    });

  it("zeigt Miethistorie und Laufzeit und ordnet fehlende Mieter zu", async () => {
    await zeige({ fruehere: [vertrag({ id: "v0", stand: { art: "beendet", text: "Beendet am 31.12.2023" } })] });
    expect(screen.getByText("aktuell").closest("li")).toHaveTextContent("950,00 €");
    expect(screen.getByRole("button", { name: "Miete ändern" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Frühere Verträge der Wohnung" })).getByRole("link")).toHaveAttribute("href", "/haeuser/h1/wohnungen/w1/vertrag/v0");
    await userEvent.click(screen.getByRole("button", { name: /Zuordnen/ }));
    expect(mieterZusammenfuehrenAction).toHaveBeenCalledWith({ mieterId: "m1", zielMietverhaeltnisId: "v1", datum: "2025-04-15", rolle: "mitmieter" });
  });

  it("ist ohne mieter:bearbeiten nur zu lesen", async () => {
    await zeige({ darfBearbeiten: false });
    expect(screen.getByText("Laufzeit")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("führt ohne Schalter zur Wohnung zurück, ohne den Vertrag zu zeigen", async () => {
    schalter(false);
    await zeige();
    expect(mockReplace).toHaveBeenCalledWith("/haeuser/h1/wohnungen/w1");
    expect(screen.queryByText("Laufzeit")).not.toBeInTheDocument();
  });
});
