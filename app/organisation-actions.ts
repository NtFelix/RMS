"use server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ensureAuth } from "@/lib/auth-utils";
import { revalidatePath } from "next/cache";
import { hasPermission } from "@/lib/permissions";
import { withLogging } from "@/lib/logging-middleware";
import { sendEinladungEmail } from "@/lib/email/sendEinladungEmail";
import { cookies, headers } from "next/headers";
import { safeRpcCall } from "@/lib/error-handling";
import { logger } from "@/utils/logger";
import { posthogLogger } from "@/lib/posthog-logger";
import { sanitizeOrgId } from "@/lib/supabase-env";



/**
 * Invites a new member to the current organization.
 */
export const createEinladungAction = withLogging(
  'createEinladung',
  async (
    email: string,
    rolle: string
  ): Promise<{ success: boolean; data?: any; error?: { message: string }; email?: { sent: boolean; error?: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: { message: "Ungültige E-Mail-Adresse." } };
    }

    if (rolle !== 'admin' && rolle !== 'mitarbeiter') {
      return { success: false, error: { message: "Ungültige Rolle." } };
    }

    const { data, error } = await supabase.rpc('create_einladung', {
      p_email: email,
      p_rolle: rolle,
      p_policy_ids: null
    });

    if (error) {
      return { success: false, error: { message: error.message } };
    }

    // Send invitation email (fire-and-forget — DB invite is already the source of truth).
    let emailResult: { sent: boolean; error?: string } = { sent: false };
    if (data?.token) {
      try {
        let orgName = 'Mietevo';
        if (data?.organisation_id) {
          const { data: org } = await supabase
            .from('Organisation')
            .select('einstellungen')
            .eq('id', data.organisation_id)
            .single();
          orgName = (org?.einstellungen as { name?: string } | null)?.name ?? 'Mietevo';
        }

        const einladerName = user.email ?? 'Ein Administrator';

        const headerStore = await headers();
        const origin =
          headerStore.get('Origin') ??
          (() => {
            const host = headerStore.get('X-Forwarded-Host') ?? headerStore.get('Host');
            if (!host) return undefined;
            const proto =
              headerStore.get('X-Forwarded-Proto') ??
              (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
            return `${proto}://${host}`;
          })() ?? undefined;
        emailResult = await sendEinladungEmail({
          toEmail: email,
          einladerName,
          organisationsName: orgName,
          rolle: rolle as 'admin' | 'mitarbeiter',
          token: data.token,
          appUrl: origin,
        });
      } catch (emailError: unknown) {
        const msg = emailError instanceof Error ? emailError.message : String(emailError);
        console.error("[createEinladungAction] Email sending failed:", msg);
        emailResult = { sent: false, error: `E-Mail-Versand fehlgeschlagen: ${msg}` };
      }
    }

    revalidatePath('/organisation');
    return { success: true, data, email: emailResult };
  }
);

/**
 * Revokes an open invitation.
 */
export const revokeEinladungAction = withLogging(
  'revokeEinladung',
  async (
    einladungId: string
  ): Promise<{ success: boolean; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    const { error } = await supabase.rpc('revoke_einladung', {
      p_einladung_id: einladungId
    });

    if (error) {
      return { success: false, error: { message: error.message } };
    }

    revalidatePath('/organisation');
    return { success: true };
  }
);

/**
 * Changes a member's role.
 */
export const setMitgliedRolleAction = withLogging(
  'setMitgliedRolle',
  async (
    mitgliedId: string,
    rolle: string
  ): Promise<{ success: boolean; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    if (rolle !== 'admin' && rolle !== 'mitarbeiter') {
      return { success: false, error: { message: "Ungültige Rolle." } };
    }

    const { error } = await supabase.rpc('set_mitglied_rolle', {
      p_mitglied_id: mitgliedId,
      p_rolle: rolle
    });

    if (error) {
      return { success: false, error: { message: error.message } };
    }

    revalidatePath('/organisation');
    return { success: true };
  }
);

/**
 * Überträgt die Inhaberschaft der aktiven Organisation; der bisherige Inhaber wird Administrator. Wer das darf und an
 * wen, entscheidet allein die Datenbank: nur der Inhaber, nur an ein aktives Mitglied, nur mit dem Einmalcode aus
 * `auth.reauthenticate()`. Ein falscher Code ist kein Fehler, sondern das Ergebnis `false`.
 */
export const uebertrageInhaberschaftAction = withLogging(
  'uebertrageInhaberschaft',
  async (mitgliedId: string, code: string): Promise<{ success: boolean; codeAbgelehnt?: boolean; error?: { message: string } }> => {
    let supabase;
    try {
      ({ supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    const { data: uebertragen, error } = await supabase.rpc('uebertrage_inhaberschaft', { p_mitglied_id: mitgliedId, p_code: code });

    if (error) {
      console.error("Fehler beim Übertragen der Inhaberschaft:", error);
      return {
        success: false,
        error: {
          message: error.code === '42501'
            ? "Nur der Inhaber kann die Inhaberschaft übertragen."
            : "Bitte laden Sie die Seite neu und prüfen Sie, ob das Mitglied noch aktiv ist.",
        },
      };
    }

    if (uebertragen !== true) {
      return { success: false, codeAbgelehnt: true };
    }

    // Mit der Inhaberschaft wechselt auch, wer das Abo verwaltet: das betrifft jede Dashboard-Seite.
    revalidatePath('/', 'layout');
    return { success: true };
  }
);

/**
 * Updates a member's status (aktiv, deaktiviert, etc.).
 */
export const setMitgliedStatusAction = withLogging(
  'setMitgliedStatus',
  async (
    mitgliedId: string,
    status: string
  ): Promise<{ success: boolean; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    if (status !== 'aktiv' && status !== 'deaktiviert') {
      return { success: false, error: { message: "Ungültige Statusänderung." } };
    }

    const { error } = await supabase.rpc('set_mitglied_status', {
      p_mitglied_id: mitgliedId,
      p_status: status
    });

    if (error) {
      return { success: false, error: { message: error.message } };
    }

    revalidatePath('/organisation');
    return { success: true };
  }
);

/**
 * Removes a member from the organization.
 */
export const removeMitgliedAction = withLogging(
  'removeMitglied',
  async (
    mitgliedId: string
  ): Promise<{ success: boolean; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    const { error } = await supabase.rpc('remove_mitglied', {
      p_mitglied_id: mitgliedId
    });

    if (error) {
      return { success: false, error: { message: error.message } };
    }

    revalidatePath('/organisation');
    return { success: true };
  }
);

/**
 * Fetches all organisations the current user is active in, plus the active organisation ID.
 * Features RPC-to-SQL fallback and logger integration.
 */
export const getMyOrganisationsAction = withLogging(
  'getMyOrganisations',
  async (): Promise<{ success: boolean; data?: any; currentOrgId?: string | null; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    // Resolve user's personal organization ID as their oldest owned organization
    let personalOrgId: string | null = null;
    const { data: ownedMemberships, error: ownedError } = await supabase
      .from('Organisation_Mitglieder')
      .select('organisation_id')
      .eq('user_id', user.id)
      .eq('rolle', 'owner')
      .order('erstellt_am', { ascending: true });

    if (ownedError) {
      logger.error('Failed to query owned memberships', ownedError, { userId: user.id });
    } else if (ownedMemberships && ownedMemberships.length > 0) {
      personalOrgId = ownedMemberships[0].organisation_id;
    }

    let orgs: any[] = [];
    let currentOrgId: string | null = null;

    // 1. Try to fetch organisations using the get_my_organisations RPC
    const orgsResult = await safeRpcCall<any[]>(supabase, 'get_my_organisations', undefined, { userId: user.id });
    if (orgsResult.success && orgsResult.data) {
      // Exclude personal organization from the shared list
      orgs = orgsResult.data.filter((org: any) => {
        const orgId = org.organisation_id || org.id;
        return orgId !== personalOrgId && !(org.ist_versteckt === true && org.owner_id === user.id);
      });
      posthogLogger.info('get_my_organisations RPC succeeded', {
        'rpc.function': 'get_my_organisations',
        'user_id': user.id,
        'orgs.count': orgs.length
      });
    } else {
      logger.warn('get_my_organisations RPC failed, falling back to manual querying', {
        userId: user.id,
        message: orgsResult.message
      });
      posthogLogger.warn('get_my_organisations RPC failed, falling back to manual querying', {
        'rpc.function': 'get_my_organisations',
        'user_id': user.id,
        'error.message': orgsResult.message
      });

      // Fallback query to public tables directly
      const { data: omData, error: omError } = await supabase
        .from('Organisation_Mitglieder')
        .select(`
          organisation_id,
          rolle,
          Organisation:organisation_id (
            id,
            owner_id,
            ist_versteckt,
            einstellungen
          )
        `)
        .eq('user_id', user.id)
        .eq('status', 'aktiv');

      if (omError) {
        logger.error('Fallback query to Organisation_Mitglieder failed', omError, { userId: user.id });
        posthogLogger.error('Fallback query to Organisation_Mitglieder failed', {
          'user_id': user.id,
          'error.message': omError.message,
          'error.code': omError.code
        });
        return { success: false, error: { message: omError.message } };
      }

      for (const membership of omData || []) {
        const org: any = membership.Organisation;
        if (!org) continue;

        // Skip personal/private organization in the switcher dropdown list
        if (org.id === personalOrgId || (org.ist_versteckt === true && org.owner_id === user.id)) {
          continue;
        }

        let name = org.einstellungen?.name;
        if (!name) {
          if (org.owner_id === user.id) {
            const vorname = user.user_metadata?.vorname;
            const emailPrefix = user.email ? user.email.split('@')[0] : null;
            name = (vorname || emailPrefix || 'Meine') + "' Organisation";
          } else {
            name = 'Organisation';
          }
        }

        orgs.push({
          organisation_id: org.id,
          owner_id: org.owner_id,
          rolle: membership.rolle,
          name: name
        });
      }

      // Sort alphabetically by name
      orgs.sort((a, b) => a.name.localeCompare(b.name));
      posthogLogger.info('get_my_organisations manual fallback query succeeded', {
        'user_id': user.id,
        'orgs.count': orgs.length
      });
    }

    // 2. Try to fetch the active organisation ID
    const currentOrgResult = await safeRpcCall<string | null>(supabase, 'current_organisation_id', undefined, { userId: user.id });
    if (currentOrgResult.success) {
      currentOrgId = currentOrgResult.data ?? null;
      posthogLogger.info('current_organisation_id RPC succeeded', {
        'rpc.function': 'current_organisation_id',
        'user_id': user.id,
        'active.org_id': currentOrgId
      });
    } else {
      logger.warn('current_organisation_id RPC failed, falling back to cookie lookup', {
        userId: user.id,
        message: currentOrgResult.message
      });
      posthogLogger.warn('current_organisation_id RPC failed, falling back to cookie lookup', {
        'rpc.function': 'current_organisation_id',
        'user_id': user.id,
        'error.message': currentOrgResult.message
      });

      // Fallback to reading cookie directly on the server side
      const cookieStore = await cookies();
      const cookieVal = cookieStore.get('current_organisation_id')?.value;
      currentOrgId = sanitizeOrgId(cookieVal);
      posthogLogger.info('current_organisation_id resolved via cookie fallback', {
        'user_id': user.id,
        'cookie.value': cookieVal,
        'resolved.org_id': currentOrgId
      });
    }

    // Represent the user's personal organization as null to the UI (so "Privat" gets the checkmark)
    if (currentOrgId) {
      if (currentOrgId === personalOrgId) {
        currentOrgId = null;
      } else {
        const { data: orgData, error } = await supabase
          .from('Organisation')
          .select('ist_versteckt, owner_id')
          .eq('id', currentOrgId)
          .maybeSingle();
        if (error) {
          logger.error('Failed to check personal organisation', error, { userId: user.id, currentOrgId });
        } else if (orgData && orgData.ist_versteckt && orgData.owner_id === user.id) {
          currentOrgId = null;
        }
      }
    }

    return { success: true, data: orgs, currentOrgId };
  }
);

/**
 * Switches the current organisation context (updates the database and sets the cookie).
 * Features RPC-to-SQL fallback and logger integration.
 */
export const switchOrganisationAction = withLogging(
  'switchOrganisation',
  async (orgId: string | null): Promise<{ success: boolean; error?: { message: string } }> => {
    let user, supabase;
    try {
      ({ user, supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    // 1. Try to set current organisation using set_current_organisation RPC
    const dbResult = await safeRpcCall<boolean>(
      supabase,
      'set_current_organisation',
      { p_org_id: orgId },
      { userId: user.id }
    );

    if (dbResult.success) {
      posthogLogger.info('set_current_organisation RPC succeeded', {
        'rpc.function': 'set_current_organisation',
        'user_id': user.id,
        'target.org_id': orgId
      });
    } else {
      const errorMessageText = (dbResult.error?.message || dbResult.message || '').toLowerCase();
      const isMissingFunction = dbResult.error?.code === '42883' || 
                               dbResult.error?.code === 'PGRST202' || 
                               dbResult.error?.code === 'PGRST200' ||
                               errorMessageText.includes('does not exist') ||
                               errorMessageText.includes('not found') ||
                               errorMessageText.includes('unrecognized signature') ||
                               errorMessageText.includes('existiert nicht');

      if (isMissingFunction) {
        logger.error('set_current_organisation RPC is missing in the database', undefined, {
          userId: user.id,
          orgId: orgId || undefined,
          code: dbResult.error?.code,
          message: dbResult.error?.message
        });
        return { 
          success: false, 
          error: { 
            message: 'Die Datenbank-Funktion set_current_organisation existiert nicht. Bitte wenden Sie sich an den Administrator.' 
          } 
        };
      }

      logger.warn('set_current_organisation RPC failed, falling back to manual validation', {
        userId: user.id,
        orgId,
        message: dbResult.message
      });
      posthogLogger.warn('set_current_organisation RPC failed, falling back to manual validation', {
        'rpc.function': 'set_current_organisation',
        'user_id': user.id,
        'target.org_id': orgId,
        'error.message': dbResult.message
      });

      // Manual fallback check for switching context
      if (orgId) {
        const { data: membership, error: membershipError } = await supabase
          .from('Organisation_Mitglieder')
          .select('id')
          .eq('organisation_id', orgId)
          .eq('user_id', user.id)
          .eq('status', 'aktiv')
          .maybeSingle();

        if (membershipError) {
          logger.error('Manual validation of membership failed', membershipError, { userId: user.id, orgId });
          posthogLogger.error('Manual validation of membership failed', {
            'user_id': user.id,
            'target.org_id': orgId,
            'error.message': membershipError.message,
            'error.code': membershipError.code
          });
          return { success: false, error: { message: membershipError.message } };
        }

        if (!membership) {
          posthogLogger.warn('Switch validation failed: User is not an active member', {
            'user_id': user.id,
            'target.org_id': orgId
          });
          return { success: false, error: { message: 'User ist kein aktives Mitglied dieser Organisation' } };
        }

        posthogLogger.info('Manual validation of membership succeeded', {
          'user_id': user.id,
          'target.org_id': orgId
        });
      }
    }

    // 2. Persist the cookie on the Next.js server-side
    const cookieStore = await cookies();
    if (orgId) {
      cookieStore.set('current_organisation_id', orgId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      });
      posthogLogger.info('Persisted current_organisation_id cookie to orgId', {
        'user_id': user.id,
        'target.org_id': orgId
      });
    } else {
      cookieStore.set('current_organisation_id', 'private', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      });
      posthogLogger.info('Persisted current_organisation_id cookie to private', {
        'user_id': user.id
      });
    }

    // Revalidate path
    revalidatePath('/');
    return { success: true };
  }
);

/**
 * Fetches audit logs for the current organization (paginated, brief view).
 */
export const getAuditLogsAction = withLogging(
  'getAuditLogs',
  async (
    limit: number,
    offset: number,
    tableName?: string,
    actionType?: string
  ): Promise<{ success: boolean; data?: any[]; error?: { message: string } }> => {
    try {
      const { user, supabase } = await ensureAuth();

      if (!(await hasPermission('organisation', 'verwalten'))) {
        return { success: false, error: { message: "Keine Berechtigung zum Anzeigen der Audit-Logs." } };
      }
      
      const { data, error } = await supabase.rpc('get_organisation_audit_log', {
        p_limit: limit,
        p_offset: offset,
        p_tabellenname: tableName || null,
        p_aktion: actionType || null
      });

      if (error) {
        return { success: false, error: { message: error.message } };
      }

      return { success: true, data: data || [] };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Fehler beim Laden der Audit-Logs";
      return { success: false, error: { message: msg } };
    }
  }
);

/**
 * Fetches detail view for a specific audit log record.
 */
export const getAuditLogDetailsAction = withLogging(
  'getAuditLogDetails',
  async (
    auditLogId: string
  ): Promise<{ success: boolean; data?: any; error?: { message: string } }> => {
    try {
      const { user, supabase } = await ensureAuth();

      if (!(await hasPermission('organisation', 'verwalten'))) {
        return { success: false, error: { message: "Keine Berechtigung zum Anzeigen der Audit-Log-Details." } };
      }
      
      const { data, error } = await supabase.rpc('get_audit_log_details', {
        p_audit_log_id: auditLogId
      });

      if (error) {
        return { success: false, error: { message: error.message } };
      }

      return { success: true, data: data?.[0] || null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Fehler beim Laden des Audit-Log-Details";
      return { success: false, error: { message: msg } };
    }
  }
);

export interface SetOrganisationMcpAccessResult {
  success: boolean;
  data?: {
    success: boolean;
    organisation_id?: string;
    mcp_zugriff_aktiviert?: boolean;
  };
  error?: { message: string };
}

/**
 * Toggles MCP server access for an organisation.
 * Only callable by organisation Admins and Owners.
 */
export const setOrganisationMcpAccessAction = withLogging(
  'setOrganisationMcpAccess',
  async (
    organisationId: string,
    enabled: boolean
  ): Promise<SetOrganisationMcpAccessResult> => {
    let supabase;
    try {
      ({ supabase } = await ensureAuth());
    } catch (authError: unknown) {
      const errorMessage = authError instanceof Error ? authError.message : "Nicht authentifiziert";
      return { success: false, error: { message: errorMessage } };
    }

    if (!(await hasPermission('organisation', 'verwalten'))) {
      return { success: false, error: { message: "Keine Berechtigung zum Verwalten der Organisation." } };
    }

    if (!organisationId || typeof organisationId !== 'string' || !organisationId.trim()) {
      return { success: false, error: { message: "Organisations-ID ist erforderlich." } };
    }

    const { data, error } = await supabase.rpc('set_organisation_mcp_access', {
      p_org_id: organisationId,
      p_enabled: enabled,
    });

    if (error) {
      // Do not surface raw DB error details to the client (matches the consent actions)
      console.error('[MCP] setOrganisationMcpAccess failed:', error.message);
      return { success: false, error: { message: "MCP-Zugriff für die Organisation konnte nicht geändert werden. Bitte versuchen Sie es erneut." } };
    }

    revalidatePath('/organisation');
    revalidatePath('/einstellungen/mcp');
    return { success: true, data };
  }
);
