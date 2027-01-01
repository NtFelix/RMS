import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ROUTES } from "@/lib/constants";
import KontoLoeschungPage from "./page";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockToast = jest.fn();
const mockVormerkung = jest.fn();
const mockRpc = jest.fn();
const mockSignOut = jest.fn();

jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));
jest.mock("@/hooks/use-toast", () => ({ toast: (...args: unknown[]) => mockToast(...args) }));
jest.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    from: () => ({ select: () => ({ maybeSingle: mockVormerkung }) }),
    rpc: mockRpc,
    auth: { signOut: mockSignOut },
  }),
}));

const knopf = () => screen.findByRole("button", { name: "Löschung zurücknehmen" });

describe("KontoLoeschungPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockVormerkung.mockResolvedValue({ data: { loeschen_ab: "2027-01-29T12:00:00Z" }, error: null });
    mockSignOut.mockResolvedValue({ error: null });
  });
  afterEach(() => jest.restoreAllMocks());

  it("nennt das Datum und nimmt die Löschung zurück", async () => {
    mockRpc.mockResolvedValue({ data: true, error: null });
    render(<KontoLoeschungPage />);
    await userEvent.click(await knopf());

    expect(screen.getByText(/Am 29\. Januar 2027 werden Ihr Konto/)).toBeInTheDocument();
    expect(mockRpc).toHaveBeenCalledWith("kontoloeschung_zuruecknehmen");
    expect(mockRouter.replace).toHaveBeenCalledWith(ROUTES.HOME);
  });

  it.each([
    ["nach Ablauf der Frist", { data: false, error: null }, "Die Frist ist abgelaufen"],
    ["bei einem Fehler", { data: null, error: { message: "timeout" } }, "noch einmal"],
  ])("bleibt %s auf der Seite", async (_fall, antwort, text) => {
    mockRpc.mockResolvedValue(antwort);
    render(<KontoLoeschungPage />);
    await userEvent.click(await knopf());

    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", description: expect.stringContaining(text) }));
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(await knopf()).toBeEnabled();
  });

  it("schickt Konten ohne Vormerkung ins Dashboard", async () => {
    mockVormerkung.mockResolvedValue({ data: null, error: null });
    render(<KontoLoeschungPage />);

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith(ROUTES.HOME));
    expect(screen.queryByText("Ihr Konto wird gelöscht")).not.toBeInTheDocument();
  });

  it("bietet bei einem Ladefehler nur das Abmelden an", async () => {
    mockVormerkung.mockResolvedValue({ data: null, error: { message: "timeout" } });
    render(<KontoLoeschungPage />);

    expect(await screen.findByText(/konnte nicht geladen werden/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Löschung zurücknehmen" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abmelden" }));
    expect(mockRouter.push).toHaveBeenCalledWith(ROUTES.LOGIN);
  });
});
