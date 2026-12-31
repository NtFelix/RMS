/**
 * Verteiler column of the Abrechnung: it has to name the figures the share is calculated with, so a
 * tenant can recalculate it. Nothing is mocked; every expected value is worked out by hand. All names,
 * IDs and amounts are synthetic.
 */
import type { Mieter, Nebenkosten, Rechnung } from '@/lib/types';
import { calculateTenantCosts } from './abrechnung-calculations';

const tenant = (
  id: string,
  wohnung_id: string,
  einzug: string,
  auszug: string | null = null,
  extra: Partial<Mieter> = {}
) =>
  ({ id, name: id, wohnung_id, einzug, auszug, Wohnungen: { name: wohnung_id, groesse: 50 }, ...extra }) as unknown as Mieter;

const WOHNUNG_KOSTEN = 1200;
const MIETER_KOSTEN = 1000;

const nebenkosten = (anzahlWohnungen: number, overrides: Partial<Nebenkosten> = {}) =>
  ({
    startdatum: '2025-01-01',
    enddatum: '2025-12-31',
    nebenkostenart: ['Hauswart', 'Müll'],
    betrag: [WOHNUNG_KOSTEN, MIETER_KOSTEN],
    berechnungsart: ['pro Wohnung', 'pro Mieter'],
    anzahlWohnungen,
    ...overrides,
  }) as unknown as Nebenkosten;

const rows = (tenants: Mieter[], nk: Nebenkosten) =>
  Object.fromEntries(
    tenants.map(t => {
      const [wohnung, mieter] = calculateTenantCosts(t, nk, tenants).costItems;
      return [t.id, { wohnung, mieter }];
    })
  );

const verteiler = (tenants: Mieter[], nk: Nebenkosten) =>
  Object.fromEntries(
    Object.entries(rows(tenants, nk)).map(([id, { wohnung, mieter }]) => [
      id,
      [wohnung.distributionBasis, mieter.distributionBasis],
    ])
  );

describe('Verteiler for pro Wohnung and pro Mieter', () => {
  it('names the totals when everybody lived there the whole period', () => {
    const tenants = ['a', 'b', 'c', 'd'].map(id => tenant(id, `w-${id}`, '2024-01-01'));

    expect(verteiler(tenants, nebenkosten(4)).a).toEqual(['1 von 4 Wohnungen', '1 von 4 Mietern']);
  });

  it('uses the singular for a single apartment and tenant', () => {
    expect(verteiler([tenant('a', 'w1', '2024-01-01')], nebenkosten(1)).a).toEqual(['1 von 1 Wohnung', '1 von 1 Mieter']);
  });

  it('counts a vacant apartment for pro Wohnung but not for pro Mieter', () => {
    const tenants = ['a', 'b', 'c'].map(id => tenant(id, `w-${id}`, '2024-01-01'));

    expect(verteiler(tenants, nebenkosten(4)).a).toEqual(['1 von 4 Wohnungen', '1 von 3 Mietern']);
  });

  it('gives the days after a change of tenant with a vacant month in between', () => {
    // t1 01.01.-30.06. = 181 days, July empty, t2 01.08.-31.12. = 153 days, t3 all 365; 699 Miettage
    const tenants = [
      tenant('t1', 'w1', '2024-01-01', '2025-06-30'),
      tenant('t2', 'w1', '2025-08-01'),
      tenant('t3', 'w2', '2024-01-01'),
    ];

    expect(verteiler(tenants, nebenkosten(2))).toEqual({
      t1: ['1 von 2 Whg. × 181/365 Tage', '181 von 699 Miettagen'],
      t2: ['1 von 2 Whg. × 153/365 Tage', '153 von 699 Miettagen'],
      t3: ['1 von 2 Wohnungen', '365 von 699 Miettagen'],
    });
  });

  it('gives the WG share as a percentage and counts every WG member as a tenant', () => {
    const tenants = [
      tenant('wg1', 'w1', '2024-01-01'),
      tenant('wg2', 'w1', '2024-01-01'),
      tenant('solo', 'w2', '2024-01-01'),
    ];

    expect(verteiler(tenants, nebenkosten(2))).toEqual({
      wg1: ['1 von 2 Whg. × 50 %', '1 von 3 Mietern'],
      wg2: ['1 von 2 Whg. × 50 %', '1 von 3 Mietern'],
      solo: ['1 von 2 Wohnungen', '1 von 3 Mietern'],
    });
  });

  it('gives the percentage when a second person moves into the apartment during the year', () => {
    // first: 181 days alone + 184 shared = 273/365; second: 184 shared = 92/365. 914 Miettage
    const tenants = [
      tenant('first', 'w1', '2024-01-01'),
      tenant('second', 'w1', '2025-07-01'),
      tenant('solo', 'w2', '2024-01-01'),
    ];

    expect(verteiler(tenants, nebenkosten(2))).toMatchObject({
      first: ['1 von 2 Whg. × 74,79 %', '365 von 914 Miettagen'],
      second: ['1 von 2 Whg. × 25,21 %', '184 von 914 Miettagen'],
    });
  });

  it('counts both persons of a merged tenancy', () => {
    const couple = tenant('couple', 'w1', '2024-01-01', null, {
      personen_zeitraeume: [
        { einzug: '2024-01-01', auszug: null },
        { einzug: '2024-01-01', auszug: null },
      ],
    });
    const tenants = [couple, tenant('b', 'w2', '2024-01-01'), tenant('c', 'w3', '2024-01-01')];

    expect(verteiler(tenants, nebenkosten(3))).toMatchObject({
      couple: ['1 von 3 Wohnungen', '2 von 4 Mietern'],
      b: ['1 von 3 Wohnungen', '1 von 4 Mietern'],
    });
  });

  it('gives Miettage when one person of a merged tenancy moved out', () => {
    const couple = tenant('couple', 'w1', '2024-01-01', null, {
      personen_zeitraeume: [
        { einzug: '2024-01-01', auszug: null },
        { einzug: '2024-01-01', auszug: '2025-06-30' },
      ],
    });
    const tenants = [couple, tenant('b', 'w2', '2024-01-01')];

    expect(verteiler(tenants, nebenkosten(2)).couple).toEqual(['1 von 2 Wohnungen', '546 von 911 Miettagen']);
  });

  it('uses Rechentage on the 360-day basis', () => {
    // t1 180 Rechentage (Jan-Jun), t2 150 (Aug-Dec), t3 360; 690 in total
    const tenants = [
      tenant('t1', 'w1', '2024-01-01', '2025-06-30'),
      tenant('t2', 'w1', '2025-08-01'),
      tenant('t3', 'w2', '2024-01-01'),
    ];

    expect(verteiler(tenants, nebenkosten(2, { rechenbasis: '360_tage' }))).toMatchObject({
      t1: ['1 von 2 Whg. × 180/360 Tage', '180 von 690 Miettagen'],
      t3: ['1 von 2 Wohnungen', '360 von 690 Miettagen'],
    });
  });

  it('shows no share of the period for a tenant without move-in date', () => {
    const tenants = [tenant('none', 'w1', ''), tenant('b', 'w2', '2024-01-01')];

    expect(verteiler(tenants, nebenkosten(2)).none).toEqual(['1 von 2 Whg. × 0/365 Tage', '0 von 365 Miettagen']);
  });

  // The point of the column: a tenant recalculates the share from what is printed
  it.each(['kalendertage', '360_tage'] as const)('lets the tenant recalculate every share (%s)', rechenbasis => {
    const tenants = [
      tenant('a', 'w1', '2024-01-01', '2025-03-15'),
      tenant('b', 'w1', '2025-05-01'),
      tenant('c', 'w2', '2024-01-01'),
      tenant('d', 'w2', '2025-09-10'),
      tenant('e', 'w3', '2024-01-01'),
    ];
    const zahl = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

    for (const { wohnung, mieter } of Object.values(rows(tenants, nebenkosten(4, { rechenbasis })))) {
      const [, anzahl, part] = String(wohnung.distributionBasis).match(/^1 von (\d+) \S+(?: × (.+))?$/)!;
      let factor = 1;
      if (part?.endsWith('Tage')) {
        const [days, period] = part.replace(' Tage', '').split('/').map(zahl);
        factor = days / period;
      } else if (part) {
        factor = zahl(part.replace(' %', '')) / 100;
      }
      // A percentage is rounded to two decimals: at most 0,005 % of one apartment's 300 € = 1.5 ct
      expect(Math.abs((WOHNUNG_KOSTEN / zahl(anzahl)) * factor - wohnung.tenantShare)).toBeLessThan(0.02);

      const [, own, total] = String(mieter.distributionBasis).match(/^([\d.]+) von ([\d.]+) /)!;
      expect((zahl(own) / zahl(total)) * MIETER_KOSTEN).toBeCloseTo(mieter.tenantShare, 6);
    }
  });
});

describe('Verteiler for pro Fläche', () => {
  const HAUS_KOSTEN = 812.4;
  const flaeche = (gesamtFlaeche: number, overrides: Partial<Nebenkosten> = {}) =>
    ({
      startdatum: '2025-01-01',
      enddatum: '2025-12-31',
      nebenkostenart: ['Grundsteuer'],
      betrag: [HAUS_KOSTEN],
      berechnungsart: ['pro Fläche'],
      gesamtFlaeche,
      ...overrides,
    }) as unknown as Nebenkosten;
  const wohnt = (id: string, wohnung: string, einzug: string, auszug: string | null = null, extra: Partial<Mieter> = {}) =>
    tenant(id, wohnung, einzug, auszug, { Wohnungen: { name: wohnung, groesse: 80 }, ...extra } as Partial<Mieter>);
  const items = (tenants: Mieter[], nk: Nebenkosten) =>
    Object.fromEntries(tenants.map(t => [t.id, calculateTenantCosts(t, nk, tenants).costItems[0]]));
  const printed = (tenants: Mieter[], nk: Nebenkosten) =>
    Object.fromEntries(Object.entries(items(tenants, nk)).map(([id, item]) => [id, item.distributionBasis]));

  it('keeps the house area alone for a tenant who had the apartment all period', () => {
    expect(printed([wohnt('a', 'w1', '2024-01-01')], flaeche(320)).a).toBe('320 m²');
  });

  it('adds the apartment area and the days after a move-in during the period', () => {
    // 812.40 € × 80/320 × 184/365 = 102.38 €
    const { a } = items([wohnt('a', 'w1', '2025-07-01')], flaeche(320));

    expect(a.distributionBasis).toBe('80 von 320 × 184/365 Tage');
    expect(a.tenantShare).toBeCloseTo(102.38, 2);
  });

  it('gives each tenant of a change of tenant their own days', () => {
    const tenants = [wohnt('alt', 'w1', '2024-01-01', '2025-06-30'), wohnt('neu', 'w1', '2025-08-01')];

    expect(printed(tenants, flaeche(320))).toEqual({
      alt: '80 von 320 × 181/365 Tage',
      neu: '80 von 320 × 153/365 Tage',
    });
  });

  it('gives the WG share as a percentage', () => {
    const tenants = [wohnt('wg1', 'w1', '2024-01-01'), wohnt('wg2', 'w1', '2024-01-01')];

    expect(printed(tenants, flaeche(320)).wg1).toBe('80 von 320 × 50 %');
  });

  it('gives the percentage for contract areas', () => {
    // 18 and 30 of the apartment's 80 m²; the remaining 32 m² are vacancy
    const tenants = [
      wohnt('z1', 'w1', '2024-01-01', null, { vertragsflaeche: 18 }),
      wohnt('z2', 'w1', '2024-01-01', null, { vertragsflaeche: 30 }),
    ];

    expect(printed(tenants, flaeche(320))).toEqual({
      z1: '80 von 320 × 22,5 %',
      z2: '80 von 320 × 37,5 %',
    });
  });

  it('uses Rechentage on the 360-day basis and German number format', () => {
    const tenants = [wohnt('a', 'w1', '2025-07-01')];

    expect(printed(tenants, flaeche(1250.5, { rechenbasis: '360_tage' })).a).toBe('80 von 1.250,5 × 180/360 Tage');
  });

  it.each(['kalendertage', '360_tage'] as const)('lets the tenant recalculate every share (%s)', rechenbasis => {
    const tenants = [
      wohnt('a', 'w1', '2024-01-01', '2025-03-15'),
      wohnt('b', 'w1', '2025-05-01'),
      wohnt('c', 'w2', '2024-01-01'),
      wohnt('d', 'w2', '2025-09-10'),
      wohnt('e', 'w3', '2024-01-01'),
    ];
    const zahl = (text: string) => Number(text.replace(/\./g, '').replace(',', '.'));

    for (const item of Object.values(items(tenants, flaeche(320, { rechenbasis })))) {
      const [, eigene, gesamt, part] = String(item.distributionBasis).match(/^(?:(\S+) von )?(\S+) (?:m²|× (.+))$/)!;
      let expected = HAUS_KOSTEN * (80 / 320);
      if (part) {
        expect([zahl(eigene), zahl(gesamt)]).toEqual([80, 320]);
        if (part.endsWith('Tage')) {
          const [days, period] = part.replace(' Tage', '').split('/').map(zahl);
          expected *= days / period;
        } else {
          expected *= zahl(part.replace(' %', '')) / 100;
        }
      }
      // A percentage is rounded to two decimals: at most 0,005 % of one apartment's 203,10 € = 1 ct
      expect(Math.abs(expected - item.tenantShare)).toBeLessThan(0.02);
    }
  });
});

describe('Verteiler for nach Rechnung', () => {
  const rechnungNk = (overrides: Partial<Nebenkosten> = {}) =>
    ({
      startdatum: '2025-01-01',
      enddatum: '2025-12-31',
      nebenkostenart: ['Gartenpflege'],
      betrag: [220],
      berechnungsart: ['nach Rechnung'],
      ...overrides,
    }) as unknown as Nebenkosten;
  const rechnung = (mieter_id: string, betrag: number) =>
    ({ mieter_id, name: 'Gartenpflege', betrag }) as unknown as Rechnung;
  const item = (t: Mieter, rechnungen: Rechnung[], nk = rechnungNk()) =>
    calculateTenantCosts(t, nk, [t], undefined, rechnungen).costItems[0];

  it('stays empty (printed as "Rechnung") when the whole invoice is billed', () => {
    const a = item(tenant('a', 'w1', '2024-01-01'), [rechnung('a', 120)]);

    expect([a.distributionBasis, a.tenantShare]).toEqual(['-', 120]);
  });

  it('names the invoice amount and the days when the share is reduced', () => {
    // 120 € × 184/365 = 60.49 €
    const a = item(tenant('a', 'w1', '2025-07-01'), [rechnung('a', 120)]);

    expect(a.distributionBasis).toBe('184/365 Tage × Rg. 120,00\u00a0€');
    expect(a.tenantShare).toBeCloseTo(60.49, 2);
  });

  it('uses Rechentage on the 360-day basis', () => {
    const a = item(tenant('a', 'w1', '2025-07-01'), [rechnung('a', 120)], rechnungNk({ rechenbasis: '360_tage' }));

    expect(a.distributionBasis).toBe('180/360 Tage × Rg. 120,00\u00a0€');
    expect(a.tenantShare).toBeCloseTo(60, 6);
  });

  it('stays empty without an invoice and without a move-in date', () => {
    expect(item(tenant('a', 'w1', '2025-07-01'), []).distributionBasis).toBe('-');
    expect(item(tenant('b', 'w1', ''), [rechnung('b', 120)]).distributionBasis).toBe('-');
  });
});
