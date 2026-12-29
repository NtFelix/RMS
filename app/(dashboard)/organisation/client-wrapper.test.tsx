import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import OrganisationClientView from "./client-wrapper";
import { OrganisationSkeleton } from "./skeleton";
import { uebertrageInhaberschaftAction } from "@/app/organisation-actions";
import { toast } from "@/hooks/use-toast";
import type { OrganisationInvitation, OrganisationMember } from "@/lib/organisation-types";

let mockSearchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  usePathname: () => "/organisation",
}));

jest.mock("@/app/organisation-actions", () => ({
  createEinladungAction: jest.fn(),
  revokeEinladungAction: jest.fn(),
  setMitgliedRolleAction: jest.fn(),
  setMitgliedStatusAction: jest.fn(),
  removeMitgliedAction: jest.fn(),
  uebertrageInhaberschaftAction: jest.fn(),
}));

const mockReauthenticate = jest.fn();
jest.mock("@/utils/supabase/client", () => ({ createClient: () => ({ auth: { reauthenticate: mockReauthenticate } }) }));

jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

// Die Detail- und Tab-Komponenten laden eigene Daten; hier zählt nur das Layout der Seite
jest.mock("@/components/organisation/mitglied-permission-detail", () => ({
  MitgliedPermissionDetail: ({ mitgliedId, memberName, email, rolle, onTransferOwnership }: {
    mitgliedId: string; memberName: string; email: string; rolle: string;
    onTransferOwnership?: (id: string, name: string, email: string) => void;
  }) => (
    <div data-testid="member-detail" data-rolle={rolle}>
      {memberName}
      {onTransferOwnership && <button onClick={() => onTransferOwnership(mitgliedId, memberName, email)}>Zum Inhaber machen</button>}
    </div>
  ),
}));
jest.mock("@/components/organisation/organisation-policies-tab", () => ({
  OrganisationPoliciesTab: () => <div data-testid="policies-tab" />,
}));
jest.mock("@/components/organisation/organisation-audit-log-tab", () => ({
  OrganisationAuditLogTab: () => <div data-testid="audit-tab" />,
}));

const members: OrganisationMember[] = [
  { mitglied_id: "m-1", user_id: "u-1", email: "chef@example.test", first_name: "Erika", last_name: "Muster", rolle: "owner", status: "aktiv", erstellt_am: "2026-01-01T00:00:00Z" },
  { mitglied_id: "m-2", user_id: "u-2", email: "kollege@example.test", first_name: null, last_name: null, rolle: "mitarbeiter", status: "aktiv", erstellt_am: "2026-01-02T00:00:00Z" },
  { mitglied_id: "m-3", user_id: "u-3", email: "pausiert@example.test", first_name: null, last_name: null, rolle: "mitarbeiter", status: "deaktiviert", erstellt_am: "2026-01-03T00:00:00Z" },
];

const invitations: OrganisationInvitation[] = [
  { id: "i-1", organisation_id: "org-1", token: "t", email: "neu@example.test", expires_at: "2999-01-01T00:00:00Z", status: "offen", rolle: "mitarbeiter", erstellt_am: "2026-02-01T00:00:00Z" },
];

function renderView(overrides: Partial<React.ComponentProps<typeof OrganisationClientView>> = {}, userId = "u-1") {
  return render(
    <OrganisationClientView
      org={{ id: "org-1", owner_id: "u-1", ist_versteckt: false, einstellungen: null }}
      initialMembers={members}
      initialInvitations={invitations}
      initialPolicies={[]}
      initialHaeuser={[]}
      currentUser={{ id: userId } as User}
      canManage
      {...overrides}
    />,
  );
}

describe("OrganisationClientView (Double-Rail-Layout)", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
  });

  it("zeigt Ansichten und Kennzahlen in der Rail und die Mitarbeiterliste als Standardansicht", () => {
    renderView();

    expect(screen.getByRole("heading", { name: "Organisation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mitarbeiter ?4$/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Richtlinien" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audit-Log" })).toBeInTheDocument();

    expect(screen.getByText("Aktive Mitarbeiter")).toBeInTheDocument();
    expect(screen.getByText("Offene Einladungen")).toBeInTheDocument();

    // Mitglieder und offene Einladung stehen als Liste in der Rail
    expect(screen.getByRole("button", { name: /Erika Muster/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /kollege/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /neu/ })).toBeInTheDocument();
    expect(screen.getByText("Kein Mitglied ausgewählt")).toBeInTheDocument();
  });

  it("öffnet das Detail beim Auswählen und hebt die Auswahl beim erneuten Klick auf", async () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: /kollege/ }));
    expect(await screen.findByTestId("member-detail")).toHaveTextContent("kollege");

    fireEvent.click(screen.getByRole("button", { name: /kollege/ }));
    expect(screen.queryByTestId("member-detail")).not.toBeInTheDocument();
  });

  it("filtert die Liste über die Suche in der Top-Bar", () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: "Suchen" }));
    fireEvent.change(screen.getByPlaceholderText("Mitarbeiter suchen…"), { target: { value: "pausiert" } });

    expect(screen.getByRole("button", { name: /pausiert/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /kollege/ })).not.toBeInTheDocument();
  });

  it("zeigt den Einladen-Button nur mit Verwalten-Recht", () => {
    const { unmount } = renderView();
    expect(screen.getByRole("button", { name: "Mitarbeiter einladen" })).toBeInTheDocument();
    unmount();

    renderView({ canManage: false }, "u-2");
    expect(screen.queryByRole("button", { name: "Mitarbeiter einladen" })).not.toBeInTheDocument();
  });

  it("blendet das Audit-Log für normale Mitarbeiter aus und fällt bei direktem Link auf die Mitarbeiterliste zurück", () => {
    mockSearchParams = new URLSearchParams("tab=audit_log");
    renderView({ canManage: false }, "u-2");

    expect(screen.queryByRole("button", { name: "Audit-Log" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("audit-tab")).not.toBeInTheDocument();
    expect(screen.getByText("Kein Mitglied ausgewählt")).toBeInTheDocument();
  });

  it("wechselt die Ansicht über die Rail", async () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: "Richtlinien" }));
    expect(await screen.findByTestId("policies-tab")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Audit-Log" }));
    expect(await screen.findByTestId("audit-tab")).toBeInTheDocument();
  });

  it("öffnet direkt auf dem Audit-Log, wenn der Link ?tab=audit_log trägt", async () => {
    mockSearchParams = new URLSearchParams("tab=audit_log");
    renderView();

    expect(await screen.findByTestId("audit-tab")).toBeInTheDocument();
    expect(screen.queryByText("Kein Mitglied ausgewählt")).not.toBeInTheDocument();
  });

  it("zeigt den RPC-Fehler in der Mitarbeiteransicht", () => {
    renderView({ rpcError: "Timeout" });

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Mitgliederdaten konnten nicht geladen werden")).toBeInTheDocument();
    expect(within(alert).getByText("Timeout")).toBeInTheDocument();
  });
});

// Der Kennzahlen-Abschnitt steht unter der Mitarbeiterliste. Platzhalter (loading.tsx) und echte Liste haben denselben
// Abschnitt und Listen-Container mit Mindesthöhe für drei Zeilen: bei 0 bis 3 Einträgen bleibt Kennzahlen an derselben Stelle.
describe("OrganisationClientView: Inhaberschaft übertragen", () => {
  const uebertragen = uebertrageInhaberschaftAction as unknown as jest.Mock;
  const dialogOeffnen = async () => {
    fireEvent.click(screen.getByRole("button", { name: /kollege/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Zum Inhaber machen" }));
    return screen.findByRole("alertdialog");
  };
  const codeEingeben = async (dialog: HTMLElement, code = "123456") => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Code senden" }));
    fireEvent.change(await within(dialog).findByLabelText("Code aus der E-Mail"), { target: { value: code } });
    return within(dialog).getByRole("button", { name: "Übertragen" });
  };

  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    jest.clearAllMocks();
    mockReauthenticate.mockResolvedValue({ error: null });
  });

  it("nennt vorher Person und Folgen und überträgt erst mit dem Code", async () => {
    uebertragen.mockResolvedValue({ success: true });
    renderView();
    const dialog = await dialogOeffnen();

    expect(dialog).toHaveAccessibleDescription(/kollege@example\.test.*Zahlungsmethode.*endet.*Rechnungen.*Nur der neue Inhaber/);
    expect(mockReauthenticate).not.toHaveBeenCalled();

    const knopf = await codeEingeben(dialog, "12345");
    expect(mockReauthenticate).toHaveBeenCalledTimes(1);
    expect(knopf).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Code aus der E-Mail"), { target: { value: "123 456" } });
    expect(uebertragen).not.toHaveBeenCalled();
    fireEvent.click(knopf);

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(uebertragen).toHaveBeenCalledWith("m-2", "123456");
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
    // Neuer Inhaber, bisheriger Inhaber ist Administrator und kann nicht noch einmal übertragen
    expect(screen.getByRole("button", { name: /kollege ?Inhaber/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Erika Muster ?Admin/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zum Inhaber machen" })).not.toBeInTheDocument();
  });

  it("ändert nichts, wenn die Datenbank ablehnt", async () => {
    uebertragen.mockResolvedValue({ success: false, error: { message: "Abgelehnt" } });
    renderView();
    fireEvent.click(await codeEingeben(await dialogOeffnen()));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Abgelehnt", variant: "destructive" })));
    expect(screen.getByRole("button", { name: /Erika Muster ?Inhaber/ })).toBeInTheDocument();
  });

  it("bleibt bei einem falschen Code offen und erlaubt einen neuen Versuch", async () => {
    uebertragen.mockResolvedValueOnce({ success: false, codeAbgelehnt: true }).mockResolvedValueOnce({ success: true });
    renderView();
    const dialog = await dialogOeffnen();
    fireEvent.click(await codeEingeben(dialog, "000000"));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("falsch oder abgelaufen");
    const feld = within(dialog).getByLabelText("Code aus der E-Mail");
    expect(feld).toHaveValue("");
    expect(feld).toHaveFocus();
    fireEvent.change(feld, { target: { value: "123456" } });
    fireEvent.keyDown(feld, { key: "Enter" });

    await waitFor(() => expect(uebertragen).toHaveBeenLastCalledWith("m-2", "123456"));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("fragt nicht nach dem Code, wenn die E-Mail nicht gesendet wurde", async () => {
    mockReauthenticate.mockResolvedValue({ error: { message: "rate limit" } });
    renderView();
    const dialog = await dialogOeffnen();
    fireEvent.click(within(dialog).getByRole("button", { name: "Code senden" }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Code nicht gesendet" })));
    expect(within(dialog).queryByLabelText("Code aus der E-Mail")).not.toBeInTheDocument();
  });

  it.each([
    ["einem Administrator", { userId: "u-4", ownerId: "u-1", rolle: "admin" as const }],
    ["einem weiteren Mitglied mit rolle = 'owner' aus dem Altbestand", { userId: "u-4", ownerId: "u-1", rolle: "owner" as const }],
  ])("bietet %s das Übertragen nicht an", async (_fall, { userId, ownerId, rolle }) => {
    renderView({
      org: { id: "org-1", owner_id: ownerId, ist_versteckt: false, einstellungen: null },
      initialMembers: [...members, { ...members[1], mitglied_id: "m-4", user_id: "u-4", email: "weitere@example.test", rolle }],
    }, userId);
    fireEvent.click(screen.getByRole("button", { name: /kollege/ }));
    expect(await screen.findByTestId("member-detail")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zum Inhaber machen" })).not.toBeInTheDocument();
  });
});

describe("OrganisationClientView: Mitarbeiterliste in der Rail vs. Platzhalter", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
  });

  const railList = (root: ParentNode) => {
    const heading = within(root as HTMLElement).getByRole("heading", { name: "Mitarbeiter", level: 3 });
    const section = heading.closest("section") as HTMLElement;
    return { section, list: section.children[1] as HTMLElement };
  };

  const memberRows = (count: number): OrganisationMember[] =>
    Array.from({ length: count }, (_, i) => ({
      mitglied_id: `m-${i}`,
      user_id: `u-${i}`,
      email: `kollege${i}@example.test`,
      first_name: null,
      last_name: null,
      rolle: i === 0 ? "owner" : "mitarbeiter",
      status: "aktiv",
      erstellt_am: "2026-01-01T00:00:00Z",
    }));

  it.each([0, 1, 2, 3, 5])("hat bei %i Mitgliedern denselben Abschnitt und Listen-Container wie der Platzhalter", (count) => {
    const skeleton = render(<OrganisationSkeleton />);
    const expected = railList(skeleton.container);
    skeleton.unmount();

    const { container } = renderView({ initialMembers: memberRows(count), initialInvitations: [] });
    const actual = railList(container);

    expect(actual.section.className).toBe(expected.section.className);
    expect(actual.list.className).toBe(expected.list.className);
    expect(actual.list).toHaveClass("min-h-26");
    // Echte Einträge: ein Knopf je Mitglied; ohne Mitglieder der Leerhinweis. Der Platzhalter reserviert drei Zeilen.
    expect(actual.list.children).toHaveLength(Math.max(count, 1));
    expect(expected.list.children).toHaveLength(3);
  });
});
