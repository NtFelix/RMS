import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { handleSubmit as saveHouse } from "@/app/(dashboard)/haeuser/actions";
import { createAbrechnungCalculationAction, createNebenkosten } from "@/app/betriebskosten-actions";
import { handleSubmit as saveTenant } from "@/app/mieter-actions";
import { wohnungServerAction } from "@/app/wohnungen-actions";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import type { OnboardingStatus } from "@/lib/onboarding/progress";
import { HAUS, MIETER, WOHNUNG, statusMit } from "@/lib/onboarding/test-fixtures";
import { QuickStart } from "./quick-start";

const refresh = jest.fn();
const toast = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
jest.mock("@/app/(dashboard)/haeuser/actions", () => ({ handleSubmit: jest.fn() }));
jest.mock("@/app/betriebskosten-actions", () => ({ createNebenkosten: jest.fn(), createAbrechnungCalculationAction: jest.fn() }));
jest.mock("@/app/mieter-actions", () => ({ handleSubmit: jest.fn() }));
jest.mock("@/app/wohnungen-actions", () => ({ wohnungServerAction: jest.fn() }));

const load = jest.fn();
const JAHR = new Date().getFullYear() - 1;
const HAUS_FERTIG = { haus: HAUS };
const WOHNUNG_FERTIG = { ...HAUS_FERTIG, wohnung: WOHNUNG, wohnungsflaeche: 72 };
const MIETER_FERTIG = { ...WOHNUNG_FERTIG, mieter: MIETER, mieterInWohnung: 1 };

function open(status: OnboardingStatus) {
  useOnboardingStore.setState({ status, isQuickStartOpen: true, load });
  return render(<QuickStart />);
}
/** The next load returns this state, as the server would after saving. */
const nachher = (status: OnboardingStatus | null) =>
  load.mockImplementationOnce(async () => {
    if (status) useOnboardingStore.setState({ status });
    return status;
  });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weiter = (name = "Weiter") => userEvent.click(screen.getByRole("button", { name }));
const frage = (name: string | RegExp) => screen.findByRole("heading", { name });
const vorschau = () => screen.getByRole("region", { name: "Vorschau der Abrechnung" });
const formData = (mock: unknown, index: number) => Object.fromEntries((mock as jest.Mock).mock.calls[0][index] as FormData);

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  global.fetch = jest.fn();
});

it("Absender: speichert Name und Anschrift, Land und Adresszusatz bleiben erhalten", async () => {
  open(statusMit({}, { setupCompleted: false, firstName: "", billingAddress: { address: { line1: "Alt 1", line2: "Hinterhaus", postal_code: "1010", city: "Wien", country: "AT" } } }));
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
  nachher(statusMit());
  type("Vorname", " Maria ");
  await weiter();
  await frage("Wo steht Ihr Haus?");
  const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toBe("/api/user/setup");
  expect(JSON.parse(init.body)).toEqual({
    firstName: "Maria", lastName: "Mustermann", address: { line1: "Alt 1", line2: "Hinterhaus", postalCode: "1010", city: "Wien", country: "AT" },
  });
  expect(refresh).not.toHaveBeenCalled();
});

it("Absender: ohne Stripe-Kunden keine Anschrift, und eine nicht gespeicherte wird gemeldet", async () => {
  const { unmount } = open(statusMit({}, { setupCompleted: false, firstName: "", stripeCustomerId: null }));
  expect(screen.queryByLabelText("PLZ")).not.toBeInTheDocument();
  unmount();
  open(statusMit({}, { setupCompleted: false }));
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ addressSaved: false }) });
  nachher(statusMit());
  await weiter();
  await frage("Wo steht Ihr Haus?");
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Anschrift nicht gespeichert" }));
});

it("Haus: speichert mit Zahl im Punktformat und geht zur Wohnung", async () => {
  open(statusMit());
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(HAUS_FERTIG));
  type("Straße und Hausnummer", "Musterweg 1");
  type("PLZ", "01234");
  type("Ort", "Musterstadt");
  type(/Eigene Gesamtwohnfläche/, "1.144,5");
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  expect((saveHouse as jest.Mock).mock.calls[0][0]).toBeNull();
  expect(formData(saveHouse, 1)).toEqual({ name: "Musterweg 1", strasse: "Musterweg 1", plz: "01234", ort: "Musterstadt", groesse: "1144.5" });
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
});

it("beginnt jede Frage im ersten leeren Feld, auch direkt nach dem Öffnen", async () => {
  open(statusMit({}, { setupCompleted: false, lastName: "" }));
  await waitFor(() => expect(screen.getByLabelText("Nachname")).toHaveFocus());
  await userEvent.keyboard("Mustermann");
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) });
  nachher(statusMit());
  await userEvent.keyboard("{Enter}");
  await frage("Wo steht Ihr Haus?");
  expect(screen.getByLabelText("Straße und Hausnummer")).toHaveFocus();
});

it("zeigt Fehler am Feld, setzt den Fokus darauf und speichert nichts", async () => {
  open(statusMit());
  type("PLZ", "12");
  await weiter();
  expect(screen.getByText("Bitte geben Sie Straße und Hausnummer ein.")).toBeInTheDocument();
  expect(screen.getByLabelText("PLZ")).toHaveAccessibleDescription("Die PLZ hat 5 Ziffern.");
  expect(screen.getByLabelText("Straße und Hausnummer")).toHaveFocus();
  expect(saveHouse).not.toHaveBeenCalled();
});

it("Wohnung: gehört zum Haus; eine Ablehnung des Servers führt zurück zur Frage", async () => {
  open(statusMit(HAUS_FERTIG));
  type("Bezeichnung", "EG links");
  type("Größe", "72,5");
  type("Kaltmiete im Monat", "850");
  (wohnungServerAction as jest.Mock).mockResolvedValue({ success: false, error: { message: "Limit erreicht" } });
  await weiter();
  const hinweis = await screen.findByRole("alert");
  expect(hinweis).toHaveTextContent("Wohnung: nicht gespeichert");
  expect(hinweis).toHaveTextContent("Limit erreicht");
  expect(load).not.toHaveBeenCalled();
  await frage("Wer wohnt dort?");
  await userEvent.click(within(hinweis).getByRole("button", { name: "Angaben ändern" }));
  expect(screen.getByLabelText("Bezeichnung")).toHaveValue("EG links");
  expect(wohnungServerAction).toHaveBeenCalledWith(null, { name: "EG links", groesse: 72.5, miete: 850, haus_id: "haus-1" });
});

it("Mieter: speichert Einzug und Vorauszahlung ab Einzug", async () => {
  open(statusMit(WOHNUNG_FERTIG));
  type("Vorname", "Alex");
  type("Nachname", "Beispiel");
  type("Eingezogen am", "2024-01-01");
  type("Vorauszahlung im Monat", "60");
  (saveTenant as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(MIETER_FERTIG));
  await weiter();
  await frage(`Welche Kosten hatte das Haus ${JAHR}?`);
  const { nebenkosten, ...rest } = formData(saveTenant, 0);
  expect(rest).toEqual({ status: "mieter", vorname: "Alex", nachname: "Beispiel", wohnung_id: "wohnung-1", einzug: "2024-01-01" });
  expect(JSON.parse(nebenkosten as string)).toEqual([{ id: expect.any(String), amount: "60", date: "2024-01-01" }]);
});

it("Kosten: Vorschau rechnet mit, leere Zeilen fallen weg, am Ende stehen die Beträge der gespeicherten Abrechnung", async () => {
  open(statusMit(MIETER_FERTIG));
  type("Betrag für Grundsteuer in Euro", "480");
  await userEvent.click(screen.getByRole("button", { name: "Wasser" }));
  expect(screen.getByLabelText("Betrag für Wasser in Euro")).toHaveFocus();
  type("Betrag für Wasser in Euro", "1.200,50");
  expect(within(vorschau()).getByText(/^240,00/)).toBeInTheDocument();
  expect(within(vorschau()).getByText("Vorschau mit Ihren Eingaben, noch keine fertige Abrechnung")).toBeInTheDocument();

  (createNebenkosten as jest.Mock).mockResolvedValue({ success: true, data: { id: "nk-1" } });
  (createAbrechnungCalculationAction as jest.Mock).mockResolvedValue({
    success: true,
    data: { tenantCalculations: [
      { tenantId: "fremd" },
      { tenantId: "mieter-1", operatingCosts: { costItems: [{ costName: "Grundsteuer", totalCostForItem: 480, tenantShare: 111 }] }, totalCosts: 111, prepayments: { totalPrepayments: 720 }, finalSettlement: -609, daysOccupied: 365, daysInPeriod: 365 },
    ] },
  });
  nachher(statusMit({ ...MIETER_FERTIG, hatAbrechnung: true }));
  await weiter("Speichern und ansehen");
  await frage("Ihre erste Abrechnung ist angelegt");
  expect(createNebenkosten).toHaveBeenCalledWith({
    startdatum: `${JAHR}-01-01`, enddatum: `${JAHR}-12-31`, nebenkostenart: ["Grundsteuer", "Wasser"], betrag: [480, 1200.5],
    berechnungsart: ["pro Flaeche", "pro Flaeche"], zaehlerkosten: null, haeuser_id: "haus-1", vorauszahlungs_art: "soll",
  });
  expect(screen.getByText(/Alex Beispiel bekommt 609,00.€ zurück/)).toBeInTheDocument();
  expect(within(vorschau()).getAllByText(/^111,00/)).not.toHaveLength(0);

  await userEvent.click(screen.getByRole("button", { name: "Kurzen Rundgang starten" }));
  expect(useOnboardingStore.getState()).toMatchObject({ isQuickStartOpen: false, stationIndex: 0 });
});

const hausAusfuellen = () => {
  type("Straße und Hausnummer", "Musterweg 1");
  type("PLZ", "01234");
  type("Ort", "Musterstadt");
};
const wohnungAusfuellen = () => {
  type("Bezeichnung", "EG links");
  type("Größe", "72");
  type("Kaltmiete im Monat", "850");
};
const mieterAusfuellen = (einzug = "2024-01-01") => {
  type("Nachname", "Beispiel");
  type("Eingezogen am", einzug);
};
/** Answer of a server action that the test gives later. */
function spaeter(mock: unknown) {
  let antworten: (wert: unknown) => void = () => undefined;
  (mock as jest.Mock).mockImplementationOnce(() => new Promise((resolve) => { antworten = resolve; }));
  return (wert: unknown) => act(async () => antworten(wert));
}

it("geht sofort weiter, speichert im Hintergrund und wartet dort auf die Id des Hauses", async () => {
  open(statusMit());
  hausAusfuellen();
  const hausFertig = spaeter(saveHouse);
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  expect(screen.getByText("wird gespeichert")).toBeInTheDocument();
  expect(screen.getByLabelText("Bezeichnung")).toBeEnabled();
  wohnungAusfuellen();
  (wohnungServerAction as jest.Mock).mockResolvedValue({ success: true });
  await weiter();
  await frage("Wer wohnt dort?");
  expect(wohnungServerAction).not.toHaveBeenCalled();

  nachher(statusMit(HAUS_FERTIG));
  nachher(statusMit(WOHNUNG_FERTIG));
  type("Nachname", "Beispiel");
  await hausFertig({ success: true });
  await waitFor(() => expect(wohnungServerAction).toHaveBeenCalledWith(null, expect.objectContaining({ haus_id: "haus-1" })));
  await waitFor(() => expect(screen.queryByText("wird gespeichert")).not.toBeInTheDocument());
  expect(screen.getByLabelText("Nachname")).toHaveValue("Beispiel");
});

it("speichert nach einer Ablehnung erst weiter, wenn die Angabe geändert ist", async () => {
  open(statusMit(HAUS_FERTIG));
  wohnungAusfuellen();
  (wohnungServerAction as jest.Mock).mockResolvedValueOnce({ success: false, error: { message: "Name vergeben" } });
  await weiter();
  await screen.findByRole("alert");
  mieterAusfuellen();
  (saveTenant as jest.Mock).mockResolvedValue({ success: true });
  await weiter();
  await frage(/Welche Kosten/);
  expect(screen.queryByText("wird gespeichert")).not.toBeInTheDocument();
  type("Betrag für Grundsteuer in Euro", "480");
  await weiter("Speichern und ansehen");
  await frage("Welche Wohnung vermieten Sie?");
  expect(saveTenant).not.toHaveBeenCalled();
  expect(createNebenkosten).not.toHaveBeenCalled();
  expect(wohnungServerAction).toHaveBeenCalledTimes(1);

  type("Bezeichnung", "EG rechts");
  (wohnungServerAction as jest.Mock).mockResolvedValueOnce({ success: true });
  nachher(statusMit(WOHNUNG_FERTIG));
  nachher(statusMit(MIETER_FERTIG));
  await weiter();
  await frage(/Welche Kosten/);
  await waitFor(() => expect(saveTenant).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Betrag für Grundsteuer in Euro")).toHaveValue("480");
});

it("wartet nur am Ende und legt keine Abrechnung an, wenn ein früherer Schritt scheitert", async () => {
  open(statusMit(WOHNUNG_FERTIG));
  mieterAusfuellen();
  const mieterFertig = spaeter(saveTenant);
  await weiter();
  await frage(/Welche Kosten/);
  type("Betrag für Grundsteuer in Euro", "480");
  await weiter("Speichern und ansehen");
  expect(await screen.findByRole("button", { name: "Wird gespeichert…" })).toBeDisabled();
  await mieterFertig({ success: false, error: { message: "Abgelehnt" } });
  await frage("Wer wohnt dort?");
  expect(createNebenkosten).not.toHaveBeenCalled();
  (saveTenant as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(MIETER_FERTIG));
  type("Nachname", "Muster");
  await weiter();
  await frage(/Welche Kosten/);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(createNebenkosten).not.toHaveBeenCalled();
});

it("legt nichts doppelt an, wenn nach dem Speichern nur das Laden scheitert", async () => {
  open(statusMit());
  hausAusfuellen();
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  nachher(null);
  await weiter();
  const erneut = await screen.findByRole("button", { name: "Erneut versuchen" });
  nachher(statusMit(HAUS_FERTIG));
  await userEvent.click(erneut);
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(saveHouse).toHaveBeenCalledTimes(1);
});

it("erkennt nach einem Verbindungsabbruch, dass doch gespeichert wurde", async () => {
  open(statusMit());
  hausAusfuellen();
  (saveHouse as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  nachher(null);
  await weiter();
  const erneut = await screen.findByRole("button", { name: "Erneut versuchen" });
  nachher(statusMit(HAUS_FERTIG));
  await userEvent.click(erneut);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(saveHouse).toHaveBeenCalledTimes(1);
});

it("speichert nach einem Verbindungsabbruch erneut, wenn nichts angekommen ist", async () => {
  open(statusMit());
  hausAusfuellen();
  (saveHouse as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  nachher(null);
  await weiter();
  const erneut = await screen.findByRole("button", { name: "Erneut versuchen" });
  nachher(statusMit());
  nachher(statusMit(HAUS_FERTIG));
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  await userEvent.click(erneut);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(saveHouse).toHaveBeenCalledTimes(2);
});

it("legt die Abrechnung nach einem Verbindungsabbruch kein zweites Mal an", async () => {
  open(statusMit(MIETER_FERTIG));
  type("Betrag für Grundsteuer in Euro", "480");
  (createNebenkosten as jest.Mock).mockRejectedValue(new Error("offline"));
  nachher(null);
  await weiter("Speichern und ansehen");
  await screen.findByRole("alert");
  nachher(statusMit({ ...MIETER_FERTIG, hatAbrechnung: true }));
  await weiter("Speichern und ansehen");
  await frage("Ihre erste Abrechnung ist angelegt");
  expect(createNebenkosten).toHaveBeenCalledTimes(1);
});

it("übernimmt eine Änderung während des Speicherns als Änderung desselben Hauses", async () => {
  open(statusMit());
  hausAusfuellen();
  const hausFertig = spaeter(saveHouse);
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  await userEvent.click(screen.getByRole("button", { name: "Zurück" }));
  type("Ort", "Neustadt");
  await weiter();
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(HAUS_FERTIG));
  nachher(statusMit({ haus: { ...HAUS!, ort: "Neustadt" } }));
  await hausFertig({ success: true });
  await waitFor(() => expect(saveHouse).toHaveBeenCalledTimes(2));
  expect((saveHouse as jest.Mock).mock.calls[1][0]).toBe("haus-1");
  expect(formData(saveHouse, 1)).toMatchObject({ ort: "Musterstadt" });
  expect(Object.fromEntries((saveHouse as jest.Mock).mock.calls[1][1] as FormData)).toMatchObject({ ort: "Neustadt" });
});

it("speichert beim Zurück- und Weitergehen ohne Änderung nichts", async () => {
  open(statusMit());
  hausAusfuellen();
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(HAUS_FERTIG));
  await weiter();
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  await userEvent.click(screen.getByRole("button", { name: "Zurück" }));
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  expect(saveHouse).toHaveBeenCalledTimes(1);
});

it("schlägt das Einzugsjahr vor, auch solange der Mieter noch gespeichert wird", async () => {
  open(statusMit(WOHNUNG_FERTIG));
  mieterAusfuellen(`${JAHR + 1}-01-01`);
  spaeter(saveTenant);
  await weiter();
  await frage(`Welche Kosten hatte das Haus ${JAHR + 1}?`);
});

it("warnt beim Schließen des Tabs nur, solange etwas nicht gespeichert ist", async () => {
  const schliessen = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  open(statusMit());
  hausAusfuellen();
  const hausFertig = spaeter(saveHouse);
  await weiter();
  expect(schliessen()).toBe(true);
  nachher(statusMit(HAUS_FERTIG));
  await hausFertig({ success: true });
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(schliessen()).toBe(false);
});

it("meldet einen Fehler nach dem Schließen und öffnet wieder bei der betroffenen Frage", async () => {
  open(statusMit(HAUS_FERTIG));
  wohnungAusfuellen();
  const wohnungFertig = spaeter(wohnungServerAction);
  await weiter();
  await frage("Wer wohnt dort?");
  await userEvent.click(screen.getByRole("button", { name: "Später weitermachen" }));
  await wohnungFertig({ success: false, error: { message: "Limit erreicht" } });
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Wohnung: nicht gespeichert", description: "Limit erreicht" }));
  act(() => useOnboardingStore.setState({ isQuickStartOpen: true }));
  await frage("Welche Wohnung vermieten Sie?");
  expect(screen.getByLabelText("Bezeichnung")).toHaveValue("EG links");
});

it("„Zurück“ ändert den Datensatz, statt einen zweiten anzulegen", async () => {
  open(statusMit());
  type("Straße und Hausnummer", "Musterweg 1");
  type("PLZ", "01234");
  type("Ort", "Musterstadt");
  expect(screen.queryByRole("button", { name: "Zurück" })).not.toBeInTheDocument();
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(HAUS_FERTIG));
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  await userEvent.click(screen.getByRole("button", { name: "Zurück" }));
  expect(screen.getByLabelText("Straße und Hausnummer")).toHaveValue("Musterweg 1");
  type("Ort", "Neustadt");
  nachher(statusMit({ haus: { ...HAUS!, ort: "Neustadt" } }));
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  expect((saveHouse as jest.Mock).mock.calls[1][0]).toBe("haus-1");
});

it("„Später weitermachen“ schließt, die Eingaben sind danach noch da; Escape schließt nicht", async () => {
  open(statusMit());
  type("Ort", "Musterstadt");
  await userEvent.keyboard("{Escape}");
  expect(screen.getByLabelText("Ort")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Später weitermachen" }));
  await waitFor(() => expect(screen.queryByLabelText("Ort")).not.toBeInTheDocument());
  act(() => useOnboardingStore.getState().openQuickStart());
  expect(await screen.findByLabelText("Ort")).toHaveValue("Musterstadt");
});

it("fragt Mitglieder ohne Rechte zum Anlegen nur nach dem Absender", async () => {
  open(statusMit({ canCreate: false }, { setupCompleted: false }));
  expect(screen.queryByRole("list", { name: "Fortschritt" })).not.toBeInTheDocument();
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({}) });
  nachher(statusMit({ canCreate: false }));
  await weiter();
  await waitFor(() => expect(useOnboardingStore.getState().isQuickStartOpen).toBe(false));
});

it("rechnet bei mehreren Mietern in der Wohnung keine Anteile vor", () => {
  open(statusMit({ ...MIETER_FERTIG, mieterInWohnung: 2 }));
  type("Betrag für Grundsteuer in Euro", "480");
  expect(within(vorschau()).queryByText(/^240,00/)).not.toBeInTheDocument();
  expect(within(vorschau()).getByText(/mehrere Mieter/)).toBeInTheDocument();
});

const pauseUndOeffnen = async (status?: OnboardingStatus) => {
  await userEvent.click(screen.getByRole("button", { name: "Später weitermachen" }));
  act(() => useOnboardingStore.setState({ isQuickStartOpen: true, ...(status && { status }) }));
};

it("bietet nach einer Pause kein „Zurück“ an: im Formular ergänzte Daten gingen sonst verloren", async () => {
  open(statusMit(WOHNUNG_FERTIG));
  type("Nachname", "Beispiel");
  type("Eingezogen am", "2024-01-01");
  (saveTenant as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(MIETER_FERTIG));
  await weiter();
  await frage(/Welche Kosten/);
  expect(screen.getByRole("button", { name: "Zurück" })).toBeInTheDocument();
  await pauseUndOeffnen();
  await frage(/Welche Kosten/);
  expect(screen.queryByRole("button", { name: "Zurück" })).not.toBeInTheDocument();
});

it("holt nach einem Fehler zuerst das Haus nach, dann die Wohnung", async () => {
  open(statusMit());
  hausAusfuellen();
  (saveHouse as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  nachher(statusMit());
  await weiter();
  await screen.findByRole("alert");
  expect(screen.getByText("nicht gespeichert")).toBeInTheDocument();
  wohnungAusfuellen();
  (saveHouse as jest.Mock).mockResolvedValue({ success: true });
  (wohnungServerAction as jest.Mock).mockResolvedValue({ success: true });
  nachher(statusMit(HAUS_FERTIG));
  nachher(statusMit(WOHNUNG_FERTIG));
  await weiter();
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  expect(wohnungServerAction).toHaveBeenCalledTimes(1);
  expect(wohnungServerAction).toHaveBeenCalledWith(null, expect.objectContaining({ haus_id: "haus-1" }));
});

it("behält, was während des Speicherns getippt, aber noch nicht bestätigt wurde", async () => {
  open(statusMit());
  hausAusfuellen();
  const hausFertig = spaeter(saveHouse);
  await weiter();
  await frage("Welche Wohnung vermieten Sie?");
  await userEvent.click(screen.getByRole("button", { name: "Zurück" }));
  type("Ort", "Neustadt");
  nachher(statusMit(HAUS_FERTIG));
  await hausFertig({ success: true });
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(screen.getByLabelText("Ort")).toHaveValue("Neustadt");
});
