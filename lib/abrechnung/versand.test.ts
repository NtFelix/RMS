import {
  buildTenantMailContext,
  defaultErhoehungAbDatum,
  defaultErhoehungBetrag,
  empfaengerAdressen,
  istAusgezogen,
  istGemeinsamesMietverhaeltnis,
} from './versand';
import type { AbrechnungVersandTenant, TenantCostDetails } from '@/types/abrechnung-versand';

const tenant = (overrides: Partial<AbrechnungVersandTenant> = {}): AbrechnungVersandTenant => ({
  tenantId: 't1',
  name: 'Erika Beispiel',
  personen: [{ name: 'Erika Beispiel', email: 'erika@example.test' }],
  apartmentName: 'EG links',
  finalSettlement: 120,
  currentMonthlyPrepayment: 80,
  recommendedMonthlyPrepayment: 95,
  tenantData: { auszug: null } as TenantCostDetails,
  ...overrides,
});

describe('defaultErhoehungAbDatum', () => {
  it('uses 1 January after the billing period while that is still ahead', () => {
    expect(defaultErhoehungAbDatum('2026-12-31', '2026-11-20')).toBe('2027-01-01');
    expect(defaultErhoehungAbDatum('2026-06-30', '2026-08-01')).toBe('2027-01-01');
  });

  it('never proposes a past date: then the first of next month', () => {
    expect(defaultErhoehungAbDatum('2025-12-31', '2026-05-10')).toBe('2026-06-01');
    expect(defaultErhoehungAbDatum('2025-12-31', '2026-01-01')).toBe('2026-02-01');
    expect(defaultErhoehungAbDatum('2025-12-31', '2026-12-23')).toBe('2027-01-01');
    expect(defaultErhoehungAbDatum(null, '2026-09-30')).toBe('2026-10-01');
  });
});

describe('Versand helpers', () => {
  it('defaults the amount to the recommendation, else to the current prepayment', () => {
    expect(defaultErhoehungBetrag(tenant())).toBe(95);
    expect(defaultErhoehungBetrag(tenant({ recommendedMonthlyPrepayment: null }))).toBe(80);
  });

  it('collects the address of every person once and skips missing ones', () => {
    const personen = ['a@example.test', null, 'b@example.test', 'a@example.test'].map(email => ({ name: 'X', email }));
    expect(empfaengerAdressen(tenant({ personen }))).toEqual(['a@example.test', 'b@example.test']);
    expect(istGemeinsamesMietverhaeltnis(tenant({ personen }))).toBe(true);
    expect(istGemeinsamesMietverhaeltnis(tenant())).toBe(false);
  });

  it('counts a tenant as moved out only after the last day', () => {
    const mitAuszug = (auszug: string | null) => tenant({ tenantData: { auszug } as TenantCostDetails });
    expect(istAusgezogen(mitAuszug('2026-03-31'), '2026-03-31')).toBe(false);
    expect(istAusgezogen(mitAuszug('2026-03-31'), '2026-04-01')).toBe(true);
    expect(istAusgezogen(mitAuszug(null), '2026-04-01')).toBe(false);
  });

  it('passes the increase to the mail only when it is switched on', () => {
    const kontext = (aktiv: boolean) =>
      buildTenantMailContext(tenant(), { erhoehung: { aktiv, betrag: 95, abDatum: '2026-06-01' } }, { startdatum: '2025-01-01', enddatum: '2025-12-31' }, {});
    expect(kontext(false).vorauszahlung).toEqual({ alterBetrag: 80, erhoehung: null });
    expect(kontext(true).vorauszahlung).toEqual({ alterBetrag: 80, erhoehung: { neuerBetrag: 95, abDatum: '2026-06-01' } });
    expect(kontext(true).abrechnung?.ergebnis).toBe(120);
  });
});
