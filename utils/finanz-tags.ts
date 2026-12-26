import { PAYMENT_KEYWORDS } from "@/utils/constants"

/**
 * Einordnung von Einnahmen nach ihren Tags. Name und Notiz spielen dafür keine Rolle.
 * Dieselbe Regel steht in der Datenbank (mietevo-db: finanzen_ist_miete, finanzen_ist_nk_vorauszahlung);
 * Änderungen immer an beiden Stellen.
 */
type Tags = readonly string[] | null | undefined

const hatTag = (tags: Tags, gesucht: readonly string[]): boolean =>
    (tags ?? []).some(tag => gesucht.includes(tag.trim().toLowerCase()))

/** Mietzahlung: Tag Miete, Kaltmiete oder Warmmiete. */
export const istMietzahlung = (tags: Tags): boolean => hatTag(tags, ['miete', 'kaltmiete', 'warmmiete'])

/** Nebenkosten-Vorauszahlung: Tag Nebenkosten oder Vorauszahlung, aber kein Ausgleich einer Abrechnung (Nachzahlung). */
export const istNebenkostenVorauszahlung = (tags: Tags): boolean =>
    hatTag(tags, ['nebenkosten', 'vorauszahlung']) && !hatTag(tags, ['nachzahlung'])

/**
 * Gehört die Zahlung zu diesem Mieter? Buchungen haben keine Mieter-Spalte. Die App schreibt den Namen in die Notiz
 * ("Mietzahlung von …"); nur dann lässt sich eine Zahlung in einer Wohnung mit mehreren Mietern zuordnen. Buchungen
 * ohne dieses Muster gelten für jeden Mieter der Wohnung.
 */
export const gehoertZuMieter = (notiz: string | null | undefined, mieterName: string): boolean => {
    const notizKlein = (notiz ?? '').toLowerCase()
    const vonDerApp =
        notizKlein.includes(`${PAYMENT_KEYWORDS.RENT} von`) ||
        notizKlein.includes(`${PAYMENT_KEYWORDS.NEBENKOSTEN}-vorauszahlung von`)
    return !vonDerApp || notizKlein.includes(mieterName.toLowerCase())
}
