import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFeatureFlagEnabled, usePostHog } from "posthog-js/react";
import { bucheKautionBewegungAction, getKautionDetailsAction } from "@/app/kautionen-actions";
import { useKautionFlag } from "@/hooks/use-kaution-flag";
import { toast } from "@/hooks/use-toast";
import type { HausKaution } from "@/lib/haus-kautionen";
import { standardKautionFlagKonfig, type KautionFunktion } from "@/lib/kautionen-flag";
import type { HausDetailWohnung } from "@/lib/server/haus-detail";
import type { KautionBewegung, KautionDetails, KautionRechte } from "@/types/Kaution";
import { HausKautionenBereich } from "./haus-kautionen";
import { KautionKarte } from "./kaution-karte";
import { KautionSeite } from "./kaution-seite";

const mockRouter = { push: jest.fn(), replace: jest.fn(), refresh: jest.fn() };
jest.mock("next/navigation", () => ({ ...jest.requireActual("next/navigation"), useRouter: () => mockRouter, usePathname: () => "/haeuser/h1/kautionen" }));
jest.mock("posthog-js/react", () => ({ useFeatureFlagEnabled: jest.fn(), usePostHog: jest.fn() }));
jest.mock("@/hooks/use-kaution-flag", () => ({ useKautionFlag: jest.fn(), useKautionenSichtbar: jest.fn(() => true) }));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn(), useToast: () => ({ toast: jest.fn() }) }));
jest.mock("@/app/kautionen-actions");

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const HEUTE = "2027-01-01";
const HAUS = { id: "h1", name: "Testhaus" };
const ALLE: KautionRechte = { ansehen: true, erstellen: true, bearbeiten: true, loeschen: true };
const NUR_LESEN: KautionRechte = { ansehen: true, erstellen: false, bearbeiten: false, loeschen: false };

const eintrag = (extra: Partial<HausKaution> = {}): HausKaution => ({
  kautionId: "k1", mieterId: "m1", mieterName: "Erika Muster", wohnung: { id: "w1", name: "EG links" }, mietverhaeltnisId: "v1", istAktuell: true,
  kautionsart: "barkaution", sollBetrag: 1000, eingezahlt: 1000, kontostand: 900, mietende: "2026-11-30", zustand: "in_rueckzahlung", frist: "keine", einbehaltSeit: null, ...extra,
});
const bewegung = (extra: Partial<KautionBewegung>): KautionBewegung =>
  ({ id: "b1", bewegungsart: "einzahlung", betrag: 1000, vorzeichen: 1, wertstellung: "2024-01-05", saldo_nach_buchung: 1000, kategorie: null, grund: null, empfaenger: null, interne_notiz: null, storniert_am: null, storno_grund: null, dokument_id: null, rate_id: null, ...extra }) as KautionBewegung;
const details = (extra: Partial<KautionDetails> = {}): KautionDetails =>
  ({
    kaution: { id: "k1", mieter_id: "m1", kautionsart: "barkaution", soll_betrag: 1000, miete_bei_vertragsschluss: 400, iban: null, bank: null, kontoinhaber: null, getrennt_angelegt: true, interne_notiz: null, quelle: "manuell", zinsmethode: null, buerge_versicherer: null, urkundennummer: null },
    konto: { kontostand: 900, summe_einzahlungen: 1000, summe_zinsgutschriften: 0, summe_abzuege: 100, summe_auszahlungen: 0, anzahl_aktiv: 2, anzahl_storniert: 0 },
    zustand: "in_rueckzahlung", mietende: "2026-11-30", stichtag: HEUTE,
    warnungen: { dreifache_miete: 1200, soll_ueber_dreifache_miete: false, einzahlungen_ueber_dreifache_miete: false },
    kontoauszug: [bewegung({}), bewegung({ id: "b2", bewegungsart: "abzug", betrag: 100, vorzeichen: -1, wertstellung: "2026-12-10", saldo_nach_buchung: 900, kategorie: "schaden", grund: "Kratzer im Parkett" })],
    ...extra,
  }) as unknown as KautionDetails;

const ALLE_FUNKTIONEN = { raten: true, dokumente: true, fristen: true, zinsen: true, abrechnung: true };
function schalter(an: boolean, funktionen: Partial<Record<KautionFunktion, boolean>> = ALLE_FUNKTIONEN) {
  jest.mocked(useFeatureFlagEnabled).mockReturnValue(an);
  jest.mocked(usePostHog).mockReturnValue({ onFeatureFlags: (cb: () => void) => (cb(), () => {}) } as unknown as ReturnType<typeof usePostHog>);
  jest.mocked(useKautionFlag).mockReturnValue({
    ...standardKautionFlagKonfig(an),
    bewegungsarten: ["einzahlung", "zinsgutschrift", "auszahlung", "abzug"],
    funktionen: { raten: false, dokumente: false, fristen: false, zinsen: false, abrechnung: false, ...funktionen },
  });
}
const karten = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

beforeEach(() => {
  jest.clearAllMocks();
  schalter(true);
});

describe("HausKautionenBereich", () => {
  const ohne = [{ mieterId: "m9", namen: ["Max Beispiel"], wohnung: { id: "w2", name: "Dach" } }];
  const zeige = (daten: HausKaution[], darfErstellen = true) =>
    render(<HausKautionenBereich haus={HAUS} ergebnis={{ status: "ok", daten }} ohne={ohne} darfErstellen={darfErstellen} />);

  it("führt zum Abrechnen auf die Seite der Kaution und bucht Zahlungen direkt", async () => {
    jest.mocked(bucheKautionBewegungAction).mockResolvedValue({ success: true, data: {} } as never);
    zeige([eintrag(), eintrag({ kautionId: "k2", mieterId: "m2", mieterName: "Jo Test", mietende: null, zustand: "teilweise", eingezahlt: 400, kontostand: 400 })]);
    expect(screen.getByRole("link", { name: /Abrechnen.*Erika Muster/ })).toHaveAttribute("href", "/haeuser/h1/kautionen/k1");
    await userEvent.click(screen.getByRole("button", { name: /Zahlung buchen.*Jo Test/ }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.type(dialog.getByLabelText(/Betrag/), "600");
    await userEvent.click(dialog.getByRole("button", { name: "Buchen" }));
    await waitFor(() => expect(bucheKautionBewegungAction).toHaveBeenCalledWith(expect.objectContaining({ kautionId: "k2", tenantId: "m2", art: "einzahlung", betrag: "600" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockRouter.refresh).toHaveBeenCalled();
  });

  it("nennt den Richtwert nur mit der Funktion Fristen", () => {
    const { unmount } = zeige([eintrag({ frist: "richtwert_ueberschritten" })]);
    expect(screen.getByText(/ausgezogen am 30.11.2026, Richtwert/)).toBeInTheDocument();
    unmount();
    schalter(true, {});
    zeige([eintrag({ frist: "richtwert_ueberschritten" })]);
    expect(screen.queryByText(/Richtwert/)).not.toBeInTheDocument();
  });

  it("bietet ohne Schreibrecht keine Aktion an", () => {
    zeige([eintrag({ zustand: "offen", mietende: null })], false);
    expect(screen.getByText("Max Beispiel")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("öffnet für Mieter ohne Kaution das Anlegen und meldet, wenn es inzwischen eine gibt", async () => {
    jest.mocked(getKautionDetailsAction).mockResolvedValue({ success: true, data: { details: details(), rechte: ALLE, vorschlag: null, fruehere: [] } } as never);
    zeige([]);
    await userEvent.click(screen.getByRole("button", { name: /Anlegen.*Max Beispiel/ }));
    expect(getKautionDetailsAction).toHaveBeenCalledWith("m9");
    expect(await screen.findByRole("alert")).toHaveTextContent("inzwischen eine Kaution angelegt");
  });

  it("führt ohne Schalter zum Haus zurück, ohne etwas zu zeigen", () => {
    schalter(false);
    const { container } = zeige([eintrag()]);
    expect(container).toBeEmptyDOMElement();
    expect(mockRouter.replace).toHaveBeenCalledWith("/haeuser/h1");
  });
});

describe("KautionSeite", () => {
  const zeige = (d = details(), rechte = ALLE, e = eintrag()) => render(<KautionSeite haus={HAUS} eintrag={e} details={d} rechte={rechte} heute={HEUTE} />);

  it("rechnet nach dem Auszug ab und zeigt den Grund eines Abzugs erst auf Klick", async () => {
    zeige();
    expect(karten()).toEqual(["Kaution von Erika Muster", "Kontostand", "Abrechnung nach Auszug", "Vereinbarung", "Kontoauszug (2)", "Raten", "Zinsen", "Belege"]);
    expect(screen.getByText("Noch auszuzahlen").parentElement).toHaveTextContent("900,00 €");
    expect(screen.queryByText("Kratzer im Parkett")).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("list", { name: /Buchungen/ })).getAllByRole("button")[0]);
    expect(screen.getByText("Kratzer im Parkett")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Auszahlung buchen" }));
    expect(within(screen.getByRole("dialog")).getByLabelText(/Betrag/)).toHaveValue("900,00");
  });

  it("bietet vor dem Auszug keine Auszahlung an", () => {
    zeige(details({ mietende: null, zustand: "verwahrt" }));
    expect(screen.getByText("Das Mietverhältnis läuft noch.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Auszahlung buchen" })).not.toBeInTheDocument();
  });

  it("zeigt Zusatzkarten nur mit ihrer Funktion", () => {
    schalter(true, {});
    zeige(details({ mietende: null }));
    expect(karten()).toEqual(["Kaution von Erika Muster", "Kontostand", "Vereinbarung", "Kontoauszug (2)"]);
  });

  it("führt bei einer Bürgschaft kein Konto", () => {
    const d = details();
    zeige(details({ kaution: { ...d.kaution, kautionsart: "buergschaft", buerge_versicherer: "Testbank" }, zustand: "dokumentiert", kontoauszug: [] }));
    expect(karten()).toHaveLength(3);
    expect(screen.getByText("Testbank")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Buchung|Einzahlung/ })).not.toBeInTheDocument();
  });

  it("ist ohne Schreibrechte nur zu lesen", async () => {
    zeige(details(), NUR_LESEN);
    await userEvent.click(within(screen.getByRole("list", { name: /Buchungen/ })).getAllByRole("button")[0]);
    expect(screen.queryByRole("button", { name: /Stornieren|Bearbeiten|Einbehalt|Abzug erfassen|Auszahlung buchen|hinzufügen|entfernen|anlegen|hinterlegen/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Als PDF" })).toBeInTheDocument();
  });

  it("lädt neu und schließt, wenn die Kaution beim Buchen nicht mehr da ist", async () => {
    jest.mocked(bucheKautionBewegungAction).mockResolvedValue({ success: false, error: { code: "KA002", message: "Weg." } } as never);
    zeige();
    await userEvent.click(screen.getByRole("button", { name: "Auszahlung buchen" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.type(dialog.getByLabelText(/Grund/), "Rückzahlung");
    await userEvent.click(dialog.getByRole("button", { name: "Buchen" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Weg.", variant: "destructive" })));
    expect(mockRouter.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("KautionKarte", () => {
  const wohnung = { id: "w1", name: "EG links", aktuelleMieter: [{ id: "m1", name: "Erika Muster", einzug: "2024-01-01", mietverhaeltnisId: "v1" }] } as unknown as HausDetailWohnung;
  const zeige = (daten: HausKaution[], vertragId?: string) =>
    act(async () => {
      render(<KautionKarte hausId="h1" wohnung={wohnung} vertragId={vertragId} kautionen={Promise.resolve({ status: "ok", daten })} darfAnlegen />);
    });
  const FREMD = eintrag({ kautionId: "k9", mieterId: "m9", mieterName: "Nachbar", wohnung: { id: "w2", name: "Dach" }, mietverhaeltnisId: "v9" });
  const ALT = eintrag({ kautionId: "k0", mieterName: "Früher", mietverhaeltnisId: "v0", zustand: "abgeschlossen", istAktuell: false });

  it("zeigt an der Wohnung nur deren nicht abgeschlossene Kautionen", async () => {
    await zeige([eintrag(), FREMD, ALT]);
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/haeuser/h1/kautionen/k1"]);
  });

  it("zeigt am Vertrag auch eine abgeschlossene", async () => {
    await zeige([eintrag(), FREMD, ALT], "v0");
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/haeuser/h1/kautionen/k0"]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("bietet das Anlegen an, solange keine erfasst ist", async () => {
    await zeige([FREMD]);
    expect(screen.getByRole("button", { name: /Anlegen/ })).toBeInTheDocument();
  });
});
