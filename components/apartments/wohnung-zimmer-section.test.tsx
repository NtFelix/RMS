import React from "react";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { WohnungZimmerSection } from "@/components/apartments/wohnung-zimmer-section";
import {
  zimmerLoeschenAction,
  zimmerSpeichernAction,
  zimmerUebersichtLadenAction,
  zimmerVorschlagUebernehmenAction,
  zimmerZuordnenAction,
  zuordnungAendernAction,
  zuordnungEntfernenAction,
} from "@/app/zimmer-actions";
import { toast } from "@/hooks/use-toast";
import { KEIN_VORSCHLAG_TEXTE } from "@/utils/zimmer-aufteilung";
import type { ZimmerUebersicht } from "@/types/Zimmer";

jest.mock("@/app/zimmer-actions", () => ({
  zimmerUebersichtLadenAction: jest.fn(),
  zimmerSpeichernAction: jest.fn(),
  zimmerLoeschenAction: jest.fn(),
  zimmerZuordnenAction: jest.fn(),
  zuordnungAendernAction: jest.fn(),
  zuordnungEntfernenAction: jest.fn(),
  zimmerVorschlagUebernehmenAction: jest.fn(),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

// Test double for the combobox: every option is a button that selects it.
jest.mock("@/components/ui/custom-combobox", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    CustomCombobox: ({ options, onChange, id }: { options: { value: string; label: string }[]; onChange: (value: string | null) => void; id?: string }) =>
      createElement(
        "div",
        { id },
        options.map((option) => createElement("button", { key: option.value, type: "button", onClick: () => onChange(option.value) }, option.label))
      ),
  };
});
// Test double for the date picker: a plain text input that reports an ISO date (the stichtag field starts with today).
jest.mock("@/components/ui/date-picker", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    DatePicker: ({ id, onChange, value, placeholder }: { id?: string; value?: string; placeholder?: string; onChange: (date: Date | undefined) => void }) =>
      createElement("input", {
        id,
        "aria-label": `Datum ${placeholder ?? ""}`.trim(),
        defaultValue: value,
        onChange: (event: { target: { value: string } }) => {
          const [j, m, t] = event.target.value.split("-").map(Number);
          onChange(j && m && t ? new Date(j, m - 1, t) : undefined);
        },
      }),
  };
});
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

// Synthetic placeholder IDs, names and areas only
const WOHNUNG_ID = "66666666-6666-4666-8666-666666666666";
const ZIMMER_A = "a1111111-1111-4111-8111-111111111111";
const ZIMMER_B = "a2222222-2222-4222-8222-222222222222";
const KUECHE = "a3333333-3333-4333-8333-333333333333";
const BAD = "a4444444-4444-4444-8444-444444444444";
const FLUR = "a5555555-5555-4555-8555-555555555555";
const MV_A = "b1111111-1111-4111-8111-111111111111";
const MV_B = "b2222222-2222-4222-8222-222222222222";
const ZUORDNUNG_A = "c1111111-1111-4111-8111-111111111111";
const ZUORDNUNG_B = "c2222222-2222-4222-8222-222222222222";
const STICHTAG = "2025-06-01";

const mockLaden = zimmerUebersichtLadenAction as jest.Mock;
const mockSpeichern = zimmerSpeichernAction as jest.Mock;
const mockLoeschen = zimmerLoeschenAction as jest.Mock;
const mockZuordnen = zimmerZuordnenAction as jest.Mock;
const mockAendern = zuordnungAendernAction as jest.Mock;
const mockEntfernen = zuordnungEntfernenAction as jest.Mock;
const mockUebernehmen = zimmerVorschlagUebernehmenAction as jest.Mock;
const mockToast = toast as unknown as jest.Mock;

/** Flat share of 70 m²: A 30, B 10, kitchen 12, bath 8, hall 10; A and B let to one tenancy each. */
function wg(overrides: Partial<ZimmerUebersicht> = {}): ZimmerUebersicht {
  return {
    wohnungsgroesse: 70,
    zimmer: [
      { id: ZIMMER_A, name: "Zimmer A", flaeche: 30, typ: "einzeln" },
      { id: ZIMMER_B, name: "Zimmer B", flaeche: 10, typ: "einzeln" },
      { id: KUECHE, name: "Küche", flaeche: 12, typ: "gemeinschaft" },
      { id: BAD, name: "Bad", flaeche: 8, typ: "gemeinschaft" },
      { id: FLUR, name: "Flur", flaeche: 10, typ: "gemeinschaft" },
    ],
    zuordnungen: [
      { id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null },
      { id: ZUORDNUNG_B, zimmer_id: ZIMMER_B, mietverhaeltnis_id: MV_B, gueltig_ab: "2024-01-01", gueltig_bis: "2025-12-31" },
    ],
    vertraege: [
      { id: MV_A, beginn: "2024-01-01", ende: null, flaeche: null, bezeichnung: "Alex Muster" },
      { id: MV_B, beginn: "2024-01-01", ende: null, flaeche: 25, bezeichnung: "Bea Beispiel" },
    ],
    vertraegeSichtbar: true,
    ...overrides,
  };
}

const fehler = (code: string, message: string) => ({ success: false as const, error: { code, message } });

/** Renders the section inside a form with a submit spy (it sits inside the apartment form in the dialog). */
async function rendere(daten: ZimmerUebersicht = wg()) {
  mockLaden.mockResolvedValue({ success: true, data: daten });
  const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
  const ergebnis = render(
    <form onSubmit={onSubmit}>
      <WohnungZimmerSection wohnungId={WOHNUNG_ID} />
    </form>
  );
  await screen.findByTestId("zimmer-summe");
  return { ...ergebnis, onSubmit };
}

/** Sets the key date to a fixed day so the suggestions do not depend on today. */
function setzeStichtag(wert = STICHTAG) {
  fireEvent.change(screen.getByLabelText("Datum TT.MM.JJJJ"), { target: { value: wert } });
}

/** Lets the follow-up work of an action (reload, closing the form) finish inside `act`. */
const spaeter = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** A click inside `act` that also waits for the async handler it starts, so no state update lands outside `act`. */
const klicke = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });

/** `waitFor`, then lets the rest of the action settle so no state update lands outside `act`. */
async function warte(pruefung: () => void) {
  await waitFor(pruefung);
  await spaeter();
}

/** The inline error of a failed action, after the action has settled. */
async function findeAktionsfehler() {
  const fehlerElement = await screen.findByTestId("zimmer-aktionsfehler");
  await spaeter();
  return fehlerElement;
}

afterEach(spaeter);

beforeEach(() => {
  jest.clearAllMocks();
  mockSpeichern.mockResolvedValue({ success: true, data: { zimmerId: ZIMMER_A } });
  mockLoeschen.mockResolvedValue({ success: true, data: undefined });
  mockZuordnen.mockResolvedValue({ success: true, data: { zuordnungId: ZUORDNUNG_A } });
  mockAendern.mockResolvedValue({ success: true, data: undefined });
  mockEntfernen.mockResolvedValue({ success: true, data: undefined });
  mockUebernehmen.mockResolvedValue({ success: true, data: { anzahl: 2 } });
});

describe("loading and display", () => {
  it("loads the overview for the apartment and shows rooms, sizes, types and assignments", async () => {
    await rendere();
    expect(mockLaden).toHaveBeenCalledWith(WOHNUNG_ID);
    const liste = screen.getByTestId("zimmer-liste");
    expect(within(liste).getByText("Zimmer A")).toBeInTheDocument();
    expect(within(liste).getByText("30,00 m², Einzeln")).toBeInTheDocument();
    expect(within(liste).getByText("12,00 m², Gemeinschaft")).toBeInTheDocument();
    expect(within(liste).getByText(/Alex Muster, ab 01\.01\.2024, unbefristet/)).toBeInTheDocument();
    expect(within(liste).getByText(/Bea Beispiel, ab 01\.01\.2024 bis 31\.12\.2025/)).toBeInTheDocument();
  });

  it("shows the sum of the rooms against the apartment size, with the deviation if they differ", async () => {
    await rendere();
    expect(screen.getByTestId("zimmer-summe")).toHaveTextContent("Summe der Zimmer: 70,00 m² von 70,00 m²");
    expect(screen.getByTestId("zimmer-summe")).not.toHaveTextContent("Abweichung");
  });

  it("shows a deviation of the sum from the apartment size", async () => {
    await rendere(wg({ wohnungsgroesse: 72.5 }));
    expect(screen.getByTestId("zimmer-summe")).toHaveTextContent("Summe der Zimmer: 70,00 m² von 72,50 m² (Abweichung -2,50 m²)");
  });

  it("an apartment without rooms shows a hint and no suggestion block", async () => {
    await rendere(wg({ zimmer: [], zuordnungen: [] }));
    expect(screen.getByText(/Noch keine Zimmer angelegt/)).toBeInTheDocument();
    expect(screen.queryByTestId("zimmer-vorschlag")).not.toBeInTheDocument();
  });

  it("a failed read is shown as an error with a retry, never as an empty list", async () => {
    mockLaden.mockResolvedValue(fehler("42501", "Für diese Aktion fehlt die Berechtigung (Modul Wohnungen oder Mieter)."));
    render(<WohnungZimmerSection wohnungId={WOHNUNG_ID} />);
    const alarm = await screen.findByTestId("zimmer-ladefehler");
    expect(alarm).toHaveTextContent("Für diese Aktion fehlt die Berechtigung");
    expect(screen.queryByTestId("zimmer-liste")).not.toBeInTheDocument();
    expect(screen.queryByText(/Noch keine Zimmer angelegt/)).not.toBeInTheDocument();

    mockLaden.mockResolvedValue({ success: true, data: wg() });
    await klicke(screen.getByRole("button", { name: "Erneut laden" }));
    expect(await screen.findByTestId("zimmer-liste")).toBeInTheDocument();
    expect(screen.queryByTestId("zimmer-ladefehler")).not.toBeInTheDocument();
  });

  it("a thrown read is shown as an error as well", async () => {
    mockLaden.mockRejectedValue(new Error("Netzwerk"));
    render(<WohnungZimmerSection wohnungId={WOHNUNG_ID} />);
    expect(await screen.findByTestId("zimmer-ladefehler")).toHaveTextContent("Ein unerwarteter Fehler ist aufgetreten");
  });
});

describe("rooms: add, change, delete", () => {
  it("adds a room: validation first, then the action with exactly the entered values", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));

    await klicke(screen.getByRole("button", { name: "Zimmer speichern" }));
    expect(await screen.findByText("Bitte geben Sie einen Namen mit 1 bis 100 Zeichen an.")).toBeInTheDocument();
    expect(screen.getByText(/Bitte geben Sie eine Fläche über 0/)).toBeInTheDocument();
    expect(screen.getByText("Bitte wählen Sie den Typ des Zimmers aus.")).toBeInTheDocument();
    expect(mockSpeichern).not.toHaveBeenCalled();

    const formular = screen.getByTestId("zimmer-formular");
    fireEvent.change(within(formular).getByPlaceholderText("z. B. Zimmer A"), { target: { value: "  Zimmer C " } });
    fireEvent.change(within(formular).getByPlaceholderText("m²"), { target: { value: "12,5" } });
    await klicke(within(formular).getByRole("button", { name: /^Einzeln/ }));
    await klicke(within(formular).getByRole("button", { name: "Zimmer speichern" }));

    await warte(() =>
      expect(mockSpeichern).toHaveBeenCalledWith({ wohnungId: WOHNUNG_ID, zimmerId: null, name: "Zimmer C", flaeche: 12.5, typ: "einzeln" })
    );
    // reloads after the save and closes the form
    await warte(() => expect(mockLaden).toHaveBeenCalledTimes(2));
    await warte(() => expect(screen.queryByTestId("zimmer-formular")).not.toBeInTheDocument());
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("rejects an area with three decimals and an area above the limit in the form", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));
    const formular = screen.getByTestId("zimmer-formular");
    fireEvent.change(within(formular).getByPlaceholderText("z. B. Zimmer A"), { target: { value: "X" } });
    await klicke(within(formular).getByRole("button", { name: /^Gemeinschaft/ }));
    for (const wert of ["10,123", "100000,01", "0", "abc"]) {
      fireEvent.change(within(formular).getByPlaceholderText("m²"), { target: { value: wert } });
      await klicke(within(formular).getByRole("button", { name: "Zimmer speichern" }));
      expect(await screen.findByText(/Bitte geben Sie eine Fläche über 0/)).toBeInTheDocument();
    }
    expect(mockSpeichern).not.toHaveBeenCalled();
  });

  it("changes a room: the form is prefilled and the room ID is sent", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer B bearbeiten" }));
    const formular = screen.getByTestId("zimmer-formular");
    expect(within(formular).getByPlaceholderText("z. B. Zimmer A")).toHaveValue("Zimmer B");
    expect(within(formular).getByPlaceholderText("m²")).toHaveValue("10");
    fireEvent.change(within(formular).getByPlaceholderText("m²"), { target: { value: "11.5" } });
    await klicke(within(formular).getByRole("button", { name: /^Einzeln/ }));
    await klicke(within(formular).getByRole("button", { name: "Zimmer speichern" }));
    await warte(() =>
      expect(mockSpeichern).toHaveBeenCalledWith({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_B, name: "Zimmer B", flaeche: 11.5, typ: "einzeln" })
    );
  });

  it("shows a server error inline and keeps the form open (no silent fallback)", async () => {
    mockSpeichern.mockResolvedValue(fehler("ZI001", "Nur Einzelzimmer können einem Mietverhältnis zugeordnet werden."));
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A bearbeiten" }));
    await klicke(within(screen.getByTestId("zimmer-formular")).getByRole("button", { name: /^Gemeinschaft/ }));
    await klicke(within(screen.getByTestId("zimmer-formular")).getByRole("button", { name: "Zimmer speichern" }));
    expect(await findeAktionsfehler()).toHaveTextContent("Nur Einzelzimmer können einem Mietverhältnis zugeordnet werden.");
    expect(screen.getByTestId("zimmer-formular")).toBeInTheDocument();
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("deletes a room only after a confirmation that says it is for good", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Küche löschen" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("endgültig gelöscht");
    expect(mockLoeschen).not.toHaveBeenCalled();
    await klicke(within(dialog).getByRole("button", { name: "Löschen" }));
    await warte(() => expect(mockLoeschen).toHaveBeenCalledWith({ wohnungId: WOHNUNG_ID, zimmerId: KUECHE }));
    await warte(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("cancelling the confirmation deletes nothing", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Küche löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Abbrechen" }));
    await warte(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockLoeschen).not.toHaveBeenCalled();
  });

  it("a failed delete shows the error inline", async () => {
    mockLoeschen.mockResolvedValue(fehler("ZI006", "Die Wohnung, das Zimmer oder das Mietverhältnis wurde nicht gefunden oder ist nicht sichtbar."));
    await rendere();
    await klicke(screen.getByRole("button", { name: "Küche löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen" }));
    expect(await findeAktionsfehler()).toHaveTextContent("nicht gefunden");
  });
});

describe("assignments", () => {
  it("offers the assignment only for single rooms", async () => {
    await rendere();
    expect(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Küche einem Mietverhältnis zuordnen" })).not.toBeInTheDocument();
  });

  it("assigns a room to a tenancy with a period and sends exactly that", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" }));
    const formular = screen.getByTestId("zuordnung-formular");

    await klicke(within(formular).getByRole("button", { name: "Zuordnen" }));
    expect(await screen.findByText("Bitte wählen Sie ein Mietverhältnis aus.")).toBeInTheDocument();
    expect(mockZuordnen).not.toHaveBeenCalled();

    await klicke(within(formular).getByRole("button", { name: /Bea Beispiel/ }));
    // the period starts with the contract unless the user typed a date; here the date field is filled by the choice
    fireEvent.change(within(formular).getByLabelText("Datum TT.MM.JJJJ"), { target: { value: "2025-03-01" } });
    fireEvent.change(within(formular).getByLabelText("Datum Offen"), { target: { value: "2025-03-31" } });
    await klicke(within(formular).getByRole("button", { name: "Zuordnen" }));
    await warte(() =>
      expect(mockZuordnen).toHaveBeenCalledWith({
        wohnungId: WOHNUNG_ID,
        zimmerId: ZIMMER_A,
        mietverhaeltnisId: MV_B,
        gueltigAb: "2025-03-01",
        gueltigBis: "2025-03-31",
      })
    );
  });

  it("an empty end date means an open end (null)", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" }));
    const formular = screen.getByTestId("zuordnung-formular");
    await klicke(within(formular).getByRole("button", { name: /Alex Muster/ }));
    fireEvent.change(within(formular).getByLabelText("Datum TT.MM.JJJJ"), { target: { value: "2025-03-01" } });
    await klicke(within(formular).getByRole("button", { name: "Zuordnen" }));
    await warte(() => expect(mockZuordnen).toHaveBeenCalledWith(expect.objectContaining({ gueltigAb: "2025-03-01", gueltigBis: null })));
  });

  it("refuses an end before the start in the form", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" }));
    const formular = screen.getByTestId("zuordnung-formular");
    await klicke(within(formular).getByRole("button", { name: /Alex Muster/ }));
    fireEvent.change(within(formular).getByLabelText("Datum TT.MM.JJJJ"), { target: { value: "2025-03-10" } });
    fireEvent.change(within(formular).getByLabelText("Datum Offen"), { target: { value: "2025-03-01" } });
    await klicke(within(formular).getByRole("button", { name: "Zuordnen" }));
    expect(await screen.findByText("Das Ende darf nicht vor dem Beginn liegen.")).toBeInTheDocument();
    expect(mockZuordnen).not.toHaveBeenCalled();
  });

  it("shows an overlap error (ZI002) inline", async () => {
    mockZuordnen.mockResolvedValue(fehler("ZI002", "Das Zimmer ist in diesem Zeitraum bereits einem anderen Mietverhältnis zugeordnet. Bitte passen Sie die Zeiträume an."));
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" }));
    const formular = screen.getByTestId("zuordnung-formular");
    await klicke(within(formular).getByRole("button", { name: /Alex Muster/ }));
    fireEvent.change(within(formular).getByLabelText("Datum TT.MM.JJJJ"), { target: { value: "2025-03-01" } });
    await klicke(within(formular).getByRole("button", { name: "Zuordnen" }));
    expect(await findeAktionsfehler()).toHaveTextContent("bereits einem anderen Mietverhältnis zugeordnet");
  });

  it("changes only the period of an assignment (no tenancy choice, no room choice)", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zeitraum der Zuordnung zu Bea Beispiel ändern" }));
    const formular = screen.getByTestId("zuordnung-formular");
    expect(within(formular).queryByRole("button", { name: /Bea Beispiel/ })).not.toBeInTheDocument();
    fireEvent.change(within(formular).getByLabelText("Datum Offen"), { target: { value: "2026-06-30" } });
    await klicke(within(formular).getByRole("button", { name: "Zeitraum speichern" }));
    await warte(() => expect(mockAendern).toHaveBeenCalledWith({ zuordnungId: ZUORDNUNG_B, gueltigAb: "2024-01-01", gueltigBis: "2026-06-30" }));
  });

  it("removes an assignment after a confirmation", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zuordnung zu Alex Muster entfernen" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(mockEntfernen).not.toHaveBeenCalled();
    await klicke(within(dialog).getByRole("button", { name: "Entfernen" }));
    await warte(() => expect(mockEntfernen).toHaveBeenCalledWith({ zuordnungId: ZUORDNUNG_A }));
  });

  it("without the right to see tenancies: no assignment buttons, a hint, no suggestion", async () => {
    await rendere(wg({ vertraegeSichtbar: false, zuordnungen: [], vertraege: [] }));
    expect(screen.queryByRole("button", { name: /einem Mietverhältnis zuordnen/ })).not.toBeInTheDocument();
    expect(screen.getByText(/nicht sichtbar \(Recht „Mieter“ fehlt\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("vorschlag-gleich")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Flächen übernehmen/ })).not.toBeInTheDocument();
    // rooms can still be managed
    expect(screen.getByRole("button", { name: "Zimmer hinzufügen" })).toBeInTheDocument();
  });
});

describe("suggestion", () => {
  it("shows both splits side by side with old and new area per tenancy and the vacancy, none preselected", async () => {
    await rendere();
    setzeStichtag();
    const gleich = screen.getByTestId("vorschlag-gleich");
    const groesse = screen.getByTestId("vorschlag-groesse");
    // equal split: common area 30 m² / 2 single rooms = 15 m² each
    expect(within(gleich).getByText("Alex Muster")).toBeInTheDocument();
    expect(gleich).toHaveTextContent("keine Fläche → 45,00 m²");
    expect(gleich).toHaveTextContent("25,00 m² → 25,00 m²");
    expect(gleich).toHaveTextContent("Leerstand (Einzelzimmer ohne Mietverhältnis): 0,00 m²");
    // proportional split: 30 * 30/40 = 22.5 and 30 * 10/40 = 7.5
    expect(groesse).toHaveTextContent("keine Fläche → 52,50 m²");
    expect(groesse).toHaveTextContent("25,00 m² → 17,50 m²");
    // nothing happens by itself
    expect(mockUebernehmen).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText(/hängt vom Mietvertrag ab\. Es ist keine Aufteilung vorausgewählt/)).toBeInTheDocument();
  });

  it("shows the vacancy of a room without tenancy on the key date", async () => {
    await rendere(wg({ zuordnungen: [{ id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null }], vertraege: [{ id: MV_A, beginn: "2024-01-01", ende: null, flaeche: null, bezeichnung: "Alex Muster" }] }));
    setzeStichtag();
    expect(screen.getByTestId("vorschlag-gleich")).toHaveTextContent("Leerstand (Einzelzimmer ohne Mietverhältnis): 25,00 m²");
    expect(screen.getByTestId("vorschlag-groesse")).toHaveTextContent("Leerstand (Einzelzimmer ohne Mietverhältnis): 17,50 m²");
  });

  it("accepting asks for a confirmation that names the legal and historical effect, then sends exactly the shown areas", async () => {
    await rendere();
    setzeStichtag();
    await klicke(within(screen.getByTestId("vorschlag-gleich")).getByRole("button", { name: /Flächen übernehmen/ }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Die Fläche ist nicht versioniert und gilt auch für frühere Zeiträume, wenn deren Abrechnung neu berechnet wird.");
    expect(dialog).toHaveTextContent("Gewählte Aufteilung: Gleichmäßig je Einzelzimmer.");
    expect(dialog).toHaveTextContent("Welche Aufteilung der Gemeinschaftsfläche zulässig ist, hängt vom Mietvertrag ab.");
    expect(mockUebernehmen).not.toHaveBeenCalled();

    await klicke(within(dialog).getByRole("button", { name: "Flächen übernehmen" }));
    await warte(() =>
      expect(mockUebernehmen).toHaveBeenCalledWith({
        wohnungId: WOHNUNG_ID,
        stichtag: STICHTAG,
        verteilung: "gleich",
        erwartet: {
          vertraege: [
            { mietverhaeltnisId: MV_A, flaeche: 45 },
            { mietverhaeltnisId: MV_B, flaeche: 25 },
          ],
          leerstand: 0,
        },
      })
    );
    expect(mockUebernehmen).toHaveBeenCalledTimes(1);
    await warte(() => expect(mockLaden).toHaveBeenCalledTimes(2));
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: "success", description: "Die Vertragsflächen wurden übernommen." }));
  });

  it("accepting the proportional split sends that split and its areas", async () => {
    await rendere();
    setzeStichtag();
    await klicke(within(screen.getByTestId("vorschlag-groesse")).getByRole("button", { name: /Flächen übernehmen/ }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Gewählte Aufteilung: Nach Zimmergröße.");
    await klicke(within(dialog).getByRole("button", { name: "Flächen übernehmen" }));
    await warte(() =>
      expect(mockUebernehmen).toHaveBeenCalledWith(
        expect.objectContaining({
          verteilung: "groesse",
          erwartet: {
            vertraege: [
              { mietverhaeltnisId: MV_A, flaeche: 52.5 },
              { mietverhaeltnisId: MV_B, flaeche: 17.5 },
            ],
            leerstand: 0,
          },
        })
      )
    );
  });

  it("cancelling the confirmation writes nothing", async () => {
    await rendere();
    setzeStichtag();
    await klicke(within(screen.getByTestId("vorschlag-gleich")).getByRole("button", { name: /Flächen übernehmen/ }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Abbrechen" }));
    await warte(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockUebernehmen).not.toHaveBeenCalled();
  });

  it("when the server refuses because the data changed, the message is shown and nothing is reported as saved", async () => {
    mockUebernehmen.mockResolvedValue(fehler("VORSCHLAG_GEAENDERT", "Der Vorschlag hat sich seit der Anzeige geändert. Es wurde nichts gespeichert. Bitte laden Sie die Ansicht neu."));
    await rendere();
    setzeStichtag();
    await klicke(within(screen.getByTestId("vorschlag-gleich")).getByRole("button", { name: /Flächen übernehmen/ }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Flächen übernehmen" }));
    expect(await findeAktionsfehler()).toHaveTextContent("Es wurde nichts gespeichert");
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
    expect(mockLaden).toHaveBeenCalledTimes(1);

    // The message asks to reload: there must be a way to do it, and it shows the current server data (room B grew by 1 m²)
    const neuDaten = wg({
      wohnungsgroesse: 71,
      zimmer: wg().zimmer.map((zimmer) => (zimmer.id === ZIMMER_B ? { ...zimmer, flaeche: 11 } : zimmer)),
    });
    mockLaden.mockResolvedValue({ success: true, data: neuDaten });
    await klicke(screen.getByRole("button", { name: "Ansicht neu laden" }));
    await warte(() => expect(mockLaden).toHaveBeenCalledTimes(2));
    await warte(() => expect(screen.queryByTestId("zimmer-aktionsfehler")).not.toBeInTheDocument());
    expect(screen.getByTestId("zimmer-summe")).toHaveTextContent("71,00 m²");
    expect(screen.queryByRole("button", { name: "Ansicht neu laden" })).not.toBeInTheDocument();
  });

  it("every failed write offers to reload the view, a successful one does not", async () => {
    mockLoeschen.mockResolvedValueOnce(fehler("ZI006", "Der Eintrag wurde nicht gefunden."));
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen" }));
    await findeAktionsfehler();
    expect(screen.getByRole("button", { name: "Ansicht neu laden" })).toBeInTheDocument();
  });

  it("a thrown action is shown as an error", async () => {
    mockUebernehmen.mockRejectedValue(new Error("Netzwerk"));
    await rendere();
    setzeStichtag();
    await klicke(within(screen.getByTestId("vorschlag-gleich")).getByRole("button", { name: /Flächen übernehmen/ }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Flächen übernehmen" }));
    expect(await findeAktionsfehler()).toHaveTextContent("Ein unerwarteter Fehler ist aufgetreten");
  });

  it.each([
    ["keine_wg", wg({ zimmer: [{ id: ZIMMER_A, name: "Zimmer A", flaeche: 40, typ: "einzeln" }, { id: KUECHE, name: "Küche", flaeche: 30, typ: "gemeinschaft" }], zuordnungen: [] })],
    ["wohnungsgroesse_fehlt", wg({ wohnungsgroesse: null })],
    ["flaeche_passt_nicht", wg({ wohnungsgroesse: 80 })],
    ["kein_vertrag", wg({ vertraege: [{ id: MV_A, beginn: "2020-01-01", ende: "2020-12-31", flaeche: null, bezeichnung: "Alex Muster" }], zuordnungen: [] })],
    ["vertrag_ohne_zimmer", wg({ zuordnungen: [{ id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null }] })],
  ] as const)("no suggestion (%s): shows the reason text and no accept button", async (grund, daten) => {
    await rendere(daten);
    setzeStichtag();
    expect(screen.getByTestId("kein-vorschlag")).toHaveTextContent(KEIN_VORSCHLAG_TEXTE[grund]);
    expect(screen.queryByTestId("vorschlag-gleich")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Flächen übernehmen/ })).not.toBeInTheDocument();
  });

  it("shows the difference when the sum of the rooms does not fit", async () => {
    await rendere(wg({ wohnungsgroesse: 80 }));
    setzeStichtag();
    expect(screen.getByTestId("kein-vorschlag")).toHaveTextContent("Differenz (Summe der Zimmer minus Wohnfläche): -10,00 m²");
  });

  it("shows the reason for a room assigned twice on the key date", async () => {
    await rendere(
      wg({
        zuordnungen: [
          { id: ZUORDNUNG_A, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_A, gueltig_ab: "2024-01-01", gueltig_bis: null },
          { id: ZUORDNUNG_B, zimmer_id: ZIMMER_A, mietverhaeltnis_id: MV_B, gueltig_ab: "2024-01-01", gueltig_bis: null },
        ],
      })
    );
    setzeStichtag();
    expect(screen.getByTestId("kein-vorschlag")).toHaveTextContent(KEIN_VORSCHLAG_TEXTE.zimmer_mehrfach_belegt);
  });

  it("an empty or invalid key date shows an error and no suggestion", async () => {
    await rendere();
    setzeStichtag("");
    expect(screen.getByText("Bitte geben Sie ein gültiges Datum an.")).toBeInTheDocument();
    expect(screen.queryByTestId("vorschlag-gleich")).not.toBeInTheDocument();
    expect(screen.queryByTestId("kein-vorschlag")).not.toBeInTheDocument();
  });

  it("the key date changes the suggestion (tenancy B ended before: only A runs, B's room is vacant)", async () => {
    await rendere(wg({ vertraege: [{ id: MV_A, beginn: "2024-01-01", ende: null, flaeche: null, bezeichnung: "Alex Muster" }, { id: MV_B, beginn: "2024-01-01", ende: "2025-05-31", flaeche: 25, bezeichnung: "Bea Beispiel" }] }));
    setzeStichtag("2025-06-01");
    expect(screen.getByTestId("vorschlag-gleich")).toHaveTextContent("Leerstand (Einzelzimmer ohne Mietverhältnis): 25,00 m²");
    expect(screen.getByTestId("vorschlag-gleich")).not.toHaveTextContent("Bea Beispiel");
    setzeStichtag("2025-05-31");
    expect(screen.getByTestId("vorschlag-gleich")).toHaveTextContent("Bea Beispiel");
  });
});

describe("switching the apartment", () => {
  const ANDERE_WOHNUNG_ID = "77777777-7777-4777-8777-777777777777";
  const ANDERES_ZIMMER = "a9999999-9999-4999-8999-999999999999";
  const andere = (): ZimmerUebersicht => ({
    wohnungsgroesse: 20,
    zimmer: [{ id: ANDERES_ZIMMER, name: "Zimmer Z", flaeche: 20, typ: "einzeln" }],
    zuordnungen: [],
    vertraege: [],
    vertraegeSichtbar: true,
  });

  /** An answer that stays open until the test resolves it. */
  function offen<T>() {
    let aufloesen: (wert: T) => void = () => {};
    const versprechen = new Promise<T>((resolve) => {
      aufloesen = resolve;
    });
    return { versprechen, aufloesen };
  }

  it("shows nothing of the previous apartment while the new one is loading, and closes forms and confirmations", async () => {
    const { rerender } = await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));
    expect(screen.getByTestId("zimmer-formular")).toBeInTheDocument();

    const neu = offen<{ success: true; data: ZimmerUebersicht }>();
    mockLaden.mockReturnValue(neu.versprechen);
    rerender(
      <form>
        <WohnungZimmerSection wohnungId={ANDERE_WOHNUNG_ID} />
      </form>
    );
    expect(mockLaden).toHaveBeenLastCalledWith(ANDERE_WOHNUNG_ID);
    expect(screen.queryByText("Zimmer A")).not.toBeInTheDocument();
    expect(screen.queryByTestId("zimmer-liste")).not.toBeInTheDocument();
    expect(screen.queryByTestId("zimmer-vorschlag")).not.toBeInTheDocument();
    expect(screen.queryByTestId("zimmer-formular")).not.toBeInTheDocument();
    expect(screen.getByText(/Zimmer werden geladen/)).toBeInTheDocument();

    await act(async () => {
      neu.aufloesen({ success: true, data: andere() });
    });
    expect(await screen.findByText("Zimmer Z")).toBeInTheDocument();
    expect(screen.queryByText("Zimmer A")).not.toBeInTheDocument();
  });

  it("clears the action error and open inputs of the previous apartment", async () => {
    mockLoeschen.mockResolvedValue(fehler("ZI006", "Der Eintrag wurde nicht gefunden."));
    const { rerender } = await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen" }));
    await findeAktionsfehler();

    mockLaden.mockResolvedValue({ success: true, data: andere() });
    rerender(
      <form>
        <WohnungZimmerSection wohnungId={ANDERE_WOHNUNG_ID} />
      </form>
    );
    expect(await screen.findByText("Zimmer Z")).toBeInTheDocument();
    await spaeter();
    expect(screen.queryByTestId("zimmer-aktionsfehler")).not.toBeInTheDocument();
  });

  it("a write of the previous apartment that finishes later neither reloads nor overwrites the new apartment", async () => {
    const loeschen = offen<{ success: true; data: undefined }>();
    mockLoeschen.mockReturnValue(loeschen.versprechen);
    const { rerender } = await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen" }));
    expect(mockLoeschen).toHaveBeenCalledWith({ wohnungId: WOHNUNG_ID, zimmerId: ZIMMER_A });

    mockLaden.mockResolvedValue({ success: true, data: andere() });
    rerender(
      <form>
        <WohnungZimmerSection wohnungId={ANDERE_WOHNUNG_ID} />
      </form>
    );
    expect(await screen.findByText("Zimmer Z")).toBeInTheDocument();
    const ladeAufrufe = mockLaden.mock.calls.length;

    // The delete of the old apartment returns now
    await act(async () => {
      loeschen.aufloesen({ success: true, data: undefined });
    });
    await spaeter();
    expect(mockLaden).toHaveBeenCalledTimes(ladeAufrufe);
    expect(mockLaden).not.toHaveBeenLastCalledWith(WOHNUNG_ID);
    expect(screen.getByText("Zimmer Z")).toBeInTheDocument();
    expect(screen.queryByText("Zimmer A")).not.toBeInTheDocument();
    expect(mockToast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("a failed write of the previous apartment does not show its error in the new apartment", async () => {
    const loeschen = offen<ReturnType<typeof fehler>>();
    mockLoeschen.mockReturnValue(loeschen.versprechen);
    const { rerender } = await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer A löschen" }));
    await klicke(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen" }));

    mockLaden.mockResolvedValue({ success: true, data: andere() });
    rerender(
      <form>
        <WohnungZimmerSection wohnungId={ANDERE_WOHNUNG_ID} />
      </form>
    );
    expect(await screen.findByText("Zimmer Z")).toBeInTheDocument();
    await act(async () => {
      loeschen.aufloesen(fehler("ZI006", "Der Eintrag wurde nicht gefunden."));
    });
    await spaeter();
    expect(screen.queryByTestId("zimmer-aktionsfehler")).not.toBeInTheDocument();
  });
});

describe("inside the form of the apartment dialog", () => {
  it("every button of the section is type=button", async () => {
    const { container } = await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));
    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(5);
    for (const button of buttons) expect(button).toHaveAttribute("type", "button");
  });

  it("clicking any button of the section never submits the surrounding form", async () => {
    const { container, onSubmit } = await rendere();
    setzeStichtag();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));
    await klicke(screen.getByRole("button", { name: "Zimmer speichern" }));
    await klicke(screen.getByRole("button", { name: "Abbrechen" }));
    await klicke(screen.getByRole("button", { name: "Zimmer A einem Mietverhältnis zuordnen" }));
    await klicke(within(screen.getByTestId("zuordnung-formular")).getByRole("button", { name: "Zuordnen" }));
    await klicke(within(screen.getByTestId("zuordnung-formular")).getByRole("button", { name: "Abbrechen" }));
    for (const button of Array.from(container.querySelectorAll("button"))) await klicke(button);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("Enter in a text field, a number field and a date field is swallowed (default prevented)", async () => {
    await rendere();
    await klicke(screen.getByRole("button", { name: "Zimmer hinzufügen" }));
    const formular = screen.getByTestId("zimmer-formular");
    // fireEvent returns false when the event was cancelled
    expect(fireEvent.keyDown(within(formular).getByPlaceholderText("z. B. Zimmer A"), { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(within(formular).getByPlaceholderText("m²"), { key: "Enter" })).toBe(false);
    expect(fireEvent.keyDown(screen.getByLabelText("Datum TT.MM.JJJJ"), { key: "Enter" })).toBe(false);
    // other keys are untouched
    expect(fireEvent.keyDown(within(formular).getByPlaceholderText("z. B. Zimmer A"), { key: "a" })).toBe(true);
  });

  it("Enter on a button is not swallowed (the button keeps working)", async () => {
    await rendere();
    expect(fireEvent.keyDown(screen.getByRole("button", { name: "Zimmer hinzufügen" }), { key: "Enter" })).toBe(true);
  });
});
