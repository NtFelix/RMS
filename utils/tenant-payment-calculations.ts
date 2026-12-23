import { PAYMENT_KEYWORDS } from "@/utils/constants"
import { getCurrentMonthRange, getMonthDateRange, getTodayISOString, toIsoDateOnly } from "@/utils/date-calculations"
import { mieteImMonat, mieteZumDatum } from "@/utils/miete-zum-datum"
import type { MietEintragKurz } from "@/types/Mietverhaeltnis"

/**
 * Monthly Nebenkosten prepayment (Soll) that applies on the given date: the newest entry dated on or before it.
 * An entry dated later (e.g. an announced increase from 1 January) does not apply yet. If no entry applies yet
 * (tenant moving in later), the earliest upcoming one is used, so such tenants keep their planned amount.
 * Entries without a date count as the oldest ones; entries without a positive amount are ignored.
 */
export const getNebenkostenAmountAt = (entries: any[] | null | undefined, isoDate: string): number => {
    if (!Array.isArray(entries)) return 0

    const parsedEntries = entries
        .map(entry => {
            const amount = typeof entry.amount === 'number' ? entry.amount : Number(entry.amount)
            return {
                amount: !Number.isNaN(amount) ? amount : 0,
                iso: entry.date ? toIsoDateOnly(entry.date) : '',
            }
        })
        .filter(entry => entry.amount > 0)

    if (!parsedEntries.length) return 0

    const applicable = parsedEntries
        .filter(entry => !entry.iso || entry.iso <= isoDate)
        // Newest dated entry first, undated entries last
        .sort((a, b) => b.iso.localeCompare(a.iso))
    if (applicable.length) return applicable[0].amount

    // Nothing applies yet, so every entry is dated: the earliest one comes first
    parsedEntries.sort((a, b) => a.iso.localeCompare(b.iso))
    return parsedEntries[0].amount
}

/** The monthly Nebenkosten prepayment that applies today */
export const getLatestNebenkostenAmount = (entries?: any[] | null): number =>
    getNebenkostenAmountAt(entries, getTodayISOString())

/**
 * @param mietHistorie Rent history of the tenancy. Without history (undefined, null, []) the apartment rent
 *   `Wohnungen.miete` applies to every month, as before. With history, each month uses the rent of its first day.
 */
export const calculateMissedPayments = (
    tenant: any,
    finances: any[],
    includeDetails: boolean = false,
    mietHistorie?: MietEintragKurz[] | null
) => {
    const mieteRaw = Number(tenant.Wohnungen?.miete) || 0

    // Filter finances for this tenant's apartment and ensure they belong to this tenant
    const tenantFinances = finances.filter((finance: any) => {
        const isCorrectApartment = finance.wohnung_id === (tenant.wohnung_id || tenant.Wohnungen?.id)
        if (!isCorrectApartment) return false

        // Check if payment belongs to this tenant based on the note
        if (!finance.notiz) return true // No note, assume it's valid (manual entry)

        const noteLower = finance.notiz.toLowerCase()
        const nameLower = tenant.name.toLowerCase()

        // If it follows the system pattern, strictly check the name
        if (noteLower.includes(`${PAYMENT_KEYWORDS.RENT} von`) || noteLower.includes(`${PAYMENT_KEYWORDS.NEBENKOSTEN}-vorauszahlung von`)) {
            return noteLower.includes(nameLower)
        }

        return true // Note exists but doesn't follow pattern, assume valid
    })

    // Calculate missed payments history
    if (!tenant.einzug) {
        return {
            rentMonths: 0,
            nebenkostenMonths: 0,
            totalAmount: 0,
            details: includeDetails ? [] : undefined,
        }
    }
    // Parse date string manually to prevent timezone issues shifting the date
    const einzugStr = String(tenant.einzug).split('T')[0]
    const [y, m, d] = einzugStr.split('-').map(Number)
    const moveInDate = new Date(y, m - 1, d)
    // Current month in the app timezone, so the server (UTC) and browser agree at month boundaries
    const [currentYear, currentMonth] = getCurrentMonthRange().startIso.split('-').map(Number)

    let missedRentMonths = 0
    let missedNebenkostenMonths = 0
    let totalMissedAmount = 0
    const details: { date: string, type: 'rent' | 'nebenkosten', amount: number }[] = []

    // Check each month from move-in to current
    for (let year = moveInDate.getFullYear(); year <= currentYear; year++) {
        const startMonth = (year === moveInDate.getFullYear()) ? moveInDate.getMonth() : 0
        const endMonth = (year === currentYear) ? currentMonth - 1 : 11

        for (let month = startMonth; month <= endMonth; month++) {
            const { startIso: monthStart, endIso: monthEnd, daysInMonth } = getMonthDateRange(year, month + 1)

            // Calculate expected amounts (pro-rated for move-in month)
            const isMoveInMonth = year === moveInDate.getFullYear() && month === moveInDate.getMonth()

            // Rent of this month (history-aware; equals mieteRaw without history). The move-in month uses the rent
            // of the move-in day, because the first history entry usually starts on that day, not on the 1st.
            const mieteMonat = isMoveInMonth
                ? mieteZumDatum(mietHistorie, moveInDate, mieteRaw)
                : mieteImMonat(mietHistorie, year, month, mieteRaw)
            // Prepayment that applied at the start of this month (move-in month: on the move-in day), so a later increase
            // never turns fully paid earlier months into arrears
            const nebenkostenMonat = getNebenkostenAmountAt(tenant.nebenkosten, isMoveInMonth ? einzugStr : monthStart)
            let expectedRent = mieteMonat
            let expectedNebenkosten = nebenkostenMonat
            let paymentDate = monthStart

            if (isMoveInMonth) {
                const moveInDay = moveInDate.getDate()
                // If moved in after the 1st, pro-rate the amounts
                if (moveInDay > 1) {
                    const occupiedDays = daysInMonth - moveInDay + 1
                    const factor = occupiedDays / daysInMonth

                    expectedRent = Math.round(mieteMonat * factor * 100) / 100
                    expectedNebenkosten = Math.round(nebenkostenMonat * factor * 100) / 100

                    // Set payment date to move-in date for the first month
                    paymentDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(moveInDay).padStart(2, '0')}`
                }
            }

            // Check rent payments for this month
            const rentPaid = tenantFinances
                .filter((f: any) =>
                    f.datum >= monthStart &&
                    f.datum <= monthEnd &&
                    f.name?.toLowerCase().includes(PAYMENT_KEYWORDS.RENT)
                )
                .reduce((sum: number, f: any) => sum + (Number(f.betrag) || 0), 0)

            // Allow for small floating point differences (e.g. 0.01)
            if (rentPaid < expectedRent - 0.01) {
                missedRentMonths++
                const missingAmount = expectedRent - rentPaid
                totalMissedAmount += missingAmount
                if (includeDetails) {
                    details.push({
                        date: paymentDate,
                        type: 'rent',
                        amount: missingAmount
                    })
                }
            }

            // Check nebenkosten payments if applicable
            if (expectedNebenkosten > 0) {
                const nebenkostenPaid = tenantFinances
                    .filter((f: any) =>
                        f.datum >= monthStart &&
                        f.datum <= monthEnd &&
                        f.name?.toLowerCase().includes(PAYMENT_KEYWORDS.NEBENKOSTEN)
                    )
                    .reduce((sum: number, f: any) => sum + (Number(f.betrag) || 0), 0)

                // Allow for small floating point differences
                if (nebenkostenPaid < expectedNebenkosten - 0.01) {
                    missedNebenkostenMonths++
                    const missingAmount = expectedNebenkosten - nebenkostenPaid
                    totalMissedAmount += missingAmount
                    if (includeDetails) {
                        details.push({
                            date: paymentDate,
                            type: 'nebenkosten',
                            amount: missingAmount
                        })
                    }
                }
            }
        }
    }

    return {
        rentMonths: missedRentMonths,
        nebenkostenMonths: missedNebenkostenMonths,
        totalAmount: totalMissedAmount,
        details: includeDetails ? details : undefined
    }
}

/** First day of the month after `isoDate` (YYYY-MM-DD) */
export const ersterDesFolgemonats = (isoDate: string): string => {
    const [year, month] = isoDate.split('-').map(Number)
    return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`
}

/**
 * Date from which a changed prepayment counts: always the first of a month, any other day moves to the next month.
 * The missed-payment check reads the amount at the start of a month, the Abrechnung at its end; a change within a
 * month would make them expect different amounts for that month.
 */
export const vorauszahlungWirksamAb = (isoDate: string): string =>
    isoDate.endsWith('-01') ? isoDate : ersterDesFolgemonats(isoDate)

type VorauszahlungEintrag = { id?: string; amount?: string | number | null; date?: string | null }

const eintragsTag = (entry: VorauszahlungEintrag): string => (entry.date ? toIsoDateOnly(entry.date) : '')
const hatBetrag = (entry: VorauszahlungEintrag): boolean => String(entry.amount ?? '').trim() !== ''

/**
 * Whether an entry of a tenant's schedule counts later than its picked day (see `vorauszahlungWirksamAb`), or null.
 * Kept as picked: the first entry and entries up to the move-in day (the initial amount, not a change), and entries
 * already saved with that day (moving them would change existing settlements).
 * `belegt`: another entry lies between the picked day and the first of the month. Moving past it would swap their order.
 */
export const vorauszahlungVerschiebung = (
    entry: VorauszahlungEintrag,
    entries: VorauszahlungEintrag[],
    { gespeichert, einzug }: { gespeichert?: VorauszahlungEintrag[] | null; einzug?: string | null }
): { abDatum: string; belegt: boolean } | null => {
    const tag = eintragsTag(entry)
    if (!tag) return null
    const abDatum = vorauszahlungWirksamAb(tag)
    if (abDatum === tag || (einzug && tag <= toIsoDateOnly(einzug))) return null
    if (gespeichert?.some(alt => alt.id === entry.id && eintragsTag(alt) === tag)) return null

    const andereTage = entries.filter(andere => andere.id !== entry.id && hatBetrag(andere)).map(eintragsTag).filter(Boolean)
    if (!andereTage.some(andererTag => andererTag < tag)) return null
    return { abDatum, belegt: andereTage.some(andererTag => andererTag >= tag && andererTag <= abDatum) }
}

type NebenkostenScheduleEntry = { id: string; amount: string; date: string }

/**
 * Adds a planned prepayment `{amount, date}` to a tenant's schedule (Mieter.nebenkosten). An entry with the same
 * date is replaced instead of duplicated, so saving the same increase twice changes nothing.
 */
export const upsertNebenkostenScheduleEntry = (
    entries: any[] | null | undefined,
    planned: { amount: number; date: string },
    newId: string
): NebenkostenScheduleEntry[] => {
    const schedule: NebenkostenScheduleEntry[] = (Array.isArray(entries) ? entries : []).map(entry => ({
        ...entry,
        id: String(entry.id ?? ''),
        amount: entry.amount === null || entry.amount === undefined ? '' : String(entry.amount),
        date: entry.date ?? '',
    }))
    const plannedIso = toIsoDateOnly(planned.date)
    const amount = String(planned.amount)
    const existing = schedule.findIndex(entry => entry.date && toIsoDateOnly(entry.date) === plannedIso)
    if (existing >= 0) {
        schedule[existing] = { ...schedule[existing], amount }
        return schedule
    }
    return [...schedule, { id: newId, amount, date: plannedIso }]
}
