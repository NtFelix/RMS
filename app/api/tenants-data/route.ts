import { createSupabaseServerClient } from "@/lib/supabase-server";

import { NextResponse } from "next/server"
import { logger } from "@/utils/logger"
import { calculateMissedPayments, sollMieteAktuellerMonat, zahlungGiltFuer } from "@/utils/tenant-payment-calculations"
import { ladeMietHistorien, ladeMietverhaeltnisIds } from "@/lib/mietverhaeltnis-mieten-laden"
import { nutztMietHistorie } from "@/lib/mietverhaeltnis-historie-param"
import { PAYMENT_KEYWORDS } from "@/utils/constants"
import { NO_CACHE_HEADERS } from "@/lib/constants/http"
import { getCurrentMonthRange } from "@/utils/date-calculations"
import { MIETER_SPALTEN_OHNE_KAUTION } from "@/lib/mieter-columns"
import { mitPersonenfeldern } from "@/lib/personen"
import { apiPermissionErrorResponse } from "@/lib/api-permission-response"

interface Tenant {
  id: string
  wohnung_id: string | null
  person_id?: string | null
  /** Eingebettete Person (GH-30); Name, E-Mail und Telefon werden daraus abgeleitet. */
  person?: unknown
  name: string
  einzug: string | null
  auszug: string | null
  email: string | null
  telefonnummer: string | null
  notiz: string | null
  nebenkosten: any[] | null
  user_id: string
  Wohnungen?: {
    id: string
    name: string
    miete: number
    groesse: number
    haus_id: string | null
    Haeuser?: {
      id: string
      name: string
    }
  }
}

/** Leitet name/email/telefonnummer aus der eingebetteten Person ab, sofern die Zeile eine Person eingebettet hat (GH-30). */
function mitAbgeleitetenPersonenfeldern(zeile: any): any {
  return zeile && zeile.person !== undefined ? mitPersonenfeldern(zeile) : zeile
}

/** Sortierung nach Anzeigename (Ersatz für ORDER BY name, das es an "Mieter" nicht mehr gibt). */
function nachNameSortieren(a: any, b: any): number {
  return String(a.name ?? "").localeCompare(String(b.name ?? ""), "de")
}

interface Finance {
  id: string
  wohnung_id: string | null
  name: string
  datum: string | null
  betrag: number
  ist_einnahmen: boolean
  notiz: string | null
  user_id: string
}

export async function GET(request: Request) {
  const requestStartTime = Date.now()
  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
      error: userError
    } = await supabase.auth.getUser()

    if (userError || !user) {
      logger.warn("Tenant data API: unauthorized access attempt", {
        path: request.url,
        error: userError?.message,
        duration: Date.now() - requestStartTime
      })
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS })
    }

    // This route delivers tenants together with their payments (Finanzen), so it needs mieter:ansehen AND
    // finanzen:ansehen: 403 PERMISSION_DENIED if one is missing, 503 PERMISSION_CHECK_FAILED if a check itself failed
    // (see the catch). Checked before anything is read.
    const { requireApiPermission } = await import("@/lib/api-permissions");
    await Promise.all([
      requireApiPermission('mieter', 'ansehen'),
      requireApiPermission('finanzen', 'ansehen'),
    ]);

    const { getAccessibleWohnungIds } = await import("@/lib/object-scope");
    const wohnungIds = await getAccessibleWohnungIds();

    if (wohnungIds !== null && wohnungIds.length === 0) {
      return NextResponse.json({
        tenants: []
      }, { headers: NO_CACHE_HEADERS });
    }

    let tenantsData: any[] = []
    let financesData: any[] = []
    let usedRpc = false

    // Try optimized RPC first
    if (wohnungIds === null) {
      const rpcStartTime = Date.now()
      try {
        const { data: rpcData, error: rpcError } = await supabase.rpc(
          "fetch_tenant_payment_dashboard_data"
        )

        const rpcDuration = Date.now() - rpcStartTime

        if (!rpcError && rpcData) {
          logger.info("✅ [Tenant Data API] Used optimized RPC function", {
            path: request.url,
            userId: user.id,
            rpcDuration,
            tenantCount: rpcData.tenants?.length || 0,
            financeCount: rpcData.finances?.length || 0
          })
          tenantsData = rpcData.tenants || []
          financesData = rpcData.finances || []
          usedRpc = true
        } else {
          logger.warn("⚠️ [Tenant Data API] RPC function failed or returned no data, using fallback", {
            path: request.url,
            userId: user.id,
            rpcDuration,
            rpcError: rpcError?.message
          })
        }
      } catch (rpcException) {
        const rpcDuration = Date.now() - rpcStartTime
        logger.error("❌ [Tenant Data API] RPC call threw exception", rpcException as Error, {
          path: request.url,
          userId: user.id,
          rpcDuration
        })
      }
    }

    // Fallback to legacy queries if RPC failed or scoped
    if (!usedRpc) {
      logger.info("🔄 [Tenant Data API] Using fallback method", {
        path: request.url,
        userId: user.id
      })

      const fallbackStartTime = Date.now()
      let tenantsQuery = supabase
        .from("Mieter")
        // Explizite Spaltenliste ohne das Altfeld "kaution" (Kautionsdaten sind an das Modul "kautionen" gebunden)
        // und mit der eingebetteten Person (GH-30): name, email, telefonnummer kommen aus "Personen".
        .select(`
          ${MIETER_SPALTEN_OHNE_KAUTION},
          Wohnungen (
            id,
            name,
            miete,
            groesse,
            haus_id,
            Haeuser (
              id,
              name
            )
          )
        `);

      if (wohnungIds !== null) {
        tenantsQuery = tenantsQuery.in('wohnung_id', wohnungIds);
      }

      const { data: tenants, error: tenantsError } = await tenantsQuery;

      const tenantsDuration = Date.now() - fallbackStartTime

      if (tenantsError) {
        logger.error("❌ [Tenant Data API] Fallback tenant query failed", tenantsError, {
          path: request.url,
          userId: user.id,
          tenantsDuration
        })
        return NextResponse.json(
          { error: "Failed to fetch tenants" },
          { status: 500, headers: NO_CACHE_HEADERS }
        )
      }

      const financesStartTime = Date.now()
      let financesQuery = supabase
        .from("Finanzen")
        .select("*")
        .eq("ist_einnahmen", true);

      if (wohnungIds !== null) {
        financesQuery = financesQuery.in('wohnung_id', wohnungIds);
      }

      const { data: finances, error: financesError } = await financesQuery.order("datum", { ascending: false });

      const financesDuration = Date.now() - financesStartTime

      if (financesError) {
        logger.error("❌ [Tenant Data API] Fallback finance query failed", financesError, {
          path: request.url,
          userId: user.id,
          financesDuration
        })
        return NextResponse.json(
          { error: "Failed to fetch finances" },
          { status: 500, headers: NO_CACHE_HEADERS }
        )
      }

      tenantsData = (tenants || []).map(mitAbgeleitetenPersonenfeldern).sort(nachNameSortieren)
      financesData = finances || []
    }

    // Rent history per tenant: one lookup for all tenancy IDs (not per tenant), fail-soft (empty on errors).
    // Only when the client asks for it (feature flag on); otherwise the apartment rent applies as before.
    const mietverhaeltnisIdByMieterId = nutztMietHistorie(request)
      ? await ladeMietverhaeltnisIds(
          supabase,
          tenantsData.map((tenant) => tenant.id)
        )
      : new Map<string, string>()
    const mietHistorienByMietverhaeltnisId = await ladeMietHistorien(
      supabase,
      Array.from(new Set(mietverhaeltnisIdByMieterId.values()))
    )

    // Everyone of a contract: it owes its rent once, whoever pays
    const vertragMieterById = new Map<string, string[]>()
    for (const tenant of tenantsData) {
      const mietverhaeltnisId = mietverhaeltnisIdByMieterId.get(tenant.id)
      if (!mietverhaeltnisId || !tenant.name) continue
      vertragMieterById.set(mietverhaeltnisId, [...(vertragMieterById.get(mietverhaeltnisId) ?? []), tenant.name])
    }

    // Process tenants to add missed payments calculation
    // This logic is moved from the client to server to improve performance
    const processingStartTime = Date.now()

    // Group finances by wohnung_id for O(1) lookup
    const financesByWohnungId = new Map<string, Finance[]>();
    for (const finance of financesData) {
      if (finance.wohnung_id) {
        const group = financesByWohnungId.get(finance.wohnung_id) || [];
        group.push(finance);
        financesByWohnungId.set(finance.wohnung_id, group);
      }
    }

    // Calculate current month range for payment status
    const { startIso: currentMonthStart, endIso: currentMonthEnd } = getCurrentMonthRange()

    const processedTenants = tenantsData.map(tenant => {
      const tenantId = tenant.wohnung_id || tenant.Wohnungen?.id;
      const tenantFinances = tenantId ? (financesByWohnungId.get(tenantId) || []) : [];

      // Pass the specific tenant finances to the calculation function
      const mietverhaeltnisId = mietverhaeltnisIdByMieterId.get(tenant.id)
      const mietHistorie = mietverhaeltnisId ? mietHistorienByMietverhaeltnisId.get(mietverhaeltnisId) : undefined

      const vertragMieter = mietverhaeltnisId ? vertragMieterById.get(mietverhaeltnisId) ?? [] : []

      const missedPayments = calculateMissedPayments(tenant, tenantFinances, false, mietHistorie, vertragMieter)

      // Calculate current month payments
      const currentMonthFinances = tenantFinances.filter((f: Finance) =>
        f.datum && f.datum >= currentMonthStart && f.datum <= currentMonthEnd
      )

      const actualRent = currentMonthFinances
        .filter((f: Finance) => f.name?.toLowerCase().includes(PAYMENT_KEYWORDS.RENT))
        // With a contract only its own payments count, not those of other contracts in the same apartment (flat share)
        .filter((f: Finance) => !mietverhaeltnisId || zahlungGiltFuer(f.notiz, vertragMieter))
        .reduce((sum: number, f: Finance) => sum + (f.betrag || 0), 0)

      const actualNebenkosten = currentMonthFinances
        .filter((f: Finance) => f.name?.toLowerCase().includes(PAYMENT_KEYWORDS.NEBENKOSTEN))
        .filter((f: Finance) => !mietverhaeltnisId || zahlungGiltFuer(f.notiz, [tenant.name ?? ""]))
        .reduce((sum: number, f: Finance) => sum + (f.betrag || 0), 0)

      // Determine paid status (if any rent or nebenkosten paid this month)
      const paid = actualRent > 0 || actualNebenkosten > 0

      return {
        ...tenant,
        // We don't send the full payments history to client anymore to save bandwidth
        missedPayments,
        sollMiete: sollMieteAktuellerMonat(tenant, mietHistorie),
        mietverhaeltnisId: mietverhaeltnisId ?? null,
        vertragMieter,
        actualRent,
        actualNebenkosten,
        paid
      }
    })

    const processingDuration = Date.now() - processingStartTime
    const totalDuration = Date.now() - requestStartTime

    logger.info("✅ [Tenant Data API] Served data with calculated missed payments", {
      path: request.url,
      userId: user.id,
      processingDuration,
      totalDuration,
      tenantCount: processedTenants.length,
      // financeCount: financesData.length // financeData is not sent anymore
    })

    return NextResponse.json({
      tenants: processedTenants,
      // finances: financesData // Removed to reduce payload size
    }, { headers: NO_CACHE_HEADERS })
  } catch (error) {
    // 403 PERMISSION_DENIED (right missing) or 503 PERMISSION_CHECK_FAILED (the check itself failed)
    const permissionResponse = apiPermissionErrorResponse(error)
    if (permissionResponse) return permissionResponse
    const totalDuration = Date.now() - requestStartTime
    logger.error("❌ [Tenant Data API] Unexpected error", error as Error, {
      path: request.url,
      totalDuration
    })
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500, headers: NO_CACHE_HEADERS }
    )
  }
}
