"use client";

import { createContext, useContext, useState, useReducer, useTransition, useMemo, useRef, type Dispatch, type SetStateAction, type FormEvent } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { createClient } from "@/utils/supabase/client";
import { useTabParams } from "@/hooks/use-tab-params";
import {
  PageTopBar,
  RailNavItem,
  RailSection,
  RailStat,
  RailStats,
  SecondaryRail,
  ToolbarPrimaryButton,
  ToolbarSearch,
  useSecondaryRail,
} from "@/components/dashboard/shell";
import {
  Users,
  User as UserIcon,
  UserX,
  Shield,
  Mail,
  X,
  Plus,
  PlusCircle,
  Lock,
  AlertTriangle,
  Clock,
  PanelLeft,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createEinladungAction,
  revokeEinladungAction,
  setMitgliedRolleAction,
  setMitgliedStatusAction,
  removeMitgliedAction,
  uebertrageInhaberschaftAction
} from "@/app/organisation-actions";

import type { OrganisationPendingConfirm } from "@/components/organisation/organisation-confirm-dialog";
import { MemberPermissionsSkeleton } from "@/components/organisation/organisation-loading-skeletons";
import { LazyOnFirstOpen, usePreloadWhenIdle } from "@/components/common/lazy-on-first-open";
import { OrganisationRailList, OrganisationRailListSkeleton } from "@/components/organisation/organisation-rail-list";
import { OrganisationAuditLogSkeleton, OrganisationDetailPaneSkeleton } from "./skeleton";
import type { OrganisationMember, OrganisationInvitation, OrganisationPolicy, HausWithWohnungen } from "@/lib/organisation-types";
import type { User } from "@supabase/supabase-js";


export type Member = OrganisationMember;
export type Invitation = OrganisationInvitation;

// Nur der Tab "Mitarbeiter" ist beim ersten Aufruf sichtbar: Richtlinien und Audit-Log (die größten Teile der Seite)
// laden erst, wenn ihr Tab geöffnet wird. Die Platzhalter haben die Geometrie der fertigen Tabs (Top-Bar, Raster).
// Berechtigungsdetails und Bestätigungsdialog laden beim ersten Auswählen bzw. Bestätigen (Chunks vorher im Leerlauf).
const loadMitgliedPermissionDetail = () => import("@/components/organisation/mitglied-permission-detail");
const loadConfirmDialog = () => import("@/components/organisation/organisation-confirm-dialog");

// The policy tab portals its list into the rail slot, so the list only exists once its chunk has loaded. The fallback
// therefore reserves it with the same section and one row per policy (at least the reserve of the list), so the
// Kennzahlen below do not jump when the chunk arrives. The fallback gets no props: slot and count come via context.
const OrganisationRailSlotContext = createContext<{ slot: HTMLElement | null; policyCount: number }>({ slot: null, policyCount: 0 });

function OrganisationPoliciesTabFallback() {
  const { slot, policyCount } = useContext(OrganisationRailSlotContext);
  return (
    <>
      {slot && createPortal(<OrganisationRailListSkeleton label="Richtlinien" rows={policyCount} />, slot)}
      <OrganisationDetailPaneSkeleton label="Richtlinien werden geladen" />
    </>
  );
}

const MitgliedPermissionDetail = dynamic(
  () => loadMitgliedPermissionDetail().then((mod) => mod.MitgliedPermissionDetail),
  { loading: () => <MemberPermissionsSkeleton /> },
);
const OrganisationPoliciesTab = dynamic(
  () => import("@/components/organisation/organisation-policies-tab").then((mod) => mod.OrganisationPoliciesTab),
  { loading: () => <OrganisationPoliciesTabFallback /> },
);
const OrganisationAuditLogTab = dynamic(
  () => import("@/components/organisation/organisation-audit-log-tab").then((mod) => mod.OrganisationAuditLogTab),
  { loading: () => <OrganisationAuditLogSkeleton /> },
);
const OrganisationConfirmDialog = dynamic(() => loadConfirmDialog(), { ssr: false });

interface OrganisationClientViewProps {
  org: {
    id: string;
    owner_id: string;
    ist_versteckt: boolean;
    einstellungen: Record<string, unknown> | null;
    mcp_zugriff_aktiviert?: boolean;
  };
  initialMembers: OrganisationMember[];
  initialInvitations: OrganisationInvitation[];
  initialPolicies: OrganisationPolicy[];
  initialHaeuser: HausWithWohnungen[];
  currentUser: User;
  canManage?: boolean;
  rpcError?: string | null;
}

type UiState = {
  searchQuery: string;
  inviteEmail: string;
  inviteRole: "admin" | "mitarbeiter";
  selectedMemberId: string | null;
  pendingConfirm: OrganisationPendingConfirm | null;
};

type UiAction =
  | { type: 'SET_SEARCH_QUERY'; payload: string }
  | { type: 'SET_INVITE_EMAIL'; payload: string }
  | { type: 'SET_INVITE_ROLE'; payload: "admin" | "mitarbeiter" }
  | { type: 'SET_SELECTED_MEMBER'; payload: string | null }
  | { type: 'SET_PENDING_CONFIRM'; payload: UiState['pendingConfirm'] }
  | { type: 'CLEAR_INVITE_EMAIL' }
  | { type: 'RESET_FILTERS' };

const initialUiState: UiState = {
  searchQuery: "",
  inviteEmail: "",
  inviteRole: "mitarbeiter",
  selectedMemberId: null,
  pendingConfirm: null,
};

function uiReducer(state: UiState, action: UiAction): UiState {
  switch (action.type) {
    case 'SET_SEARCH_QUERY':
      return { ...state, searchQuery: action.payload };
    case 'SET_INVITE_EMAIL':
      return { ...state, inviteEmail: action.payload };
    case 'SET_INVITE_ROLE':
      return { ...state, inviteRole: action.payload };
    case 'SET_SELECTED_MEMBER':
      return { ...state, selectedMemberId: action.payload };
    case 'SET_PENDING_CONFIRM':
      return { ...state, pendingConfirm: action.payload };
    case 'CLEAR_INVITE_EMAIL':
      return { ...state, inviteEmail: "" };
    case 'RESET_FILTERS':
      return { ...state, searchQuery: "", selectedMemberId: null };
    default:
      return state;
  }
}

type UnifiedMember = {
  id: string;
  type: 'member' | 'invitation';
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'mitarbeiter';
  status: 'aktiv' | 'eingeladen' | 'deaktiviert';
  isExpiredInvitation?: boolean;
  member: OrganisationMember;
  invitation: OrganisationInvitation;
};

const MEMBER_STATUS_ICON = { aktiv: UserIcon, eingeladen: Mail, deaktiviert: UserX } as const;
const MEMBER_STATUS_LABEL = { aktiv: "Aktiv", eingeladen: "Eingeladen", deaktiviert: "Deaktiviert" } as const;
// Normal employees carry no label in the rail: the role is only called out where it differs
const MEMBER_ROLE_RAIL_LABEL = { owner: "Inhaber", admin: "Admin", mitarbeiter: undefined } as const;
const MEMBER_ROLE_ORDER = { owner: 0, admin: 1, mitarbeiter: 2 } as const;
const MEMBER_STATUS_ORDER = { aktiv: 0, eingeladen: 1, deaktiviert: 2 } as const;
const inviteDateFormatter = new Intl.DateTimeFormat("de-DE");

function InviteMemberDialog({
  inviteEmail,
  inviteRole,
  isInviting,
  onInviteEmailChange,
  onInviteRoleChange,
  onInvite,
}: {
  inviteEmail: string;
  inviteRole: "admin" | "mitarbeiter";
  isInviting: boolean;
  onInviteEmailChange: (val: string) => void;
  onInviteRoleChange: (val: "admin" | "mitarbeiter") => void;
  onInvite: (e: FormEvent, onSuccess?: () => void) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <ToolbarPrimaryButton icon={Plus} aria-label="Mitarbeiter einladen">
          Einladen
        </ToolbarPrimaryButton>
      </DialogTrigger>
      <DialogContent size="sm" className="rounded-[2rem]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">Mitarbeiter einladen</DialogTitle>
          <DialogDescription className="text-xs">
            Senden Sie eine Einladung per E-Mail, um neue Teammitglieder hinzuzufügen.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => onInvite(e, () => setOpen(false))} className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="email-input">E-Mail-Adresse</label>
            <Input
              id="email-input"
              type="email"
              placeholder="z.B. mitarbeiter@firma.de"
              value={inviteEmail}
              onChange={(e) => onInviteEmailChange(e.target.value)}
              className="rounded-xl border-zinc-200/85 dark:border-zinc-800/85 h-10"
              required
              disabled={isInviting}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-xs font-semibold uppercase text-muted-foreground" htmlFor="role-select">Rolle</label>
            <Select
              value={inviteRole}
              onValueChange={(val) => onInviteRoleChange(val as "admin" | "mitarbeiter")}
              disabled={isInviting}
            >
              <SelectTrigger id="role-select" className="rounded-xl h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="mitarbeiter">Mitarbeiter</SelectItem>
                <SelectItem value="admin">Administrator</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter className="mt-2">
            <Button
              type="submit"
              className="w-full h-10 rounded-xl bg-primary hover:bg-primary/95 text-white flex items-center justify-center gap-2 font-medium"
              disabled={isInviting || !inviteEmail}
            >
              {isInviting ? (
                <><Clock className="size-4 animate-spin" /><span>Wird eingeladen...</span></>
              ) : (
                <><PlusCircle className="size-4" /><span>Einladung senden</span></>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OrganisationMembersTab({
  railSlot,
  rpcError,
  searchQuery,
  inviteEmail,
  inviteRole,
  members,
  invitations,
  expiredInvitationIds,
  hasVerwaltenPermission,
  isPending,
  isInviting,
  currentUserId,
  selectedMemberId,
  onSelectMember,
  onSearchChange,
  onInviteEmailChange,
  onInviteRoleChange,
  onInvite,
  onRevoke,
  onRoleChange,
  onStatusChange,
  onRemove,
  onTransferOwnership
}: {
  /** Container in the secondary rail that receives the member list; `null` while the rail is not mounted yet. */
  railSlot: HTMLElement | null;
  rpcError: string | null;
  searchQuery: string;
  inviteEmail: string;
  inviteRole: "admin" | "mitarbeiter";
  members: OrganisationMember[];
  invitations: OrganisationInvitation[];
  expiredInvitationIds: Set<string>;
  hasVerwaltenPermission: boolean;
  isPending: boolean;
  isInviting: boolean;
  currentUserId?: string;
  selectedMemberId: string | null;
  onSelectMember: (id: string | null) => void;
  onSearchChange: (val: string) => void;
  onInviteEmailChange: (val: string) => void;
  onInviteRoleChange: (val: "admin" | "mitarbeiter") => void;
  onInvite: (e: FormEvent, onSuccess?: () => void) => void;
  onRevoke: (id: string, email: string) => void;
  onRoleChange: (memberId: string, name: string, newRole: string) => void;
  onStatusChange: (memberId: string, name: string, newStatus: string) => void;
  onRemove: (memberId: string, name: string) => void;
  onTransferOwnership?: (memberId: string, name: string, email: string) => void;
}) {
  const { setDrawerOpen } = useSecondaryRail();

  // Unified list of members and invitations
  const unifiedMembers = useMemo(() => {
    const list: UnifiedMember[] = [];

    // Add members
    members.forEach(m => {
      const fullName = m.first_name || m.last_name
        ? `${m.first_name || ""} ${m.last_name || ""}`.trim()
        : m.email.split('@')[0];
      list.push({
        id: m.mitglied_id,
        type: 'member',
        name: fullName,
        email: m.email,
        role: m.rolle,
        status: m.status === 'aktiv' ? 'aktiv' : 'deaktiviert',
        member: m,
        invitation: null as unknown as OrganisationInvitation,
      });
    });

    // Add open/pending invitations
    invitations.forEach(inv => {
      if (inv.status === 'offen') {
        const isExpired = expiredInvitationIds.has(inv.id);
        list.push({
          id: inv.id,
          type: 'invitation',
          name: inv.email.split('@')[0],
          email: inv.email,
          role: inv.rolle,
          status: isExpired ? 'deaktiviert' : 'eingeladen',
          isExpiredInvitation: isExpired,
          member: null as unknown as OrganisationMember,
          invitation: inv,
        });
      }
    });

    // Sort: owners -> admins -> mitarbeiter
    list.sort((a, b) => {
      if (MEMBER_ROLE_ORDER[a.role] !== MEMBER_ROLE_ORDER[b.role]) {
        return MEMBER_ROLE_ORDER[a.role] - MEMBER_ROLE_ORDER[b.role];
      }
      if (MEMBER_STATUS_ORDER[a.status] !== MEMBER_STATUS_ORDER[b.status]) {
        return MEMBER_STATUS_ORDER[a.status] - MEMBER_STATUS_ORDER[b.status];
      }
      return a.name.localeCompare(b.name);
    });

    return list;
  }, [members, invitations, expiredInvitationIds]);

  // Filter list by search query
  const filteredUnifiedMembers = useMemo(() => {
    if (!searchQuery) return unifiedMembers;
    const query = searchQuery.toLowerCase();
    return unifiedMembers.filter(item => 
      item.name.toLowerCase().includes(query) || 
      item.email.toLowerCase().includes(query)
    );
  }, [unifiedMembers, searchQuery]);

  // Find currently selected item (could be member or invitation)
  const selectedItem = useMemo(() => {
    return unifiedMembers.find(item => item.id === selectedMemberId) || null;
  }, [unifiedMembers, selectedMemberId]);

  const memberList = (
    <RailSection label="Mitarbeiter">
      <OrganisationRailList>
        {filteredUnifiedMembers.length === 0 ? (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">Keine Mitglieder gefunden.</p>
        ) : (
          filteredUnifiedMembers.map((item) => {
            const statusLabel = item.isExpiredInvitation ? "Einladung abgelaufen" : MEMBER_STATUS_LABEL[item.status];
            return (
              <RailNavItem
                key={item.id}
                icon={MEMBER_STATUS_ICON[item.status]}
                label={item.name}
                count={MEMBER_ROLE_RAIL_LABEL[item.role]}
                title={`${item.name} (${item.email}) · ${statusLabel}`}
                active={selectedMemberId === item.id}
                onClick={() => onSelectMember(selectedMemberId === item.id ? null : item.id)}
              />
            );
          })
        )}
      </OrganisationRailList>
    </RailSection>
  );

  return (
    <>
      {railSlot && createPortal(memberList, railSlot)}

      <PageTopBar
        breadcrumbs={[{ label: "Organisation" }, { label: "Mitarbeiter" }]}
        tools={
          <ToolbarSearch
            placeholder="Mitarbeiter suchen…"
            value={searchQuery}
            onChange={onSearchChange}
          />
        }
        actions={
          hasVerwaltenPermission && (
            <InviteMemberDialog
              inviteEmail={inviteEmail}
              inviteRole={inviteRole}
              isInviting={isInviting}
              onInviteEmailChange={onInviteEmailChange}
              onInviteRoleChange={onInviteRoleChange}
              onInvite={onInvite}
            />
          )
        }
      />

      <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
        {/* Inline RPC error banner */}
        {rpcError && (
          <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-900/20 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            <AlertTriangle className="size-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Mitgliederdaten konnten nicht geladen werden</p>
              <p className="text-xs mt-0.5 opacity-75">{rpcError}</p>
            </div>
          </div>
        )}

        {selectedItem ? (
          selectedItem.type === 'member' ? (
            <MitgliedPermissionDetail
              mitgliedId={selectedItem.id}
              rolle={selectedItem.role}
              status={selectedItem.status}
              memberName={selectedItem.name}
              email={selectedItem.email}
              hasVerwaltenPermission={hasVerwaltenPermission}
              currentUserId={currentUserId}
              selectedMemberUserId={selectedItem.member.user_id}
              onRoleChange={onRoleChange}
              onStatusChange={onStatusChange}
              onRemove={onRemove}
              onTransferOwnership={onTransferOwnership}
              isPending={isPending}
            />
          ) : (
            /* Invitation Detail Panel */
            <div className="flex flex-col gap-6">
              {/* Header */}
              <div className="flex flex-col gap-3 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-800 dark:text-zinc-200 truncate">
                    {selectedItem.email}
                  </h2>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="rounded-full font-medium text-[11px] px-2.5 py-0.5 bg-zinc-500/10 text-zinc-700 border-zinc-200 dark:bg-zinc-500/20 dark:text-zinc-400 dark:border-zinc-800">
                      {selectedItem.role === 'admin' ? 'Admin' : 'Mitarbeiter'}
                    </Badge>
                    <Badge variant="outline" className={cn("rounded-full font-medium text-[11px] px-2.5 py-0.5", 
                      selectedItem.isExpiredInvitation 
                        ? "bg-red-500/10 text-red-700 border-red-200 dark:bg-red-500/20 dark:text-red-400 dark:border-red-800"
                        : "bg-orange-500/10 text-orange-700 border-orange-200 dark:bg-orange-500/20 dark:text-orange-400 dark:border-orange-800"
                    )}>
                      {selectedItem.isExpiredInvitation ? 'Einladung abgelaufen' : 'Eingeladen'}
                    </Badge>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground" suppressHydrationWarning>
                  Eingeladen am {inviteDateFormatter.format(new Date(selectedItem.invitation.erstellt_am))} · Ablaufdatum: {inviteDateFormatter.format(new Date(selectedItem.invitation.expires_at))}
                </p>
              </div>

              {/* Centered Message Card */}
              <div className="flex flex-col items-center justify-center p-12 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-[2rem] bg-zinc-50/50 dark:bg-zinc-900/30 text-center gap-4 min-h-[250px]">
                <div className="bg-orange-500/10 text-orange-500 p-4 rounded-full">
                  <Mail className="size-8 animate-pulse" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-bold text-lg text-zinc-800 dark:text-zinc-200">Einladung ausstehend</h3>
                  <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
                    Dieser Benutzer wurde per E-Mail eingeladen. Detaillierte Berechtigungen und Overrides können angepasst werden, sobald er die Einladung angenommen hat.
                  </p>
                </div>
              </div>

              {/* Revoke Invitation card */}
              {hasVerwaltenPermission && (
                <Card className="rounded-[2rem] border border-zinc-200/50 dark:border-zinc-800/50 shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-lg">Einladung verwalten</CardTitle>
                    <CardDescription className="text-xs">
                      Sie können diese ausstehende Einladung widerrufen. Der eingeladene Benutzer kann der Organisation dann nicht mehr beitreten.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <Button
                      variant="destructive"
                      className="rounded-xl h-10 font-semibold px-4 flex items-center gap-2"
                      onClick={() => onRevoke(selectedItem.id, selectedItem.email)}
                      disabled={isPending}
                    >
                      <X className="size-4" />
                      <span>Einladung widerrufen</span>
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )
        ) : (
          /* Empty state */
          <Card className="rounded-[2rem] border border-dashed border-zinc-200 dark:border-zinc-800 shadow-xs p-12 text-center text-zinc-500 flex-1 flex flex-col items-center justify-center gap-4">
            <div className="bg-zinc-100 dark:bg-zinc-900 p-4 rounded-full text-zinc-400 dark:text-zinc-600">
              <Users className="size-10" />
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-lg text-zinc-800 dark:text-zinc-200">Kein Mitglied ausgewählt</h3>
              <p className="text-sm text-muted-foreground max-w-xs mx-auto">
                Wählen Sie ein Mitglied oder eine Einladung aus der Liste aus, um Berechtigungen anzuzeigen oder Einstellungen zu verwalten.
              </p>
            </div>
            {/* Below lg the list lives in the rail drawer */}
            <Button variant="outline" className="rounded-xl lg:hidden" onClick={() => setDrawerOpen(true)}>
              <PanelLeft className="size-4" aria-hidden="true" />
              Mitarbeiter anzeigen
            </Button>
          </Card>
        )}
      </div>
    </>
  );
}

function useOrganisationActions({
  currentUserId,
  uiState,
  dispatch,
  setMembers,
  setInvitations,
  startInviteTransition,
  startActionTransition,
  toast: showToast
}: {
  currentUserId?: string;
  uiState: UiState;
  dispatch: Dispatch<UiAction>;
  setMembers: Dispatch<SetStateAction<OrganisationMember[]>>;
  setInvitations: Dispatch<SetStateAction<OrganisationInvitation[]>>;
  startInviteTransition: (callback: () => void) => void;
  startActionTransition: (callback: () => void) => void;
  toast: typeof toast;
}) {
  const handleInvite = (e: FormEvent, onSuccess?: () => void) => {
    e.preventDefault();
    if (!uiState.inviteEmail) return;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(uiState.inviteEmail)) {
      showToast({
        title: "Ungültige E-Mail-Adresse",
        description: "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
        variant: "destructive"
      });
      return;
    }

    startInviteTransition(async () => {
      const res = await createEinladungAction(uiState.inviteEmail, uiState.inviteRole);
      if (res.success) {
        const emailOk = res.email?.sent;
        showToast({
          title: emailOk ? "Einladung gesendet" : "Einladung erstellt",
          description: emailOk
            ? `Die Einladung für ${uiState.inviteEmail} wurde versendet.`
            : `Die Einladung für ${uiState.inviteEmail} wurde erstellt, aber die E-Mail konnte nicht versendet werden${res.email?.error ? ` (${res.email.error})` : ''}.`,
          variant: emailOk ? "success" : "default"
        });
        dispatch({ type: 'CLEAR_INVITE_EMAIL' });
        if (res.data) {
          setInvitations(prev => [res.data, ...prev]);
        }
        onSuccess?.();
      } else {
        showToast({
          title: "Einladung fehlgeschlagen",
          description: res.error?.message || "Ein Fehler ist aufgetreten.",
          variant: "destructive"
        });
      }
    });
  };

  const handleRevoke = (id: string, email: string) => {
    dispatch({
      type: 'SET_PENDING_CONFIRM',
      payload: { type: 'revoke', invitationId: id, memberName: email }
    });
  };

  const confirmRevoke = () => {
    if (!uiState.pendingConfirm?.invitationId) return;
    const { invitationId } = uiState.pendingConfirm;

    startActionTransition(async () => {
      const res = await revokeEinladungAction(invitationId);
      if (res.success) {
        showToast({ title: "Einladung widerrufen", description: "Die Einladung wurde erfolgreich widerrufen.", variant: "success" });
        setInvitations(prev => prev.filter(i => i.id !== invitationId));
      } else {
        showToast({ title: "Fehler", description: res.error?.message || "Die Einladung konnte nicht widerrufen werden.", variant: "destructive" });
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: null });
    });
  };

  const handleRoleChange = (memberId: string, name: string, newRole: string) => {
    dispatch({
      type: 'SET_PENDING_CONFIRM',
      payload: { type: 'role', memberId, value: newRole, memberName: name }
    });
  };

  const confirmRoleChange = () => {
    if (!uiState.pendingConfirm?.memberId || !uiState.pendingConfirm?.value) return;
    const { memberId, value: newRole, memberName } = uiState.pendingConfirm;

    startActionTransition(async () => {
      const res = await setMitgliedRolleAction(memberId, newRole);
      if (res.success) {
        showToast({
          title: "Rolle aktualisiert",
          description: `Die Rolle von ${memberName} wurde auf ${
            newRole === 'owner' ? 'Inhaber' : newRole === 'admin' ? 'Administrator' : 'Mitarbeiter'
          } geändert.`,
          variant: "success"
        });
        setMembers(prev => prev.map(m => m.mitglied_id === memberId ? { ...m, rolle: newRole as OrganisationMember['rolle'] } : m));
      } else {
        showToast({ title: "Fehler beim Ändern der Rolle", description: res.error?.message || "Die Rolle konnte nicht geändert werden.", variant: "destructive" });
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: null });
    });
  };

  const handleStatusChange = (memberId: string, name: string, newStatus: string) => {
    dispatch({
      type: 'SET_PENDING_CONFIRM',
      payload: { type: 'status', memberId, value: newStatus, memberName: name }
    });
  };

  const confirmStatusChange = () => {
    if (!uiState.pendingConfirm?.memberId || !uiState.pendingConfirm?.value) return;
    const { memberId, value: newStatus, memberName } = uiState.pendingConfirm;

    startActionTransition(async () => {
      const res = await setMitgliedStatusAction(memberId, newStatus);
      if (res.success) {
        showToast({
          title: "Status aktualisiert",
          description: `Der Status von ${memberName} wurde auf ${
            newStatus === 'aktiv' ? 'Aktiv' : 'Deaktiviert'
          } geändert.`,
          variant: "success"
        });
        setMembers(prev => prev.map(m => m.mitglied_id === memberId ? { ...m, status: newStatus as OrganisationMember['status'] } : m));
      } else {
        showToast({ title: "Fehler beim Ändern des Status", description: res.error?.message || "Der Status konnte nicht geändert werden.", variant: "destructive" });
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: null });
    });
  };

  const handleRemove = (memberId: string, name: string) => {
    dispatch({
      type: 'SET_PENDING_CONFIRM',
      payload: { type: 'delete', memberId, memberName: name }
    });
  };

  const confirmRemove = () => {
    if (!uiState.pendingConfirm?.memberId) return;
    const { memberId, memberName } = uiState.pendingConfirm;

    startActionTransition(async () => {
      const res = await removeMitgliedAction(memberId);
      if (res.success) {
        showToast({ title: "Mitarbeiter entfernt", description: `${memberName} wurde aus der Organisation entfernt.`, variant: "success" });
        setMembers(prev => prev.filter(m => m.mitglied_id !== memberId));
      } else {
        showToast({ title: "Fehler beim Entfernen", description: res.error?.message || "Der Mitarbeiter konnte nicht entfernt werden.", variant: "destructive" });
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: null });
    });
  };

  const handleTransferOwnership = (memberId: string, name: string, email: string) => {
    dispatch({
      type: 'SET_PENDING_CONFIRM',
      payload: { type: 'transfer', memberId, memberName: name, memberEmail: email }
    });
  };

  const sendTransferCode = () => {
    const { pendingConfirm } = uiState;
    startActionTransition(async () => {
      const { error } = await createClient().auth.reauthenticate();
      if (error) {
        showToast({ title: "Code nicht gesendet", description: "Bitte versuchen Sie es in einer Minute noch einmal.", variant: "destructive" });
        return;
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: pendingConfirm && { ...pendingConfirm, codeGesendet: true } });
    });
  };

  const confirmTransferOwnership = () => {
    const { pendingConfirm } = uiState;
    if (!pendingConfirm?.memberId) return;
    if (!pendingConfirm.codeGesendet) {
      sendTransferCode();
      return;
    }
    const { memberId, memberName, code = "" } = pendingConfirm;

    startActionTransition(async () => {
      const res = await uebertrageInhaberschaftAction(memberId, code);
      if (res.codeAbgelehnt) {
        dispatch({ type: 'SET_PENDING_CONFIRM', payload: { ...pendingConfirm, code: "", codeAbgelehnt: true } });
        return;
      }
      if (res.success) {
        showToast({ title: "Inhaberschaft übertragen", description: `${memberName} ist jetzt Inhaber. Sie sind weiterhin Administrator.`, variant: "success" });
        setMembers(prev => prev.map(m => {
          if (m.mitglied_id === memberId) return { ...m, rolle: 'owner' };
          return m.user_id === currentUserId ? { ...m, rolle: 'admin' } : m;
        }));
      } else {
        showToast({ title: "Inhaberschaft nicht übertragen", description: res.error?.message || "Die Inhaberschaft konnte nicht übertragen werden.", variant: "destructive" });
      }
      dispatch({ type: 'SET_PENDING_CONFIRM', payload: null });
    });
  };

  return {
    handleInvite,
    handleRevoke,
    handleRoleChange,
    handleStatusChange,
    handleRemove,
    handleTransferOwnership,
    confirmRevoke,
    confirmRoleChange,
    confirmStatusChange,
    confirmRemove,
    confirmTransferOwnership
  };
}

const VALID_ORGANISATION_TABS = ["members", "policies", "audit_log"] as const;
type OrganisationTab = (typeof VALID_ORGANISATION_TABS)[number];

export default function OrganisationClientView({
  org,
  initialMembers,
  initialInvitations,
  initialPolicies,
  initialHaeuser,
  currentUser,
  canManage = false,
  rpcError = null
}: OrganisationClientViewProps) {
  const [currentTab, setCurrentTab] = useTabParams<OrganisationTab>("members", VALID_ORGANISATION_TABS);
  usePreloadWhenIdle([loadMitgliedPermissionDetail, loadConfirmDialog]);
  const [uiState, dispatch] = useReducer(uiReducer, initialUiState);
  const [members, setMembers] = useState<OrganisationMember[]>(initialMembers);
  const [invitations, setInvitations] = useState<OrganisationInvitation[]>(initialInvitations);
  // Host of the tab-specific list (members, policies) inside the secondary rail. The tabs portal their list into it,
  // so the rail with the views stays mounted (and keeps keyboard focus) when switching tabs.
  const [railSlot, setRailSlot] = useState<HTMLElement | null>(null);
  // Pass initial props directly — stable references from server component
  const expiryThreshold = useRef(Date.now());
  const expiredInvitationIds = useMemo(() => {
    const expired = new Set<string>();
    invitations.forEach(invite => {
      if (new Date(invite.expires_at).getTime() < expiryThreshold.current) {
        expired.add(invite.id);
      }
    });
    return expired;
  }, [invitations]);

  const [isInviting, startInviteTransition] = useTransition();
  const [isPending, startActionTransition] = useTransition();

  const isUserOwner = useMemo(() => {
    return members.some(m => m.user_id === currentUser?.id && m.rolle === 'owner');
  }, [members, currentUser]);

  const hasVerwaltenPermission = canManage || isUserOwner;

  const isOwnerOrAdmin = useMemo(() => {
    return members.some(
      m => m.user_id === currentUser?.id && 
           m.status === 'aktiv' && 
           (m.rolle === 'owner' || m.rolle === 'admin')
    );
  }, [members, currentUser]);

  // The audit log is only open to owners and admins; a link to it for anyone else lands on the member list
  const activeTab: OrganisationTab = currentTab === "audit_log" && !isOwnerOrAdmin ? "members" : currentTab;

  const {
    handleInvite,
    handleRevoke,
    handleRoleChange,
    handleStatusChange,
    handleRemove,
    handleTransferOwnership,
    confirmRevoke,
    confirmRoleChange,
    confirmStatusChange,
    confirmRemove,
    confirmTransferOwnership
  } = useOrganisationActions({
    currentUserId: currentUser?.id,
    uiState,
    dispatch,
    setMembers,
    setInvitations,
    startInviteTransition,
    startActionTransition,
    toast
  });

  // Key figures shown in the rail
  const stats = useMemo(() => {
    const active = members.filter(m => m.status === 'aktiv').length;
    const admins = members.filter(m => m.rolle === 'admin' || m.rolle === 'owner').length;
    const pendingInvites = invitations.filter(i => i.status === 'offen').length;
    const ownerName = members.find(m => m.rolle === 'owner')?.email || "Unbekannt";

    return { active, admins, pendingInvites, ownerName };
  }, [members, invitations]);

  const railSlotValue = useMemo(() => ({ slot: railSlot, policyCount: initialPolicies.length }), [railSlot, initialPolicies.length]);

  return (
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="Organisation">
        <RailSection label="Ansichten">
          <RailNavItem
            icon={Users}
            label="Mitarbeiter"
            count={members.length + stats.pendingInvites}
            active={activeTab === "members"}
            onClick={() => setCurrentTab("members")}
          />
          <RailNavItem
            icon={Shield}
            label="Richtlinien"
            active={activeTab === "policies"}
            onClick={() => setCurrentTab("policies")}
          />
          {isOwnerOrAdmin && (
            <RailNavItem
              icon={Clock}
              label="Audit-Log"
              active={activeTab === "audit_log"}
              onClick={() => setCurrentTab("audit_log")}
            />
          )}
        </RailSection>

        {/* The active tab fills its list (members, policies) in here */}
        <div ref={setRailSlot} className="contents" />

        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat label="Aktive Mitarbeiter" value={stats.active} icon={<Users />} />
            <RailStat label="Admins / Inhaber" value={stats.admins} icon={<Shield />} />
            <RailStat label="Offene Einladungen" value={stats.pendingInvites} icon={<Mail />} />
            <RailStat
              label="Inhaber"
              value={<span className="block max-w-28 truncate" title={stats.ownerName}>{stats.ownerName.split('@')[0]}</span>}
              icon={<Lock />}
            />
          </RailStats>
        </RailSection>
      </SecondaryRail>

      {activeTab === "members" && (
        <OrganisationMembersTab
          railSlot={railSlot}
          rpcError={rpcError}
          searchQuery={uiState.searchQuery}
          inviteEmail={uiState.inviteEmail}
          inviteRole={uiState.inviteRole}
          members={members}
          invitations={invitations}
          expiredInvitationIds={expiredInvitationIds}
          hasVerwaltenPermission={hasVerwaltenPermission}
          isPending={isPending}
          isInviting={isInviting}
          currentUserId={currentUser?.id}
          selectedMemberId={uiState.selectedMemberId}
          onSelectMember={(id) => dispatch({ type: 'SET_SELECTED_MEMBER', payload: id })}
          onSearchChange={(val) => dispatch({ type: 'SET_SEARCH_QUERY', payload: val })}
          onInviteEmailChange={(val) => dispatch({ type: 'SET_INVITE_EMAIL', payload: val })}
          onInviteRoleChange={(val) => dispatch({ type: 'SET_INVITE_ROLE', payload: val })}
          onInvite={handleInvite}
          onRevoke={handleRevoke}
          onRoleChange={handleRoleChange}
          onStatusChange={handleStatusChange}
          onRemove={handleRemove}
          // Die Rolle allein genügt nicht: aus dem Altbestand kann es weitere Mitglieder mit rolle = 'owner' geben.
          onTransferOwnership={isUserOwner && org.owner_id === currentUser?.id ? handleTransferOwnership : undefined}
        />
      )}

      {activeTab === "policies" && (
        <OrganisationRailSlotContext.Provider value={railSlotValue}>
          <OrganisationPoliciesTab
            railSlot={railSlot}
            hasVerwaltenPermission={hasVerwaltenPermission}
            initialPolicies={initialPolicies}
            initialHaeuser={initialHaeuser}
          />
        </OrganisationRailSlotContext.Provider>
      )}

      {activeTab === "audit_log" && <OrganisationAuditLogTab />}

      <LazyOnFirstOpen open={uiState.pendingConfirm !== null}>
        <OrganisationConfirmDialog
          pendingConfirm={uiState.pendingConfirm}
          onCodeChange={(code) => dispatch({ type: 'SET_PENDING_CONFIRM', payload: uiState.pendingConfirm && { ...uiState.pendingConfirm, code } })}
          isPending={isPending}
          onConfirm={() => {
            if (uiState.pendingConfirm?.type === 'revoke') confirmRevoke();
            if (uiState.pendingConfirm?.type === 'role') confirmRoleChange();
            if (uiState.pendingConfirm?.type === 'status') confirmStatusChange();
            if (uiState.pendingConfirm?.type === 'delete') confirmRemove();
            if (uiState.pendingConfirm?.type === 'transfer') confirmTransferOwnership();
          }}
          onClose={() => dispatch({ type: 'SET_PENDING_CONFIRM', payload: null })}
        />
      </LazyOnFirstOpen>
    </div>
  );
}
