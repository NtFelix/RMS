/**
 * "pro Mieter" with the person count history of the tenancy ("Personen im Haushalt", `Mieter.personenzahl_verlauf`).
 *
 * The real calculation runs with nothing mocked. Every expected figure is worked out BY HAND (derivation next to each case), never
 * derived from running the code. Money is asserted to within 0.005 EUR. All names, IDs and amounts are synthetic.
 *
 * Year 2025 has 365 days: 01.01.-30.06. = 181 days, 01.07.-31.12. = 184 days. On the 360-day basis every month counts 30 Rechentage.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Mieter } from '@/lib/types';
import { gruppiereNachMietverhaeltnisImZeitraum } from '@/lib/abrechnung-mietverhaeltnis-laden';
import { fasseGemeinsameMietverhaeltnisseZusammen } from './abrechnung-mietverhaeltnis';
import { calculateProMieterDistribution } from './cost-calculations';
import { buildTenant } from './__fixtures__/abrechnung-builders';
import type { Rechenbasis } from './rechentage';

const APT = { name: 'Wohnung', groesse: 50 };
const EUR = 2; // toBeCloseTo(x, 2): |diff| < 0.005 EUR

type Verlauf = NonNullable<Mieter['personenzahl_verlauf']>;

const zeile = (id: string, einzug: string, auszug: string | null = null, extra: Partial<Mieter> = {}): Mieter => ({
  ...buildTenant(id, `apt-${id}`, APT, einzug, auszug, []),
  ...extra,
});

const mitVerlauf = (tenant: Mieter, verlauf: Verlauf): Mieter => ({ ...tenant, personenzahl_verlauf: verlauf });

const verteile = (tenants: Mieter[], kosten: number, basis: Rechenbasis = 'kalendertage', jahr = 2025) => {
  const verteilung = calculateProMieterDistribution(tenants, kosten, `${jahr}-01-01`, `${jahr}-12-31`, basis);
  return Object.fromEntries(Object.entries(verteilung).map(([id, { amount }]) => [id, amount]));
};

/** WG of three single tenants, all year (own apartments here, only the person-days matter). */
const wg = () => [zeile('w1', '2020-01-01'), zeile('w2', '2020-01-01'), zeile('w3', '2020-01-01')];

/** Couple with one contract, merged like the loader does (two rows, same tenancy and apartment). */
const paar = (verlauf?: Verlauf): Mieter => {
  const rows = [
    { ...buildTenant('p1', 'apt-p', APT, '2020-01-01', null, []), mietverhaeltnis_id: 'mv-p' },
    { ...buildTenant('p2', 'apt-p', APT, '2020-01-01', null, []), mietverhaeltnis_id: 'mv-p' },
  ];
  const merged = fasseGemeinsameMietverhaeltnisseZusammen(rows).tenants[0];
  expect(merged.personen_zeitraeume).toHaveLength(2);
  return verlauf ? mitVerlauf(merged, verlauf) : merged;
};

describe('calculateProMieterDistribution with personenzahl_verlauf', () => {
  describe('example of the feature planner: 900 EUR "pro Mieter", calendar days, 2025', () => {
    // WG: 3 single tenants x 365 = 1095 person-days. Couple (one contract, 2 rows) with history {01.01.: 2, 01.07.: 3}:
    // 181 x 2 + 184 x 3 = 362 + 552 = 914. Total 1095 + 914 = 2009 person-days.
    // WG tenant 900 x 365 / 2009 = 163.5142, all three 490.5426; couple 900 x 914 / 2009 = 409.4575 (sum 900).
    const verlauf: Verlauf = [{ gueltig_ab: '2025-01-01', anzahl: 2 }, { gueltig_ab: '2025-07-01', anzahl: 3 }];

    it('couple 409.46 EUR, WG 3 x 163.51 EUR = 490.54 EUR', () => {
      const ergebnis = verteile([...wg(), paar(verlauf)], 900);
      expect(ergebnis.w1).toBeCloseTo(163.5142, EUR);
      expect(ergebnis.w2).toBeCloseTo(163.5142, EUR);
      expect(ergebnis.w3).toBeCloseTo(163.5142, EUR);
      expect(ergebnis.w1 + ergebnis.w2 + ergebnis.w3).toBeCloseTo(490.5426, EUR);
      expect(ergebnis.p1).toBeCloseTo(409.4575, EUR);
      expect(ergebnis.w1 + ergebnis.w2 + ergebnis.w3 + ergebnis.p1).toBeCloseTo(900, 6);
    });

    it('without history the couple pays 900 x 730 / 1825 = 360.00 EUR (two persons all year)', () => {
      const ergebnis = verteile([...wg(), paar()], 900);
      expect(ergebnis.p1).toBeCloseTo(360, EUR);
      expect(ergebnis.w1).toBeCloseTo(900 * 365 / 1825, EUR);
    });

    it('an empty history or only invalid entries behave exactly like no history', () => {
      const ohne = verteile([...wg(), paar()], 900);
      expect(verteile([...wg(), paar([])], 900)).toEqual(ohne);
      expect(verteile([...wg(), paar([{ gueltig_ab: 'kein-datum', anzahl: 3 }, { gueltig_ab: '2025-07-01', anzahl: -1 }])], 900)).toEqual(ohne);
    });
  });

  it('unsorted entries are sorted by date', () => {
    // Same as above, entries given in reverse order: 914 person-days
    const verlauf: Verlauf = [{ gueltig_ab: '2025-07-01', anzahl: 3 }, { gueltig_ab: '2025-01-01', anzahl: 2 }];
    const ergebnis = verteile([...wg(), paar(verlauf)], 900);
    expect(ergebnis.p1).toBeCloseTo(409.4575, EUR);
  });

  describe('history starts inside the year: the tenant rows count before the first entry', () => {
    it('couple, entry 01.04. with 1 person: 90 days x 2 rows + 275 days x 1 person = 455', () => {
      // Couple (2 rows): 01.01.-31.03. = 31 + 28 + 31 = 90 days x 2 rows = 180; from 01.04.: 275 days x 1 person = 275. Total 455.
      // b1 365. Costs 820 EUR -> 1 EUR per person-day: couple 455, b1 365.
      const ergebnis = verteile([zeile('b1', '2020-01-01'), paar([{ gueltig_ab: '2025-04-01', anzahl: 1 }])], 820);
      expect(ergebnis.p1).toBeCloseTo(455, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('single tenant row: 59 days (01.01.-28.02.) x 1 + 306 days x 2 = 671', () => {
      const ergebnis = verteile([zeile('b1', '2020-01-01'), mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2025-03-01', anzahl: 2 }])], 1036);
      expect(ergebnis.t1).toBeCloseTo(671, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('an entry from before the period holds from the first day: 01.06.2024 with 2, 01.03.2025 with 1 -> 59 x 2 + 306 x 1 = 424', () => {
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2024-06-01', anzahl: 2 }, { gueltig_ab: '2025-03-01', anzahl: 1 }]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 789);
      expect(ergebnis.t1).toBeCloseTo(424, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('an entry after the period changes nothing: the rows count the whole year', () => {
      const ergebnis = verteile([zeile('b1', '2020-01-01'), paar([{ gueltig_ab: '2026-01-01', anzahl: 9 }])], 1095);
      expect(ergebnis.p1).toBeCloseTo(730, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });
  });

  describe('0 persons in a segment', () => {
    // {01.01.: 2, 01.07.: 0, 01.10.: 2}: 181 x 2 + 92 x 0 + 92 x 2 = 362 + 0 + 184 = 546. b1 365. Costs 911 -> 1 EUR per person-day.
    it('counts no days while the number is 0', () => {
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [
        { gueltig_ab: '2025-01-01', anzahl: 2 },
        { gueltig_ab: '2025-07-01', anzahl: 0 },
        { gueltig_ab: '2025-10-01', anzahl: 2 },
      ]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 911);
      expect(ergebnis.t1).toBeCloseTo(546, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('0 persons all year: the tenant bears nothing', () => {
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2025-01-01', anzahl: 0 }]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 500);
      expect(ergebnis.t1).toBe(0);
      expect(ergebnis.b1).toBeCloseTo(500, EUR);
    });
  });

  describe('360-day basis', () => {
    it('couple {01.01.: 2, 01.07.: 3}: 180 x 2 + 180 x 3 = 900 Rechentage, WG 3 x 360 = 1080; 900 EUR -> couple 409.09, WG tenant 163.64', () => {
      // Total 1980 Rechentage. Couple 900 x 900 / 1980 = 409.0909; WG tenant 900 x 360 / 1980 = 163.6364.
      const ergebnis = verteile([...wg(), paar([{ gueltig_ab: '2025-01-01', anzahl: 2 }, { gueltig_ab: '2025-07-01', anzahl: 3 }])], 900, '360_tage');
      expect(ergebnis.p1).toBeCloseTo(409.0909, EUR);
      expect(ergebnis.w1).toBeCloseTo(163.6364, EUR);
    });

    it.each(['2025-04-16', '2025-04-10'])(
      'a cut inside the month (%s) leaves no gap and no overlap: 105 x 1 + 255 x 2 = 615 of 975',
      gueltigAb => {
        // 01.01.-15.04. = 3 x 30 + 15 = 105 Rechentage. A cut on 10.04. is rounded like a move-out / move-in: the end of the first segment
        // (9.04.) and the start of the second (10.04.) share the Rechenpunkt after the 15th. So the 360 Rechentage of the year split 105 + 255.
        // b1 360. Costs 975 -> 1 EUR per person-day: t1 615, b1 360.
        const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2025-01-01', anzahl: 1 }, { gueltig_ab: gueltigAb, anzahl: 2 }]);
        const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 975, '360_tage');
        expect(ergebnis.t1).toBeCloseTo(615, EUR);
        expect(ergebnis.b1).toBeCloseTo(360, EUR);
      }
    );

    it('before the first entry the rows count: couple rows 2 x 90 Rechentage (Jan-Mar), then 1 person x 270 = 450 of 810', () => {
      // b1 360. Costs 810 -> 1 EUR per person-day: couple 450, b1 360.
      const ergebnis = verteile([zeile('b1', '2020-01-01'), paar([{ gueltig_ab: '2025-04-01', anzahl: 1 }])], 810, '360_tage');
      expect(ergebnis.p1).toBeCloseTo(450, EUR);
      expect(ergebnis.b1).toBeCloseTo(360, EUR);
    });
  });

  describe('tenant moves in or out inside the year: the history never extends the stay', () => {
    it('move-out 31.08.: 181 x 2 + 62 x 3 = 548 (the entry from 01.10. adds nothing)', () => {
      // 01.07.-31.08. = 31 + 31 = 62 days. b1 365. Costs 913 -> 1 EUR per person-day.
      const t1 = mitVerlauf(zeile('t1', '2020-01-01', '2025-08-31'), [
        { gueltig_ab: '2025-01-01', anzahl: 2 },
        { gueltig_ab: '2025-07-01', anzahl: 3 },
        { gueltig_ab: '2025-10-01', anzahl: 5 },
      ]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 913);
      expect(ergebnis.t1).toBeCloseTo(548, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('move-in 01.03.: 122 x 2 + 184 x 3 = 244 + 552 = 796 (no days before the move-in)', () => {
      // 01.03.-30.06. = 31 + 30 + 31 + 30 = 122 days. b1 365. Costs 1161 -> 1 EUR per person-day.
      const t1 = mitVerlauf(zeile('t1', '2025-03-01'), [{ gueltig_ab: '2025-01-01', anzahl: 2 }, { gueltig_ab: '2025-07-01', anzahl: 3 }]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 1161);
      expect(ergebnis.t1).toBeCloseTo(796, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('move-out on the day before an entry: the entry counts nothing', () => {
      // Move-out 30.06.: 181 x 2 = 362. The entry 01.07. with 9 persons adds nothing.
      const t1 = mitVerlauf(zeile('t1', '2020-01-01', '2025-06-30'), [{ gueltig_ab: '2025-01-01', anzahl: 2 }, { gueltig_ab: '2025-07-01', anzahl: 9 }]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 727);
      expect(ergebnis.t1).toBeCloseTo(362, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('a merged tenancy with change of person uses the earliest move-in to the latest move-out', () => {
      // p1 until 30.06. (181 days), p2 from 01.07. (184 days) merge to one stay 01.01.-31.12. (365 days); history {01.01.: 2} -> 730.
      const rows = [
        { ...zeile('p1', '2020-01-01', '2025-06-30'), wohnung_id: 'apt-p', mietverhaeltnis_id: 'mv-p' },
        { ...zeile('p2', '2025-07-01', null), wohnung_id: 'apt-p', mietverhaeltnis_id: 'mv-p' },
      ];
      const merged = mitVerlauf(fasseGemeinsameMietverhaeltnisseZusammen(rows).tenants[0], [{ gueltig_ab: '2025-01-01', anzahl: 2 }]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), merged], 1095);
      expect(ergebnis.p1).toBeCloseTo(730, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });
  });

  describe('segment ends are the day before the next entry (no off-by-one, no time zone shift)', () => {
    // t1 all year with {01.01.: 1, X: 2}; b1 365.
    it.each([
      // [X, days before X (x 1 person), days from X (x 2 persons)]
      ['2025-03-31 (day after the clocks go forward on 30.03.)', '2025-03-31', 89, 276],
      ['2025-10-27 (day after the clocks go back on 26.10.)', '2025-10-27', 299, 66],
      ['2025-01-02 (day after the first day)', '2025-01-02', 1, 364],
      ['2025-12-31 (last day)', '2025-12-31', 364, 1],
    ])('%s', (_name, x, davor, danach) => {
      expect(davor + danach).toBe(365);
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2025-01-01', anzahl: 1 }, { gueltig_ab: x, anzahl: 2 }]);
      const erwartet = davor + 2 * danach;
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], erwartet + 365);
      expect(ergebnis.t1).toBeCloseTo(erwartet, EUR);
      expect(ergebnis.b1).toBeCloseTo(365, EUR);
    });

    it('leap year 2024: entry 01.03. -> 60 days (01.01.-29.02.) x 1 + 306 x 2 = 672', () => {
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2024-03-01', anzahl: 2 }]);
      // Before the first entry the single row counts 1 person: 60 x 1; from 01.03.: 306 x 2. b1 366.
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 672 + 366, 'kalendertage', 2024);
      expect(ergebnis.t1).toBeCloseTo(672, EUR);
      expect(ergebnis.b1).toBeCloseTo(366, EUR);
    });

    it('two entries on the same day: the later one wins, the earlier one is an empty segment', () => {
      // {01.01.: 1, 01.07.: 5, 01.07.: 3} sorted stable -> 181 x 1 + (empty) + 184 x 3 = 733
      const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [
        { gueltig_ab: '2025-01-01', anzahl: 1 },
        { gueltig_ab: '2025-07-01', anzahl: 5 },
        { gueltig_ab: '2025-07-01', anzahl: 3 },
      ]);
      const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 733 + 365);
      expect(ergebnis.t1).toBeCloseTo(733, EUR);
    });
  });

  it('only tenants with a history change: tenants without one keep their person-days', () => {
    // b1 365 (rows), t1 365 x 3 = 1095 (3 persons all year). Costs 1460 -> 1 EUR per person-day.
    const t1 = mitVerlauf(zeile('t1', '2020-01-01'), [{ gueltig_ab: '2025-01-01', anzahl: 3 }]);
    const ergebnis = verteile([zeile('b1', '2020-01-01'), t1], 1460);
    expect(ergebnis.t1).toBeCloseTo(1095, EUR);
    expect(ergebnis.b1).toBeCloseTo(365, EUR);
  });

  it('does not change the input tenants', () => {
    const eingabe = [zeile('b1', '2020-01-01'), paar([{ gueltig_ab: '2025-07-01', anzahl: 3 }])];
    const kopie = JSON.parse(JSON.stringify(eingabe));
    verteile(eingabe, 900);
    expect(eingabe).toEqual(kopie);
  });
});

describe('loader and calculation together', () => {
  // Couple with one contract (rows a1, a2, tenancy mv-1) and a single tenant b1 (tenancy mv-2, one tenant row, 2 persons from 01.07.).
  // History of mv-1: {01.01.: 2, 01.07.: 3} -> 914 person-days; mv-2: {01.07.: 2}: 181 x 1 + 184 x 2 = 549; w1 365. Total 1828.
  const t = (id: string, wohnung: string): Mieter => ({ ...buildTenant(id, wohnung, APT, '2020-01-01', null, []) });
  const antworten: Record<string, unknown[]> = {
    Mieter_Mietverhaeltnis_Zuordnungen: [
      { mieter_id: 'a1', mietverhaeltnis_id: 'mv-1', gueltig_ab: '2020-01-01', gueltig_bis: null },
      { mieter_id: 'a2', mietverhaeltnis_id: 'mv-1', gueltig_ab: '2020-01-01', gueltig_bis: null },
      { mieter_id: 'b1', mietverhaeltnis_id: 'mv-2', gueltig_ab: '2020-01-01', gueltig_bis: null },
    ],
    Mieter_Mietverhaeltnisse_Personenzahl: [
      { mietverhaeltnis_id: 'mv-1', gueltig_ab: '2025-07-01', anzahl: 3 },
      { mietverhaeltnis_id: 'mv-1', gueltig_ab: '2025-01-01', anzahl: 2 },
      { mietverhaeltnis_id: 'mv-2', gueltig_ab: '2025-07-01', anzahl: 2 },
    ],
  };
  const supabase = {
    from: (table: string) => ({ select: () => ({ in: async () => ({ data: antworten[table] ?? [], error: null }) }) }),
  } as unknown as SupabaseClient;

  it('1828 person-days: couple 914, b1 549, w1 365; 1828 EUR -> 1 EUR per person-day', async () => {
    const daten = { tenants: [{ ...t('a1', 'apt-a') }, { ...t('a2', 'apt-a') }, t('b1', 'apt-b'), t('w1', 'apt-w')], rechnungen: [] };
    const ergebnis = await gruppiereNachMietverhaeltnisImZeitraum(supabase, daten, { startdatum: '2025-01-01', enddatum: '2025-12-31' });
    expect(ergebnis.tenants.map(x => x.id)).toEqual(['a1', 'b1', 'w1']);
    const verteilung = verteile(ergebnis.tenants, 1828);
    expect(verteilung.a1).toBeCloseTo(914, EUR);
    expect(verteilung.b1).toBeCloseTo(549, EUR);
    expect(verteilung.w1).toBeCloseTo(365, EUR);
  });
});
