import { useState, useCallback } from 'react'
import { createClient } from '@/utils/supabase/client'
import { toast } from '@/hooks/use-toast'
import { TenantBentoItem } from '@/types/tenant-payment'
import { FinanceEntryPayload } from '@/types/finanzen'
import { getLatestNebenkostenAmount } from '@/utils/tenant-payment-calculations'
import { PAYMENT_KEYWORDS, PAYMENT_TAGS } from '@/utils/constants'
import { gehoertZuMieter, istMietzahlung, istNebenkostenVorauszahlung } from '@/utils/finanz-tags'
import { getTodayISOString, isTenantActive, getCurrentMonthRange } from '@/utils/date-calculations'
import { mietHistorieQuery } from '@/lib/mietverhaeltnis-historie-query'
import { API_PERMISSION_CHECK_FAILED_CODE, API_PERMISSION_DENIED_CODE } from '@/lib/permissions-core'

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function useTenantPayments() {
    const [data, setData] = useState<TenantBentoItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    // true if the server answered 403 PERMISSION_DENIED (needs mieter:ansehen and finanzen:ansehen): not an error, the
    // UI shows "no access" instead of an empty list or a red error
    const [noAccess, setNoAccess] = useState(false)
    const [updatingStatus, setUpdatingStatus] = useState<string | null>(null)

    const fetchData = useCallback(async () => {
        try {
            setLoading(true)
            setError(null)
            setNoAccess(false)

            const response = await fetch(`/api/tenants-data${mietHistorieQuery()}`)
            if (response.status === 403 || response.status === 503) {
                const body = await response.json().catch(() => null)
                if (response.status === 403 && body?.code === API_PERMISSION_DENIED_CODE) {
                    setData([])
                    setNoAccess(true)
                    return
                }
                // The permission lookup itself failed (no decision): an error the user can retry, not "no access"
                if (response.status === 503 && body?.code === API_PERMISSION_CHECK_FAILED_CODE) {
                    throw new Error('Berechtigungen konnten nicht geprüft werden. Bitte versuchen Sie es erneut.')
                }
            }
            if (!response.ok) {
                throw new Error('Mietzahlungen konnten nicht geladen werden.')
            }

            const { tenants } = await response.json()

            // Filter for active tenants only
            const todayStr = getTodayISOString()
            const activeTenants = tenants.filter((tenant: any) =>
                isTenantActive(tenant.auszug, todayStr)
            )

            const formattedData: TenantBentoItem[] = activeTenants.map((mieter: any) => {
                const mieteRaw = Number(mieter.Wohnungen?.miete) || 0
                const nebenkostenRaw = getLatestNebenkostenAmount(mieter.nebenkosten)

                return {
                    id: mieter.id,
                    tenant: mieter.name,
                    apartment: mieter.Wohnungen?.name || 'Keine Wohnung',
                    apartmentId: mieter.Wohnungen?.id || '',
                    mieteRaw,
                    nebenkostenRaw,
                    actualRent: mieter.actualRent || 0,
                    actualNebenkosten: mieter.actualNebenkosten || 0,
                    missedPayments: mieter.missedPayments || {
                        rentMonths: 0,
                        nebenkostenMonths: 0,
                        totalAmount: 0
                    },
                    einzug: mieter.einzug,
                    paid: mieter.paid || false
                }
            })

            setData(formattedData)
        } catch (error) {
            console.error("Fehler beim Laden der Mietdaten:", error)
            setError(error instanceof Error ? error.message : 'Unbekannter Fehler')
        } finally {
            setLoading(false)
        }
    }, [])

    const toggleRentPayment = async (tenant: TenantBentoItem) => {
        if (updatingStatus === tenant.id) return

        if (!tenant.apartmentId) {
            toast({
                title: "Keine Wohnung zugeordnet",
                description: `Für ${tenant.tenant} ist keine Wohnung hinterlegt. Mietzahlungen können nur für Mieter mit zugeordneter Wohnung verwaltet werden.`,
                variant: "destructive",
            })
            return
        }

        const originalData = [...data]
        setUpdatingStatus(tenant.id)

        try {
            // Optimistic update
            setData(prevData =>
                prevData.map(item =>
                    item.id === tenant.id
                        ? { ...item, paid: !tenant.paid }
                        : item
                )
            )

            const { startIso: start, endIso: end } = getCurrentMonthRange()
            const supabase = createClient()

            if (tenant.paid) {
                // Remove this tenant's rent and prepayment records of the current month
                const { data: monthEntries, error: selectError } = await supabase
                    .from('Finanzen')
                    .select('id, tags, notiz')
                    .eq('wohnung_id', tenant.apartmentId)
                    .eq('ist_einnahmen', true)
                    .gte('datum', start)
                    .lte('datum', end)

                if (selectError) throw selectError

                const financeEntries = (monthEntries ?? []).filter(entry =>
                    (istMietzahlung(entry.tags) || istNebenkostenVorauszahlung(entry.tags)) &&
                    gehoertZuMieter(entry.notiz, tenant.tenant)
                )

                if (financeEntries.length > 0) {
                    const deletePromises = financeEntries.map(entry =>
                        supabase.rpc('soft_delete_record', {
                            p_table_name: 'Finanzen',
                            p_record_id: entry.id,
                        })
                    )
                    const results = await Promise.all(deletePromises)
                    for (const { error } of results) {
                        if (error) throw error
                    }
                }

                toast({
                    title: "Zahlung entfernt",
                    description: `Mietzahlung für ${tenant.tenant} wurde entfernt.`,
                    variant: "default",
                })
            } else {
                // Create payment entries with auto-applied tags
                const entries: FinanceEntryPayload[] = [
                    {
                        wohnung_id: tenant.apartmentId,
                        name: `${capitalize(PAYMENT_KEYWORDS.RENT)} ${tenant.apartment}`,
                        datum: getTodayISOString(),
                        betrag: tenant.mieteRaw,
                        ist_einnahmen: true,
                        notiz: `${capitalize(PAYMENT_KEYWORDS.RENT)} von ${tenant.tenant}`,
                        tags: PAYMENT_TAGS.RENT
                    }
                ]

                if (tenant.nebenkostenRaw && tenant.nebenkostenRaw > 0) {
                    entries.push({
                        wohnung_id: tenant.apartmentId,
                        name: `${capitalize(PAYMENT_KEYWORDS.NEBENKOSTEN)} ${tenant.apartment}`,
                        datum: getTodayISOString(),
                        betrag: tenant.nebenkostenRaw,
                        ist_einnahmen: true,
                        notiz: `${capitalize(PAYMENT_KEYWORDS.NEBENKOSTEN)}-Vorauszahlung von ${tenant.tenant}`,
                        tags: PAYMENT_TAGS.NEBENKOSTEN
                    })
                }

                const response = await fetch('/api/finance-entries', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ entries })
                })

                const resData = await response.json()
                if (!response.ok) {
                    throw new Error(resData.error || 'Failed to create entries')
                }

                const entryCount = entries.length
                toast({
                    title: "Zahlung als bezahlt markiert",
                    description: `${entryCount} Zahlungseinträge für ${tenant.tenant} wurden erstellt.`,
                    variant: "success",
                })
            }

            // We could re-fetch here to be sure, but optimistic update + success is usually enough.
            // However, to get exact DB state (ids etc), a refetch is good.
            // But for UI responsiveness, we already updated.
            // The original code in Bento didn't refetch on success (except for error revert).
            // The original code in Modal DID refetch on success.
            // Let's stick to optimistic update and maybe background refresh if needed.
            // For now, just optimistic is fine as per Bento implementation.

        } catch (error) {
            console.error("Fehler beim Aktualisieren des Mietstatus:", error)
            setData(originalData) // Revert
            toast({
                title: "Fehler beim Aktualisieren",
                description: error instanceof Error ? error.message : 'Unbekannter Fehler',
                variant: "destructive",
            })
        } finally {
            setUpdatingStatus(null)
        }
    }

    return {
        data,
        loading,
        error,
        noAccess,
        updatingStatus,
        fetchData,
        toggleRentPayment,
        setData
    }
}
