import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { PersonenzahlSection } from "@/components/tenants/mietverhaeltnis/personenzahl-section";
import {
  personenzahlEntfernenAction,
  personenzahlLadenAction,
  personenzahlSetzenAction,
} from "@/app/mietverhaeltnis-actions";
import { toast } from "@/hooks/use-toast";

jest.mock("@/app/mietverhaeltnis-actions", () => ({
  personenzahlLadenAction: jest.fn(),
  personenzahlSetzenAction: jest.fn(),
  personenzahlEntfernenAction: jest.fn(),
}));
jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

// jsdom kennt ResizeObserver nicht (Radix)
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

// Synthetic placeholder IDs and texts only
const MIETER_ID = "11111111-1111-4111-8111-111111111111";
const PZ_1 = "99999999-9999-4999-8999-999999999991";
const PZ_2 = "99999999-9999-4999-8999-999999999992";

const mockLaden = personenzahlLadenAction as jest.Mock;
const mockSetzen = personenzahlSetzenAction as jest.Mock;
const mockEntfernen = personenzahlEntfernenAction as jest.Mock;
const mockToast = toast as unknown as jest.Mock;

const eintraege = [
  { personenzahl_id: PZ_1, gueltig_ab: "2020-01-01", anzahl: 2, notiz: "Paar", quelle: "app" },
  { personenzahl_id: PZ_2, gueltig_ab: "2999-07-01", anzahl: 3, notiz: null, quelle: "app" },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockLaden.mockResolvedValue({ success: true, data: [] });
  mockSetzen.mockResolvedValue({ success: true, data: { personenzahlId: PZ_1 } });
  mockEntfernen.mockResolvedValue({ success: true, data: undefined });
});

/** Field of the section by the end of its id (the ids carry a React `useId` prefix). */
function feld(container: HTMLElement, name: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(`[id$="-${name}"]`);
  if (!element) throw new Error(`Feld ${name} nicht gefunden`);
  return element;
}
const setze = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

async function mitEintraegen() {
  mockLaden.mockResolvedValue({ success: true, data: eintraege });
  const ergebnis = render(<PersonenzahlSection mieterId={MIETER_ID} />);
  await screen.findByRole("list");
  return ergebnis;
}

async function mitOffenemFormular() {
  const ergebnis = render(<PersonenzahlSection mieterId={MIETER_ID} />);
  fireEvent.click(await screen.findByRole("button", { name: "Personenzahl erfassen" }));
  await screen.findByRole("button", { name: "Personenzahl speichern" });
  return ergebnis;
}

describe("PersonenzahlSection", () => {
  it("loads the history of the tenant and explains the fallback without entries", async () => {
    render(<PersonenzahlSection mieterId={MIETER_ID} />);
    expect(await screen.findByText("Noch keine Personenzahl erfasst")).toBeInTheDocument();
    expect(mockLaden).toHaveBeenCalledWith(MIETER_ID);
    expect(screen.getByRole("heading", { name: "Personen im Haushalt" })).toBeInTheDocument();
    expect(screen.getByText(/Ohne Eintrag zählt die Abrechnung bei „pro Mieter“ die Mieter dieses Vertrags/)).toBeInTheDocument();
  });

  it("lists the entries with date, number and note, and marks the current one", async () => {
    await mitEintraegen();
    const zeilen = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(zeilen).toHaveLength(2);
    expect(zeilen[0]).toHaveTextContent("2 Personen");
    expect(zeilen[0]).toHaveTextContent("ab 01.01.2020");
    expect(zeilen[0]).toHaveTextContent("Paar");
    expect(zeilen[0]).toHaveTextContent("aktuell");
    expect(zeilen[1]).toHaveTextContent("3 Personen");
    expect(zeilen[1]).toHaveTextContent("ab 01.07.2999");
    expect(zeilen[1]).not.toHaveTextContent("aktuell");
  });

  it("uses the singular for one person", async () => {
    mockLaden.mockResolvedValue({ success: true, data: [{ ...eintraege[0], anzahl: 1 }] });
    render(<PersonenzahlSection mieterId={MIETER_ID} />);
    expect(await screen.findByText("1 Person")).toBeInTheDocument();
  });

  it("shows an error state with retry when loading fails", async () => {
    mockLaden.mockResolvedValueOnce({ success: false, error: { code: "42501", message: "Für diese Aktion fehlt die Berechtigung (Modul Mieter)." } });
    render(<PersonenzahlSection mieterId={MIETER_ID} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Für diese Aktion fehlt die Berechtigung");
    expect(screen.queryByRole("button", { name: "Personenzahl erfassen" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(await screen.findByText("Noch keine Personenzahl erfasst")).toBeInTheDocument();
  });

  it("shows an error state when the action throws", async () => {
    mockLaden.mockRejectedValueOnce(new Error("Netzwerk"));
    render(<PersonenzahlSection mieterId={MIETER_ID} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("konnte nicht geladen werden");
  });

  it("opens the form on click and closes it on cancel without an action call", async () => {
    render(<PersonenzahlSection mieterId={MIETER_ID} />);
    expect(screen.queryByRole("button", { name: "Personenzahl speichern" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Personenzahl erfassen" }));
    expect(await screen.findByRole("button", { name: "Personenzahl speichern" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
    expect(screen.queryByRole("button", { name: "Personenzahl speichern" })).not.toBeInTheDocument();
    expect(mockSetzen).not.toHaveBeenCalled();
  });

  it("requires date and number, without an action call", async () => {
    await mitOffenemFormular();
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));
    expect(await screen.findByText("Bitte geben Sie ein gültiges Datum an.")).toBeInTheDocument();
    expect(screen.getByText("Bitte geben Sie eine ganze Zahl von 0 bis 99 an.")).toBeInTheDocument();
    expect(mockSetzen).not.toHaveBeenCalled();
  });

  it.each(["100", "-1", "2,5", "abc", "1e1"])("rejects the number '%s' at the field, without an action call", async (eingabe) => {
    const { container } = await mitOffenemFormular();
    setze(feld(container, "pzDatum"), "01.04.2026");
    setze(feld(container, "pzAnzahl"), eingabe);
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));
    expect(await screen.findByText("Bitte geben Sie eine ganze Zahl von 0 bis 99 an.")).toBeInTheDocument();
    expect(feld(container, "pzAnzahl")).toHaveAttribute("aria-invalid", "true");
    expect(mockSetzen).not.toHaveBeenCalled();
  });

  it("rejects a note that is too long at the field, without an action call", async () => {
    const { container } = await mitOffenemFormular();
    setze(feld(container, "pzDatum"), "01.04.2026");
    setze(feld(container, "pzAnzahl"), "3");
    setze(feld(container, "pzNotiz"), "x".repeat(501));
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));
    expect(await screen.findByText(/Die Notiz darf höchstens 500 Zeichen/)).toBeInTheDocument();
    expect(mockSetzen).not.toHaveBeenCalled();
  });

  it("saves date, number and trimmed note, closes the form and reloads", async () => {
    const { container } = await mitOffenemFormular();
    setze(feld(container, "pzDatum"), "01.04.2026");
    setze(feld(container, "pzAnzahl"), "4");
    setze(feld(container, "pzNotiz"), "  Kind geboren ");
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));

    await waitFor(() =>
      expect(mockSetzen).toHaveBeenCalledWith({ mieterId: MIETER_ID, gueltigAb: "2026-04-01", anzahl: 4, notiz: "Kind geboren" })
    );
    expect(await screen.findByRole("button", { name: "Personenzahl erfassen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Personenzahl speichern" })).not.toBeInTheDocument();
    await waitFor(() => expect(mockLaden).toHaveBeenCalledTimes(2));
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Erfolg" }));
  });

  it("accepts 0 and sends null for an empty note", async () => {
    const { container } = await mitOffenemFormular();
    setze(feld(container, "pzDatum"), "01.05.2026");
    setze(feld(container, "pzAnzahl"), "0");
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));
    await waitFor(() => expect(mockSetzen).toHaveBeenCalledWith({ mieterId: MIETER_ID, gueltigAb: "2026-05-01", anzahl: 0, notiz: null }));
    expect(await screen.findByRole("button", { name: "Personenzahl erfassen" })).toBeInTheDocument();
  });

  it("shows an error of the action as toast and keeps the form open with its values", async () => {
    mockSetzen.mockResolvedValue({ success: false, error: { code: "PZ004", message: "Die Eingabe ist ungültig." } });
    const { container } = await mitOffenemFormular();
    setze(feld(container, "pzDatum"), "01.04.2026");
    setze(feld(container, "pzAnzahl"), "2");
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl speichern" }));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Fehler", description: "Die Eingabe ist ungültig." })));
    await waitFor(() => expect(screen.getByRole("button", { name: "Personenzahl speichern" })).toBeEnabled());
    expect(mockLaden).toHaveBeenCalledTimes(1);
  });

  it("removes an entry only after confirmation, then reloads", async () => {
    await mitEintraegen();
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl ab 01.07.2999 entfernen" }));
    expect(mockEntfernen).not.toHaveBeenCalled();

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("ab 01.07.2999");
    fireEvent.click(within(dialog).getByRole("button", { name: "Entfernen" }));

    await waitFor(() => expect(mockEntfernen).toHaveBeenCalledWith({ mieterId: MIETER_ID, personenzahlId: PZ_2 }));
    await waitFor(() => expect(mockLaden).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("does not remove an entry when the confirmation is cancelled", async () => {
    await mitEintraegen();
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl ab 01.01.2020 entfernen" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(mockEntfernen).not.toHaveBeenCalled();
  });

  it("shows the error of a failed removal as toast", async () => {
    mockEntfernen.mockResolvedValue({ success: false, error: { code: "PZ003", message: "Das Mietverhältnis oder der Eintrag wurde nicht gefunden." } });
    await mitEintraegen();
    fireEvent.click(screen.getByRole("button", { name: "Personenzahl ab 01.01.2020 entfernen" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Entfernen" }));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Fehler", variant: "destructive" })));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
});
