import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FunctionsHttpError } from "@supabase/supabase-js";
import ProfileSection from "./profile-section";

const mockPush = jest.fn();
const mockToast = jest.fn();
const mockAuth = { getUser: jest.fn(), reauthenticate: jest.fn(), signOut: jest.fn(), updateUser: jest.fn() };
const mockInvoke = jest.fn();
const mockRpc = jest.fn();

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock("@/utils/supabase/client", () => ({ createClient: () => ({ auth: mockAuth, functions: { invoke: mockInvoke }, rpc: mockRpc }) }));
jest.mock("@/app/user-profile-actions", () => ({
  getUserProfileForSettings: jest.fn().mockResolvedValue({ id: "u-1", email: "person@example.test" }),
  getBillingAddress: jest.fn(),
  updateBillingAddress: jest.fn(),
}));

const httpFehler = (status: number) => ({ data: null, error: new FunctionsHttpError({ status }) });

async function codeDialogOeffnen() {
  render(<ProfileSection />);
  fireEvent.click(await screen.findByRole("button", { name: "Konto löschen" }));
  const einleiten = within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen einleiten" });
  await waitFor(() => expect(einleiten).toBeEnabled());
  fireEvent.click(einleiten);
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("Kontolöschung bestätigen");
  return dialog;
}

function codeAbsenden(dialog: HTMLElement, code: string) {
  fireEvent.change(within(dialog).getByLabelText("Code aus der E-Mail"), { target: { value: code } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Code bestätigen & Konto löschen" }));
}

describe("ProfileSection: Konto löschen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockAuth.getUser.mockResolvedValue({ data: { user: null } });
    mockRpc.mockResolvedValue({ data: [], error: null });
    mockAuth.reauthenticate.mockResolvedValue({ error: null });
    mockAuth.signOut.mockResolvedValue({ error: null });
  });
  afterEach(() => jest.restoreAllMocks());

  it("schickt den Code mit und meldet nach dem Löschen ab", async () => {
    mockInvoke.mockResolvedValue({ data: {}, error: null });
    const dialog = await codeDialogOeffnen();
    expect(within(dialog).getByRole("button", { name: "Code bestätigen & Konto löschen" })).toBeDisabled();
    expect(mockInvoke).not.toHaveBeenCalled();
    codeAbsenden(dialog, "123456");

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/auth/login"));
    expect(mockInvoke).toHaveBeenCalledWith("delete-user-account", { body: { code: "123456", entscheidungen: {} } });
    expect(mockAuth.signOut).toHaveBeenCalled();
  });

  it("bleibt bei einem falschen Code offen und angemeldet", async () => {
    mockInvoke.mockResolvedValue(httpFehler(403));
    const dialog = await codeDialogOeffnen();
    codeAbsenden(dialog, "000000");

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("falsch oder abgelaufen");
    expect(within(dialog).getByLabelText("Code aus der E-Mail")).toHaveValue("");
    expect(mockAuth.signOut).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("verlangt nach einem anderen Fehler einen neuen Code", async () => {
    mockInvoke.mockResolvedValue(httpFehler(500));
    codeAbsenden(await codeDialogOeffnen(), "123456");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockToast).toHaveBeenLastCalledWith(expect.objectContaining({ variant: "destructive", description: expect.stringContaining("neuen Code") }));
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });

  describe("mit weiteren Mitgliedern", () => {
    const optionen = [
      { organisation_id: "org-1", organisation_name: "Testverwaltung", mitglied_id: "m-1", name: "Test Person", email: "eins@example.test" },
      { organisation_id: "org-1", organisation_name: "Testverwaltung", mitglied_id: "m-2", name: null, email: "zwei@example.test" },
      { organisation_id: "org-2", organisation_name: "Zweite", mitglied_id: "m-3", name: null, email: "drei@example.test" },
    ];

    async function waehlen(organisation: string, wahl: string) {
      const gruppe = screen.getByRole("group", { name: `Was soll mit „${organisation}“ geschehen?` });
      await userEvent.click(within(gruppe).getByRole("radio", { name: wahl }));
    }

    async function auswahlOeffnen() {
      render(<ProfileSection />);
      fireEvent.click(await screen.findByRole("button", { name: "Konto löschen" }));
      const dialog = await screen.findByRole("alertdialog");
      return within(dialog).getByRole("button", { name: "Löschen einleiten" });
    }

    it("verlangt für jede Organisation eine Wahl und schickt sie mit", async () => {
      mockRpc.mockResolvedValue({ data: optionen, error: null });
      mockInvoke.mockResolvedValue({ data: {}, error: null });
      const einleiten = await auswahlOeffnen();
      await screen.findByText("Was soll mit „Testverwaltung“ geschehen?");
      expect(einleiten).toBeDisabled();
      await waehlen("Testverwaltung", "Übertragen an zwei@example.test");
      expect(einleiten).toBeDisabled();
      await waehlen("Zweite", "Organisation mit allen Daten löschen");
      expect(screen.getByText("Alle Mitglieder verlieren sofort den Zugriff.")).toBeInTheDocument();
      await userEvent.click(einleiten);

      codeAbsenden(await screen.findByRole("dialog"), "123456");
      await waitFor(() =>
        expect(mockInvoke).toHaveBeenCalledWith("delete-user-account", {
          body: { code: "123456", entscheidungen: { "org-1": "m-2", "org-2": "loeschen" } },
        }),
      );
    });

    it("lässt ohne geladene Organisationen nichts bestätigen", async () => {
      mockRpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
      const einleiten = await auswahlOeffnen();
      expect(await screen.findByRole("alert")).toHaveTextContent("konnten nicht geladen werden");
      expect(einleiten).toBeDisabled();
    });

    it("fragt erneut, wenn sich die Mitglieder inzwischen geändert haben", async () => {
      const dialog = await codeDialogOeffnen();
      mockInvoke.mockResolvedValue(httpFehler(409));
      mockRpc.mockResolvedValue({ data: optionen, error: null });
      codeAbsenden(dialog, "123456");

      expect(await screen.findByText("Was soll mit „Testverwaltung“ geschehen?")).toBeInTheDocument();
      expect(mockAuth.signOut).not.toHaveBeenCalled();
    });
  });
});
