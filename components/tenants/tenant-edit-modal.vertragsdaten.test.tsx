import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TenantEditModal } from "@/components/tenants/tenant-edit-modal";
import { getMietverhaeltnisUebersichtAction, vertragsdatenSpeichernAction } from "@/app/mietverhaeltnis-actions";
import { toast } from "@/hooks/use-toast";
import { useModalStore } from "@/hooks/use-modal-store";

/**
 * „Änderungen speichern" im Mieterdialog speichert geänderte Vertragsdaten mit, und Schließen fragt vorher nach.
 * Mit dem echten Modal-Store, weil die Rückfrage dort entschieden wird.
 */
jest.unmock("@/hooks/use-modal-store");

jest.mock("@/app/mieter-actions", () => ({ deleteTenantAction: jest.fn() }));
jest.mock("@/app/bewerber-actions", () => ({ bewerberLoeschenAction: jest.fn() }));
jest.mock("@/lib/kautionen-loeschen", () => ({ starteLoeschenMitKautionen: jest.fn() }));
jest.mock("@/hooks/use-kaution-oeffnen", () => ({ useKautionOeffnen: () => jest.fn() }));
jest.mock("@/hooks/use-onboarding-store", () => ({ useOnboardingStore: { getState: () => ({ completeStep: jest.fn() }) } }));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));
jest.mock("posthog-js/react", () => ({
  useFeatureFlagEnabled: (key: string) => key === "mietverhaeltnis-miethistorie",
  useFeatureFlagPayload: () => undefined,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));
jest.mock("@/components/ui/custom-combobox", () => ({ CustomCombobox: () => <div /> }));
jest.mock("@/app/mietverhaeltnis-actions", () => ({
  getMietverhaeltnisUebersichtAction: jest.fn(),
  vertragsdatenSpeichernAction: jest.fn(),
  restflaecheVerteilenSetzenAction: jest.fn(),
  mieteEntfernenAction: jest.fn(),
  mietverhaeltnisAnlegenAction: jest.fn(),
  mieteSetzenAction: jest.fn(),
  mieterUmzugAction: jest.fn(),
  getMitmieterUebersichtAction: jest.fn().mockResolvedValue({ success: true, data: { mitmieter: [], kandidaten: [] } }),
  mieterZusammenfuehrenAction: jest.fn(),
  mieterTrennenAction: jest.fn(),
}));
jest.mock("@/app/mietverhaeltnis-dokument-actions", () => ({
  getVertragsdokumentAction: jest.fn().mockResolvedValue({ success: true, data: null }),
  listeVertragsdokumentKandidatenAction: jest.fn(),
  vertragsdokumentSetzenAction: jest.fn(),
  vertragsdokumentOeffnenAction: jest.fn(),
}));

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const MIETER_ID = "11111111-1111-4111-8111-111111111111";
const mockUebersicht = getMietverhaeltnisUebersichtAction as jest.Mock;
const mockVertragsdaten = vertragsdatenSpeichernAction as jest.Mock;
const mockToast = toast as unknown as jest.Mock;
const serverAction = jest.fn();

const uebersicht = {
  mietverhaeltnis: {
    id: "22222222-2222-4222-8222-222222222222",
    wohnung_id: "66666666-6666-4666-8666-666666666666",
    vertragsbeginn: "2020-01-01",
    vertragsende: null,
    befristet_bis: null,
    kuendigung_eingang_am: null,
    kuendigung_zum: null,
    kuendigung_durch: null,
    flaeche: null,
    vertrag_dokument_id: null,
    notiz: null,
    quelle: "app",
  },
  mieten: [],
  wohnungsmiete: 800,
  mieterEinzug: "2020-01-01",
  istBewerber: false,
};

const store = () => useModalStore.getState();
const feld = (name: string) => {
  const element = document.querySelector<HTMLInputElement>(`[id$="-${name}"]`);
  if (!element) throw new Error(`Feld ${name} nicht gefunden`);
  return element;
};
const setze = (name: string, value: string) => fireEvent.change(feld(name), { target: { value } });
const speichern = () => fireEvent.click(screen.getByRole("button", { name: "Änderungen speichern" }));

async function oeffne() {
  store().openTenantModal(
    { id: MIETER_ID, name: "Max Muster", anrede: "herr", vorname: "Max", nachname: "Muster", wohnung_id: "66666666-6666-4666-8666-666666666666", status: "mieter", nebenkosten: [] } as never,
    []
  );
  render(<TenantEditModal serverAction={serverAction} />);
  await waitFor(() => expect(feld("flaeche")).toBeInTheDocument());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUebersicht.mockResolvedValue({ success: true, data: uebersicht });
  mockVertragsdaten.mockResolvedValue({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } });
  serverAction.mockResolvedValue({ success: true });
});

afterEach(() => {
  act(() => {
    store().closeConfirmationModal();
    store().closeTenantModal({ force: true });
  });
});

describe("TenantEditModal - Vertragsdaten mit speichern", () => {
  it("speichert geänderte Vertragsdaten vor dem Mieter und schließt den Dialog", async () => {
    await oeffne();
    setze("flaeche", "45,5");
    speichern();

    await waitFor(() => expect(store().isTenantModalOpen).toBe(false));
    expect(mockVertragsdaten).toHaveBeenCalledTimes(1);
    expect(mockVertragsdaten).toHaveBeenCalledWith(expect.objectContaining({ mieterId: MIETER_ID, flaeche: 45.5 }));
    expect(serverAction).toHaveBeenCalledTimes(1);
    expect(mockVertragsdaten.mock.invocationCallOrder[0]).toBeLessThan(serverAction.mock.invocationCallOrder[0]);
  });

  it("sendet die Mieterdaten vollständig, obwohl die Felder beim Speichern der Vertragsdaten gesperrt sind", async () => {
    await oeffne();
    fireEvent.change(document.querySelector('input[name="email"]')!, { target: { value: "max@example.com" } });
    setze("flaeche", "45,5");
    speichern();

    await waitFor(() => expect(serverAction).toHaveBeenCalledTimes(1));
    const formData = serverAction.mock.calls[0][0] as FormData;
    expect(formData.get("vorname")).toBe("Max");
    expect(formData.get("nachname")).toBe("Muster");
    expect(formData.get("email")).toBe("max@example.com");
    expect(formData.get("id")).toBe(MIETER_ID);
  });

  it("ruft das Speichern der Vertragsdaten ohne Änderung daran nicht auf", async () => {
    await oeffne();
    speichern();

    await waitFor(() => expect(serverAction).toHaveBeenCalledTimes(1));
    expect(mockVertragsdaten).not.toHaveBeenCalled();
  });

  it("speichert nichts bei ungültiger Vertragsfläche und nennt das Feld", async () => {
    await oeffne();
    setze("flaeche", "0");
    speichern();

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Vertragsdaten nicht gespeichert", description: expect.stringContaining("Vertragsfläche") }))
    );
    expect(mockVertragsdaten).not.toHaveBeenCalled();
    expect(serverAction).not.toHaveBeenCalled();
    expect(store().isTenantModalOpen).toBe(true);
    expect(feld("flaeche")).toHaveAttribute("aria-invalid", "true");
  });

  it("speichert den Mieter nicht, wenn der Server die Vertragsdaten ablehnt, und behält die Eingabe", async () => {
    mockVertragsdaten.mockResolvedValue({ success: false, error: { code: "23514", message: "Das Ende liegt vor dem Beginn." } });
    await oeffne();
    setze("vertragsende", "31.12.2019");
    speichern();

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Vertragsdaten nicht gespeichert", description: "Das Ende liegt vor dem Beginn." })));
    expect(serverAction).not.toHaveBeenCalled();
    expect(store().isTenantModalOpen).toBe(true);
    expect(feld("vertragsende")).toHaveValue("31.12.2019");
  });

  it("sagt bei einem Fehler am Mieter, dass die Vertragsdaten schon gespeichert sind, und lädt sie neu", async () => {
    serverAction.mockResolvedValue({ success: false, error: { message: "Keine Berechtigung" } });
    await oeffne();
    setze("flaeche", "45,5");
    speichern();

    await waitFor(() =>
      expect(mockToast).toHaveBeenLastCalledWith(
        expect.objectContaining({ variant: "destructive", description: "Keine Berechtigung Die Vertragsdaten wurden bereits gespeichert." })
      )
    );
    await waitFor(() => expect(mockUebersicht).toHaveBeenCalledTimes(2));
    expect(store().isTenantModalOpen).toBe(true);
  });

  it("zeigt den Flächenhinweis in der letzten Meldung, weil immer nur ein Toast sichtbar ist", async () => {
    mockVertragsdaten.mockResolvedValue({
      success: true,
      data: { flaechen: { hinweise: [{ art: "summe_zu_gross", summe: 120, wohnungsgroesse: 100 }], restflaecheVerteilen: null } },
    });
    await oeffne();
    setze("flaeche", "120");
    speichern();

    await waitFor(() => expect(store().isTenantModalOpen).toBe(false));
    expect(mockToast).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: "success", description: expect.stringContaining("Hinweis zur Vertragsfläche:") })
    );
  });

  it("speichert bei Klick auf beide Knöpfe die Vertragsdaten nur einmal", async () => {
    let fertig: (wert: unknown) => void = () => {};
    mockVertragsdaten.mockReturnValue(new Promise((resolve) => { fertig = resolve; }));
    await oeffne();
    setze("flaeche", "45,5");
    fireEvent.click(screen.getByRole("button", { name: "Vertragsdaten speichern" }));
    speichern();
    await act(async () => fertig({ success: true, data: { flaechen: { hinweise: [], restflaecheVerteilen: null } } }));

    await waitFor(() => expect(serverAction).toHaveBeenCalledTimes(1));
    expect(mockVertragsdaten).toHaveBeenCalledTimes(1);
  });
});

describe("TenantEditModal - Schließen mit ungespeicherten Vertragsdaten", () => {
  it("fragt nach, wenn nur Vertragsdaten geändert sind", async () => {
    await oeffne();
    setze("flaeche", "45,5");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    await waitFor(() => expect(store().isConfirmationModalOpen).toBe(true));
    expect(store().isTenantModalOpen).toBe(true);
  });

  it("schließt ohne Rückfrage, wenn die Vertragsdaten verworfen wurden", async () => {
    await oeffne();
    setze("flaeche", "45,5");
    fireEvent.click(screen.getByRole("button", { name: "Verwerfen" }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    await waitFor(() => expect(store().isTenantModalOpen).toBe(false));
    expect(store().isConfirmationModalOpen).toBe(false);
  });
});
