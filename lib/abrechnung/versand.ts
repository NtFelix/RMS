/**
 * Logic of the Abrechnung-Versand (GH-23) without UI: recipients, defaults of an increase and the mail text.
 */
import { vorlageZuText } from '@/lib/vorlagen/rendern';
import type { VorlagenKontext } from '@/lib/vorlagen/variablen';
import type { Template } from '@/types/template';
import type { AbrechnungVersandRowState, AbrechnungVersandTenant } from '@/types/abrechnung-versand';

/** First day of the month after `isoDate` */
function ersterDesFolgemonats(isoDate: string): string {
  const [year, month] = isoDate.split('-').map(Number);
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
}

/**
 * Default date of an increase: 1 January after the billing period, but never in the past. A settlement is usually sent
 * during the following year; then the first of next month is used.
 */
export function defaultErhoehungAbDatum(enddatum: string | null | undefined, heute: string): string {
  const folgemonat = ersterDesFolgemonats(heute);
  const year = Number((enddatum || '').slice(0, 4));
  const folgejahr = year > 0 ? `${year + 1}-01-01` : '';
  return folgejahr > folgemonat ? folgejahr : folgemonat;
}

/** Default amount of an increase: the Abrechnung's recommendation, else the current prepayment */
export function defaultErhoehungBetrag(tenant: AbrechnungVersandTenant): number {
  return tenant.recommendedMonthlyPrepayment ?? tenant.currentMonthlyPrepayment;
}

/** Several persons share the contract and are settled together */
export function istGemeinsamesMietverhaeltnis(tenant: AbrechnungVersandTenant): boolean {
  return tenant.personen.length > 1;
}

/** Whoever has moved out pays no further prepayments, so there is nothing to increase */
export function istAusgezogen(tenant: AbrechnungVersandTenant, heute: string): boolean {
  const auszug = tenant.tenantData.auszug;
  return !!auszug && auszug.slice(0, 10) < heute;
}

/** Addresses of all persons, each one once */
export function empfaengerAdressen(tenant: AbrechnungVersandTenant): string[] {
  return [...new Set(tenant.personen.map(person => person.email).filter((email): email is string => !!email))];
}

/** The context for one tenant's mail; the increase only when it is switched on */
export function buildTenantMailContext(
  tenant: AbrechnungVersandTenant,
  row: AbrechnungVersandRowState | undefined,
  abrechnung: { startdatum: string; enddatum: string },
  vermieter: VorlagenKontext['vermieter']
): VorlagenKontext {
  return {
    mieter: { personen: tenant.personen },
    wohnung: { bezeichnung: tenant.apartmentName },
    vermieter,
    abrechnung: { ...abrechnung, ergebnis: tenant.finalSettlement },
    vorauszahlung: {
      alterBetrag: tenant.currentMonthlyPrepayment,
      erhoehung: row?.erhoehung?.aktiv ? { neuerBetrag: row.erhoehung.betrag, abDatum: row.erhoehung.abDatum } : null,
    },
  };
}

export function renderTenantMail(template: Template, context: VorlagenKontext): { subject: string; body: string } {
  return { subject: template.titel, body: template.inhalt ? vorlageZuText(template.inhalt, context) : '' };
}
