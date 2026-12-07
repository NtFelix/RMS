import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { safeRpcCall } from "@/lib/error-handling";
import { logger } from "@/utils/logger";
import { posthogLogger } from "@/lib/posthog-logger";
import { unstable_rethrow } from "next/navigation";
import { sanitizeOrgId } from "@/lib/supabase-env";
import type { SidebarOrganisations } from "@/lib/server/user-data";

export type MyOrganisationsResult = {
  success: boolean;
  data?: any;
  currentOrgId?: string | null;
  error?: { message: string };
};

/**
 * Organisations the given user is active in (without the personal one), plus the active organisation ID (null for the
 * personal organisation). Shared by getMyOrganisationsAction (client refresh) and the dashboard layout gate (initial
 * data as props), so the sidebar does not need two serial Server Actions after every load.
 *
 * SECURITY: does no authentication itself. Callers pass an already authenticated user and that user's own
 * cookie-based Supabase client; RLS stays the data boundary (no service role). Not a Server Action.
 */
export async function loadMyOrganisations(supabase: SupabaseClient, user: User): Promise<MyOrganisationsResult> {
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

/**
 * Organisations for the sidebar (org switch), loaded once on the server with the sidebar data instead of by two serial
 * Server Actions after the client mounted. Never throws: any failure yields null and the client loads them itself as
 * before (useSidebarOrganisations), so the layout never fails on it.
 */
export async function loadSidebarOrganisations(supabase: SupabaseClient, user: User): Promise<SidebarOrganisations | null> {
  try {
    const result = await loadMyOrganisations(supabase, user);
    if (!result.success || !Array.isArray(result.data)) return null;
    return { organisations: result.data, currentOrgId: result.currentOrgId ?? null };
  } catch (error) {
    unstable_rethrow(error);
    console.error("[getSidebarUserData] Failed to load organisations:", error);
    return null;
  }
}
