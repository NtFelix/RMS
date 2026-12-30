import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import ProfileSection from "./profile-section";

const mockPush = jest.fn();
const mockToast = jest.fn();
const mockAuth = { getUser: jest.fn(), reauthenticate: jest.fn(), signOut: jest.fn(), updateUser: jest.fn() };
const mockInvoke = jest.fn();

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock("@/utils/supabase/client", () => ({ createClient: () => ({ auth: mockAuth, functions: { invoke: mockInvoke } }) }));
jest.mock("@/app/user-profile-actions", () => ({
  getUserProfileForSettings: jest.fn().mockResolvedValue({ id: "u-1", email: "person@example.test" }),
  getBillingAddress: jest.fn(),
  updateBillingAddress: jest.fn(),
}));

const httpFehler = (status: number) => ({ data: null, error: new FunctionsHttpError({ status }) });

async function codeDialogOeffnen() {
  render(<ProfileSection />);
  fireEvent.click(await screen.findByRole("button", { name: "Konto löschen" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Löschen einleiten" }));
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
    expect(mockInvoke).toHaveBeenCalledWith("delete-user-account", { body: { code: "123456" } });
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
});
