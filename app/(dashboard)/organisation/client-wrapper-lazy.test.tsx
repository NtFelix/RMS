import React from "react";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import OrganisationClientView from "./client-wrapper";
import { RAIL_ROUTES } from "@/components/dashboard/shell/rail-routes";
import type { OrganisationInvitation, OrganisationMember, OrganisationPolicy } from "@/lib/organisation-types";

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
}));

jest.mock("@/hooks/use-toast", () => ({ toast: jest.fn() }));

// Die Detail- und Tab-Komponenten laden eigene Daten; hier zählt nur das Layout der Seite
jest.mock("@/components/organisation/mitglied-permission-detail", () => ({
  MitgliedPermissionDetail: ({ memberName }: { memberName: string }) => <div data-testid="member-detail">{memberName}</div>,
}));
jest.mock("@/components/organisation/organisation-policies-tab", () => ({
  OrganisationPoliciesTab: () => <div data-testid="policies-tab" />,
}));
jest.mock("@/components/organisation/organisation-audit-log-tab", () => ({
  OrganisationAuditLogTab: () => <div data-testid="audit-tab" />,
}));

// Zählt die Renders des Bestätigungsdialogs (echte Komponente dahinter): "gemountet" ist im DOM nicht sichtbar,
// solange der Dialog geschlossen ist
const mockConfirmDialogRender = jest.fn();
jest.mock("@/components/organisation/organisation-confirm-dialog", () => {
  const actual = jest.requireActual("@/components/organisation/organisation-confirm-dialog");
  const Actual = actual.default;
  return {
    __esModule: true,
    default: (props: React.ComponentProps<typeof Actual>) => {
      mockConfirmDialogRender();
      return <Actual {...props} />;
    },
  };
});

const members: OrganisationMember[] = [
  { mitglied_id: "m-1", user_id: "u-1", email: "chef@example.test", first_name: "Erika", last_name: "Muster", rolle: "owner", status: "aktiv", erstellt_am: "2026-01-01T00:00:00Z" },
  { mitglied_id: "m-2", user_id: "u-2", email: "kollege@example.test", first_name: null, last_name: null, rolle: "mitarbeiter", status: "aktiv", erstellt_am: "2026-01-02T00:00:00Z" },
  { mitglied_id: "m-3", user_id: "u-3", email: "pausiert@example.test", first_name: null, last_name: null, rolle: "mitarbeiter", status: "deaktiviert", erstellt_am: "2026-01-03T00:00:00Z" },
];

const invitations: OrganisationInvitation[] = [
  { id: "i-1", organisation_id: "org-1", token: "t", email: "neu@example.test", expires_at: "2999-01-01T00:00:00Z", status: "offen", rolle: "mitarbeiter", erstellt_am: "2026-02-01T00:00:00Z" },
];

const policies = Array.from({ length: 5 }, (_, i) => ({
  id: `p-${i}`,
  organisation_id: "org-1",
  name: `Richtlinie ${i}`,
  berechtigungen: { module: {}, objekte: { haeuser: [] } },
  erstellt_am: "2026-01-01T00:00:00Z",
})) as unknown as OrganisationPolicy[];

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

// Eigene Datei: Jest cached Module je Testdatei. Hat ein Tab seinen Chunk einmal geladen, zeigt next/dynamic beim
// nächsten Mal keinen Platzhalter mehr. Der Platzhalter-Test muss deshalb vor allen anderen Tab-Wechseln laufen.
describe("OrganisationClientView: lazy Tabs und Dialoge", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    mockConfirmDialogRender.mockClear();
  });

  // Chunks laden erst beim ersten Öffnen, bis dahin steht ein Platzhalter mit der Geometrie des fertigen Tabs (kein Sprung)
  it("steht in RAIL_ROUTES, damit die Rail-Spalte vom ersten Render an reserviert ist", () => {
    expect(RAIL_ROUTES).toContain("/organisation");
  });

  it("lädt die Tabs Richtlinien und Audit-Log erst beim Öffnen und zeigt solange einen Platzhalter", async () => {
    renderView({ initialPolicies: policies });
    expect(screen.queryByTestId("policies-tab")).not.toBeInTheDocument();
    expect(screen.queryByTestId("audit-tab")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Richtlinien" }));
    expect(screen.getByRole("status", { name: "Richtlinien werden geladen" })).toHaveAttribute("aria-busy", "true");
    // Die Richtlinienliste der Rail liegt im Chunk des Tabs: der Platzhalter reserviert sie mit einer Zeile je
    // Richtlinie (hier 5, mindestens 3), damit Kennzahlen darunter beim Laden nicht springt
    const policyList = screen.getByRole("heading", { name: "Richtlinien", level: 3 }).closest("section")?.children[1] as HTMLElement;
    expect(policyList).toHaveClass("min-h-26");
    expect(policyList.children).toHaveLength(5);
    expect(await screen.findByTestId("policies-tab")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Richtlinien werden geladen" })).not.toBeInTheDocument();
    // Der echte Tab bringt seine Liste selbst mit (hier gemockt ohne): der Platzhalter ist weg, nicht doppelt
    expect(screen.queryByRole("heading", { name: "Richtlinien", level: 3 })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Audit-Log" }));
    expect(screen.getByRole("status", { name: "Audit-Log wird geladen" })).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByTestId("audit-tab")).toBeInTheDocument();
  });

  it("mountet den Bestätigungsdialog erst, wenn etwas zu bestätigen ist", async () => {
    renderView();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    // Auch nach dem Leerlauf-Preload des Chunks: gerendert wird er erst bei der ersten Bestätigung
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mockConfirmDialogRender).not.toHaveBeenCalled();

    // Offene Einladung auswählen und widerrufen: der Dialog fragt nach
    fireEvent.click(screen.getByRole("button", { name: /neu/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Einladung widerrufen" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(mockConfirmDialogRender).toHaveBeenCalled();
    expect(within(dialog).getByText("Einladung widerrufen")).toBeInTheDocument();
    expect(within(dialog).getByText("neu@example.test")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
});
