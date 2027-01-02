import { PAYMENT_KEYWORDS } from "@/utils/constants"
import { getCurrentMonthRange, getMonthDateRange } from "@/utils/date-calculations"
import { mieteImMonat, mieteZumDatum } from "@/utils/miete-zum-datum"
import type { MietEintragKurz } from "@/types/Mietverhaeltnis"

export const getLatestNebenkostenAmount = (entries?: any[] | null): number => {
    if (!Array.isArray(entries)) return 0

    const parsedEntries = entries
        .map(entry => {
            const amount = typeof entry.amount === 'number' ? entry.amount : Number(entry.amount)
            const dateValue = entry.date ? new Date(entry.date) : null
            return {
                amount: !Number.isNaN(amount) ? amount : 0,
                dateValue,
            }
        })
        .filter(entry => entry.amount > 0)

    if (!parsedEntries.length) return 0

    parsedEntries.sort((a, b) => {
        if (!a.dateValue && !b.dateValue) return 0
        if (!a.dateValue) return 1
        if (!b.dateValue) return -1
        return b.dateValue.getTime() - a.dateValue.getTime()
    })

    return parsedEntries[0]?.amount ?? 0
}

/**
 * True if a payment counts for these people. Payments the app creates name the payer in the note ("Mietzahlung von …"); any other
 * payment of the apartment (no note, or a note typed by hand) counts for everyone living there.
 */
export const zahlungGiltFuer = (notiz: string | null | undefined, namen: readonly string[]): boolean => {
    if (!notiz) return true
    const text = notiz.toLowerCase()
    const nenntZahler =
        text.includes(`${PAYMENT_KEYWORDS.RENT} von`) || text.includes(`${PAYMENT_KEYWORDS.NEBENKOSTEN}-vorauszahlung von`)
    return !nenntZahler || namen.some((name) => text.includes(name.toLowerCase()))
}

/** Calendar day of a stored date, without time zone shifts. */
const alsTag = (datum: unknown): Date => {
    const [y, m, d] = String(datum).split('T')[0].split('-').map(Number)
    return new Date(y, m - 1, d)
}

/**
 * Rent that is due for the current month: from the rent history of the contract, otherwise `Wohnungen.miete`. Same rule as
 * `calculateMissedPayments` (first day of the month, in the move-in month the move-in day), so a booked payment leaves no difference.
 */
export const sollMieteAktuellerMonat = (
    tenant: { einzug?: string | null; Wohnungen?: { miete?: number | string | null } | null },
    mietHistorie?: MietEintragKurz[] | null
): number => {
    const wohnungsmiete = Number(tenant.Wohnungen?.miete) || 0
    const [jahr, monat] = getCurrentMonthRange().startIso.split('-').map(Number)
    const einzug = tenant.einzug ? alsTag(tenant.einzug) : null
    return einzug && einzug.getFullYear() === jahr && einzug.getMonth() === monat - 1
        ? mieteZumDatum(mietHistorie, einzug, wohnungsmiete)
        : mieteImMonat(mietHistorie, jahr, monat - 1, wohnungsmiete)
}

/**
 * @param vertragMieter Names of everyone in the contract of this tenant. One contract owes its rent once, so a rent payment of any of
 *   them counts. Advance payments for operating costs stay personal: they are stored per tenant.
 * @param mietHistorie Rent history of the tenancy. Without history (undefined, null, []) the apartment rent
 *   `Wohnungen.miete` applies to every month, as before. With history, each month uses the rent of its first day.
 */
export const calculateMissedPayments = (
    tenant: any,
    finances: any[],
    includeDetails: boolean = false,
    mietHistorie?: MietEintragKurz[] | null,
    vertragMieter: readonly string[] = []
) => {
    const mieteRaw = Number(tenant.Wohnungen?.miete) || 0
    const nebenkostenRaw = getLatestNebenkostenAmount(tenant.nebenkosten)

    const apartmentFinances = finances.filter((finance: any) => finance.wohnung_id === (tenant.wohnung_id || tenant.Wohnungen?.id))
    const tenantFinances = apartmentFinances.filter((finance: any) => zahlungGiltFuer(finance.notiz, [tenant.name]))
    const rentFinances = apartmentFinances.filter((finance: any) => zahlungGiltFuer(finance.notiz, [tenant.name, ...vertragMieter]))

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
    const moveInDate = alsTag(tenant.einzug)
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
            let expectedRent = mieteMonat
            let expectedNebenkosten = nebenkostenRaw
            let paymentDate = monthStart

            if (isMoveInMonth) {
                const moveInDay = moveInDate.getDate()
                // If moved in after the 1st, pro-rate the amounts
                if (moveInDay > 1) {
                    const occupiedDays = daysInMonth - moveInDay + 1
                    const factor = occupiedDays / daysInMonth

                    expectedRent = Math.round(mieteMonat * factor * 100) / 100
                    expectedNebenkosten = Math.round(nebenkostenRaw * factor * 100) / 100

                    // Set payment date to move-in date for the first month
                    paymentDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(moveInDay).padStart(2, '0')}`
                }
            }

            // Check rent payments for this month
            const rentPaid = rentFinances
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
