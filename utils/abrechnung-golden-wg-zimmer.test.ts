/**
 * Golden test of the flat share with rooms (GH-33), end to end without mocks:
 *
 *   rooms -> berechneZimmerVorschlag -> vertragsflaeche of the tenants -> calculateCompleteTenantResult / calculateVacancyCosts
 *
 * Fixture: utils/__fixtures__/golden-wg-zimmer-2025.fixture.ts (house 200 m², flat share 70 m², apartment X 130 m²).
 * Every expected value is a literal number that was calculated independently of the code with exact fractions, for example
 * (split `gleich`, rooms A 30 m² and B 10 m², common area 30 m² -> A 45 m², B 25 m²):
 *   Grundsteuer 2000 € / 200 m² = 10 €/m²   -> A 45 m² = 450.00 €, B 25 m² = 250.00 €
 *   Müll 500 € pro Wohnung / 2 apartments   -> A 250 × 45/70 = 160.714286 €, B 250 × 25/70 = 89.285714 €
 *   B moves out 30.06. (181 of 365 days):    B 250 × 181/365 = 123.972603 €, vacancy 250 × 184/365 = 126.027397 €
 * If the code gives something else, the code is wrong: never adjust the numbers to the code.
 *
 * Money is asserted to within 0.0005 € (toBeCloseTo(x, 3)). Areas are exact (hundredths of m²).
 */
import type { Mieter } from '@/lib/types';
import type { Zimmer, ZimmerVertrag, ZimmerZuordnung, GemeinschaftsVerteilung } from '@/types/Zimmer';
import { calculateCompleteTenantResult, calculateVacancyCosts } from './abrechnung-calculations';
import { fasseGemeinsameMietverhaeltnisseZusammen } from './abrechnung-mietverhaeltnis';
import { computeWgFactorsByTenant } from './wg-cost-calculations';
import { berechneZimmerVorschlag } from './zimmer-aufteilung';
import {
  APARTMENTS,
  buildMieterX,
  buildNebenkosten,
  buildVertrag,
  buildWgMieter,
  buildZuordnung,
  COST_ITEMS,
  COST_KEYS,
  type CostKey,
  type Rechenbasis,
  STICHTAG,
  ZIMMER_20_15,
  ZIMMER_3X20,
  ZIMMER_STANDARD,
} from './__fixtures__/golden-wg-zimmer-2025.fixture';

const EUR = 3; // toBeCloseTo(x, 3): |diff| < 0.0005 €

// ---------------------------------------------------------------------------------------------------------------------
// Scenarios: rooms, assignments, tenancies and the tenant rows of the flat share
// ---------------------------------------------------------------------------------------------------------------------

interface Szenario {
  zimmer: Zimmer[];
  zuordnungen: ZimmerZuordnung[];
  vertraege: ZimmerVertrag[];
  mieter: Mieter[];
}

const VOLLES_JAHR: Szenario = {
  zimmer: ZIMMER_STANDARD,
  zuordnungen: [buildZuordnung('z-a', 'mv-a'), buildZuordnung('z-b', 'mv-b')],
  vertraege: [buildVertrag('mv-a', '2024-01-01', null), buildVertrag('mv-b', '2024-01-01', null)],
  mieter: [buildWgMieter('tenant-a', 'mv-a', '2024-01-01', null), buildWgMieter('tenant-b', 'mv-b', '2024-01-01', null)],
};

/** B moves out on 30.06.2025: tenancy and tenant row end on that day, the room assignment stays open. */
const B_BIS_30_06: Szenario = {
  ...VOLLES_JAHR,
  vertraege: [buildVertrag('mv-a', '2024-01-01', null), buildVertrag('mv-b', '2024-01-01', '2025-06-30')],
  mieter: [buildWgMieter('tenant-a', 'mv-a', '2024-01-01', null), buildWgMieter('tenant-b', 'mv-b', '2024-01-01', '2025-06-30')],
};

/** Room B is empty the whole year: only tenancy A exists. */
const B_LEER: Szenario = {
  zimmer: ZIMMER_STANDARD,
  zuordnungen: [buildZuordnung('z-a', 'mv-a')],
  vertraege: [buildVertrag('mv-a', '2024-01-01', null)],
  mieter: [buildWgMieter('tenant-a', 'mv-a', '2024-01-01', null)],
};

const DREI_ZIMMER: Szenario = {
  zimmer: ZIMMER_3X20,
  zuordnungen: [buildZuordnung('z-1', 'mv-a'), buildZuordnung('z-2', 'mv-b'), buildZuordnung('z-3', 'mv-c')],
  vertraege: [buildVertrag('mv-a', '2024-01-01', null), buildVertrag('mv-b', '2024-01-01', null), buildVertrag('mv-c', '2024-01-01', null)],
  mieter: [
    buildWgMieter('tenant-a', 'mv-a', '2024-01-01', null),
    buildWgMieter('tenant-b', 'mv-b', '2024-01-01', null),
    buildWgMieter('tenant-c', 'mv-c', '2024-01-01', null),
  ],
};

/** A rents two rooms (20 and 15 m²), B one room (15 m²), common area 20 m². */
const A_ZWEI_ZIMMER: Szenario = {
  zimmer: ZIMMER_20_15,
  zuordnungen: [buildZuordnung('z-1', 'mv-a'), buildZuordnung('z-2', 'mv-a'), buildZuordnung('z-3', 'mv-b')],
  vertraege: [buildVertrag('mv-a', '2024-01-01', null), buildVertrag('mv-b', '2024-01-01', null)],
  mieter: [buildWgMieter('tenant-a', 'mv-a', '2024-01-01', null), buildWgMieter('tenant-b', 'mv-b', '2024-01-01', null)],
};

// ---------------------------------------------------------------------------------------------------------------------
// Chain: suggestion -> contract area of the tenants -> Abrechnung
// ---------------------------------------------------------------------------------------------------------------------

interface Ergebnis {
  /** Suggested area per tenancy (m²). */
  flaeche: Record<string, number>;
  /** Share per tenant (merged tenancy: ID of the first row) and cost item. */
  anteile: Record<string, Record<CostKey, number>>;
  /** Vacancy of the flat share per cost item. */
  leerstand: Record<CostKey, number>;
  /** Billed to all tenants (flat share and apartment X) per cost item. */
  abgerechnet: Record<CostKey, number>;
}

const summe = (werte: number[]) => werte.reduce((a, b) => a + b, 0);

/**
 * Runs the Abrechnung like the billing run: merge tenancies, WG factors, per-tenant result, vacancy of the flat share.
 * `flaechen`: contract area per tenancy to set on the tenant rows (`vertragsflaeche`), `null` = not accepted.
 */
function rechne(mieter: Mieter[], flaechen: Record<string, number> | null, basis: Rechenbasis): Omit<Ergebnis, 'flaeche'> {
  const mitFlaeche = mieter.map(t => ({ ...t, vertragsflaeche: flaechen && t.mietverhaeltnis_id ? (flaechen[t.mietverhaeltnis_id] ?? null) : null }));
  const { tenants } = fasseGemeinsameMietverhaeltnisseZusammen([...mitFlaeche, buildMieterX()]);
  const nk = buildNebenkosten(basis);
  const wgFactors = computeWgFactorsByTenant(tenants, nk.startdatum, nk.enddatum, nk.rechenbasis);

  const anteile: Ergebnis['anteile'] = {};
  for (const t of tenants) {
    const result = calculateCompleteTenantResult(t, nk, tenants, [], [], undefined, 'scheduled', [], wgFactors);
    anteile[t.id] = Object.fromEntries(
      COST_KEYS.map(key => [key, result.operatingCosts.costItems.find(item => item.costName === COST_ITEMS[key].name)!.tenantShare])
    ) as Record<CostKey, number>;
  }

  const houseApartments = Object.entries(APARTMENTS).map(([id, apartment]) => ({ id, ...apartment }));
  const leerstandJeKosten = (key: CostKey) =>
    calculateVacancyCosts(buildNebenkosten(basis, [key]), tenants, houseApartments, wgFactors).apartments.find(a => a.apartmentId === 'apt-wg')?.amount ?? 0;
  const leerstand = Object.fromEntries(COST_KEYS.map(key => [key, leerstandJeKosten(key)])) as Record<CostKey, number>;

  // the vacancy of all items together is what the Abrechnung shows to the landlord
  const gesamt = calculateVacancyCosts(nk, tenants, houseApartments, wgFactors).total;
  expect(gesamt).toBeCloseTo(summe(COST_KEYS.map(key => leerstand[key])), EUR);

  const abgerechnet = Object.fromEntries(COST_KEYS.map(key => [key, summe(Object.values(anteile).map(a => a[key]))])) as Record<CostKey, number>;
  return { anteile, leerstand, abgerechnet };
}

function kette(szenario: Szenario, verteilung: GemeinschaftsVerteilung, basis: Rechenbasis): Ergebnis {
  const vorschlag = berechneZimmerVorschlag({
    wohnungsgroesse: APARTMENTS['apt-wg'].groesse,
    zimmer: szenario.zimmer,
    zuordnungen: szenario.zuordnungen,
    vertraege: szenario.vertraege,
    stichtag: STICHTAG,
    verteilung,
  });
  if (vorschlag.status !== 'vorschlag') throw new Error(`Kein Vorschlag: ${vorschlag.grund}`);
  const flaeche = Object.fromEntries(vorschlag.vertraege.map(v => [v.mietverhaeltnisId, v.flaeche]));
  return { flaeche, ...rechne(szenario.mieter, flaeche, basis) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Expected values (independent hand calculation with exact fractions)
// ---------------------------------------------------------------------------------------------------------------------

interface Erwartet {
  /** Tenancy ID -> suggested area in m². */
  flaeche: Record<string, number>;
  /** Tenant ID -> Grundsteuer, Müll. */
  anteile: Record<string, { grundsteuer: number; muell: number }>;
  leerstand: { grundsteuer: number; muell: number };
}

interface Fall {
  name: string;
  szenario: Szenario;
  verteilung: GemeinschaftsVerteilung;
  basis: Rechenbasis;
  erwartet: Erwartet;
}

const KAL = 'kalendertage' as const;
const T360 = '360_tage' as const;
const NULL_LEERSTAND = { grundsteuer: 0, muell: 0 };
/** Apartment X is not touched by the flat share: 130/200 × 2000 = 1300 €, 500 / 2 = 250 €. */
const X = { 'tenant-x': { grundsteuer: 1300, muell: 250 } };

const FAELLE: Fall[] = [
  // --- split gleich: A 30 + 15 = 45 m², B 10 + 15 = 25 m² ---
  {
    name: 'gleich, full year',
    szenario: VOLLES_JAHR, verteilung: 'gleich', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 45, 'mv-b': 25 },
      anteile: { 'tenant-a': { grundsteuer: 450, muell: 160.714286 }, 'tenant-b': { grundsteuer: 250, muell: 89.285714 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'gleich, full year, 360 basis',
    szenario: VOLLES_JAHR, verteilung: 'gleich', basis: T360,
    erwartet: {
      flaeche: { 'mv-a': 45, 'mv-b': 25 },
      anteile: { 'tenant-a': { grundsteuer: 450, muell: 160.714286 }, 'tenant-b': { grundsteuer: 250, muell: 89.285714 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'gleich, B moves out 30.06.2025, calendar days',
    szenario: B_BIS_30_06, verteilung: 'gleich', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 45, 'mv-b': 25 },
      anteile: { 'tenant-a': { grundsteuer: 450, muell: 160.714286 }, 'tenant-b': { grundsteuer: 123.972603, muell: 44.27593 }, ...X },
      leerstand: { grundsteuer: 126.027397, muell: 45.009785 },
    },
  },
  {
    name: 'gleich, B moves out 30.06.2025, 360 basis',
    szenario: B_BIS_30_06, verteilung: 'gleich', basis: T360,
    erwartet: {
      flaeche: { 'mv-a': 45, 'mv-b': 25 },
      anteile: { 'tenant-a': { grundsteuer: 450, muell: 160.714286 }, 'tenant-b': { grundsteuer: 125, muell: 44.642857 }, ...X },
      leerstand: { grundsteuer: 125, muell: 44.642857 },
    },
  },
  {
    name: 'gleich, room B empty',
    szenario: B_LEER, verteilung: 'gleich', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 45 },
      anteile: { 'tenant-a': { grundsteuer: 450, muell: 160.714286 }, ...X },
      leerstand: { grundsteuer: 250, muell: 89.285714 },
    },
  },
  {
    name: 'gleich, 3 × 20 m² + 10 m² common area',
    szenario: DREI_ZIMMER, verteilung: 'gleich', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 23.34, 'mv-b': 23.33, 'mv-c': 23.33 },
      anteile: {
        'tenant-a': { grundsteuer: 233.4, muell: 83.357143 },
        'tenant-b': { grundsteuer: 233.3, muell: 83.321429 },
        'tenant-c': { grundsteuer: 233.3, muell: 83.321429 },
        ...X,
      },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'gleich, A = 20 + 15 m², B = 15 m², common area 20 m²',
    szenario: A_ZWEI_ZIMMER, verteilung: 'gleich', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 48.34, 'mv-b': 21.66 },
      anteile: { 'tenant-a': { grundsteuer: 483.4, muell: 172.642857 }, 'tenant-b': { grundsteuer: 216.6, muell: 77.357143 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
  // --- split groesse: A 30 × 70/40 = 52.5 m², B 10 × 70/40 = 17.5 m² ---
  {
    name: 'groesse, full year',
    szenario: VOLLES_JAHR, verteilung: 'groesse', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 52.5, 'mv-b': 17.5 },
      anteile: { 'tenant-a': { grundsteuer: 525, muell: 187.5 }, 'tenant-b': { grundsteuer: 175, muell: 62.5 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'groesse, full year, 360 basis',
    szenario: VOLLES_JAHR, verteilung: 'groesse', basis: T360,
    erwartet: {
      flaeche: { 'mv-a': 52.5, 'mv-b': 17.5 },
      anteile: { 'tenant-a': { grundsteuer: 525, muell: 187.5 }, 'tenant-b': { grundsteuer: 175, muell: 62.5 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'groesse, B moves out 30.06.2025, calendar days',
    szenario: B_BIS_30_06, verteilung: 'groesse', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 52.5, 'mv-b': 17.5 },
      anteile: { 'tenant-a': { grundsteuer: 525, muell: 187.5 }, 'tenant-b': { grundsteuer: 86.780822, muell: 30.993151 }, ...X },
      leerstand: { grundsteuer: 88.219178, muell: 31.506849 },
    },
  },
  {
    name: 'groesse, B moves out 30.06.2025, 360 basis',
    szenario: B_BIS_30_06, verteilung: 'groesse', basis: T360,
    erwartet: {
      flaeche: { 'mv-a': 52.5, 'mv-b': 17.5 },
      anteile: { 'tenant-a': { grundsteuer: 525, muell: 187.5 }, 'tenant-b': { grundsteuer: 87.5, muell: 31.25 }, ...X },
      leerstand: { grundsteuer: 87.5, muell: 31.25 },
    },
  },
  {
    name: 'groesse, room B empty',
    szenario: B_LEER, verteilung: 'groesse', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 52.5 },
      anteile: { 'tenant-a': { grundsteuer: 525, muell: 187.5 }, ...X },
      leerstand: { grundsteuer: 175, muell: 62.5 },
    },
  },
  {
    name: 'groesse, 3 × 20 m² + 10 m² common area',
    szenario: DREI_ZIMMER, verteilung: 'groesse', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 23.34, 'mv-b': 23.33, 'mv-c': 23.33 },
      anteile: {
        'tenant-a': { grundsteuer: 233.4, muell: 83.357143 },
        'tenant-b': { grundsteuer: 233.3, muell: 83.321429 },
        'tenant-c': { grundsteuer: 233.3, muell: 83.321429 },
        ...X,
      },
      leerstand: NULL_LEERSTAND,
    },
  },
  {
    name: 'groesse, A = 20 + 15 m², B = 15 m², common area 20 m²',
    szenario: A_ZWEI_ZIMMER, verteilung: 'groesse', basis: KAL,
    erwartet: {
      flaeche: { 'mv-a': 49, 'mv-b': 21 },
      anteile: { 'tenant-a': { grundsteuer: 490, muell: 175 }, 'tenant-b': { grundsteuer: 210, muell: 75 }, ...X },
      leerstand: NULL_LEERSTAND,
    },
  },
];

describe('Golden flat share with rooms: rooms -> suggestion -> contract area -> Abrechnung', () => {
  describe.each(FAELLE)('$name', ({ szenario, verteilung, basis, erwartet }) => {
    const ergebnis = kette(szenario, verteilung, basis);

    it('suggests the hand-calculated contract area per tenancy', () => {
      expect(ergebnis.flaeche).toEqual(erwartet.flaeche);
    });

    it.each(Object.keys(erwartet.anteile))('%s pays the hand-calculated Grundsteuer and Müll', id => {
      expect(ergebnis.anteile[id].grundsteuer).toBeCloseTo(erwartet.anteile[id].grundsteuer, EUR);
      expect(ergebnis.anteile[id].muell).toBeCloseTo(erwartet.anteile[id].muell, EUR);
    });

    it('leaves the hand-calculated vacancy with the landlord', () => {
      expect(ergebnis.leerstand.grundsteuer).toBeCloseTo(erwartet.leerstand.grundsteuer, EUR);
      expect(ergebnis.leerstand.muell).toBeCloseTo(erwartet.leerstand.muell, EUR);
    });

    it('has no tenant other than the expected ones', () => {
      expect(Object.keys(ergebnis.anteile).sort()).toEqual(Object.keys(erwartet.anteile).sort());
    });

    it.each(COST_KEYS)('conserves the money of %s: tenants + vacancy = total', key => {
      expect(ergebnis.abgerechnet[key] + ergebnis.leerstand[key]).toBeCloseTo(COST_ITEMS[key].betrag, EUR);
    });
  });

  describe('per-room effective areas (each room its own tenancy: rooms 20, 15, 15 m², common area 20 m²)', () => {
    const jedesZimmerEinzeln = {
      zimmer: ZIMMER_20_15,
      zuordnungen: [buildZuordnung('z-1', 'mv-1'), buildZuordnung('z-2', 'mv-2'), buildZuordnung('z-3', 'mv-3')],
      vertraege: [buildVertrag('mv-1', '2024-01-01', null), buildVertrag('mv-2', '2024-01-01', null), buildVertrag('mv-3', '2024-01-01', null)],
    };
    const flaechen = (verteilung: GemeinschaftsVerteilung) => {
      const v = berechneZimmerVorschlag({ wohnungsgroesse: 70, ...jedesZimmerEinzeln, stichtag: STICHTAG, verteilung });
      if (v.status !== 'vorschlag') throw new Error(v.grund);
      return v.vertraege.map(x => x.flaeche);
    };

    // gleich: 20 + 20/3 = 26.666.., 15 + 6.666.. = 21.666.. (twice): rounded down 26.66 / 21.66 / 21.66, two hundredths missing -> first two rooms
    it('gleich: 26.67 / 21.67 / 21.66 m² (missing hundredths to the first rooms)', () => {
      expect(flaechen('gleich')).toEqual([26.67, 21.67, 21.66]);
    });

    // groesse: 20 × 70/50 = 28, 15 × 70/50 = 21 (twice): exact, nothing to distribute
    it('groesse: 28 / 21 / 21 m²', () => {
      expect(flaechen('groesse')).toEqual([28, 21, 21]);
    });
  });

  describe('rooms without accepted suggestion: exactly the result of today (equal split per day)', () => {
    // Equal split: Grundsteuer 700 € and Müll 250 € of the flat share are divided by the persons present each day.
    //   full year: 350 € / 125 € each
    //   B out 30.06. (181 of 365 days both, 184 days only A): A 700 × (181/365 / 2 + 184/365) = 526.438356, B 700 × 181/365 / 2 = 173.561644;
    //   Müll A 250 × 274.5/365 = 188.013699, B 61.986301. 360 basis: A 3/4, B 1/4 of the year.
    const OHNE_FLAECHE = [
      { name: 'full year', szenario: VOLLES_JAHR, basis: KAL, a: [350, 125], b: [350, 125] },
      { name: 'B out 30.06., calendar days', szenario: B_BIS_30_06, basis: KAL, a: [526.438356, 188.013699], b: [173.561644, 61.986301] },
      { name: 'B out 30.06., 360 basis', szenario: B_BIS_30_06, basis: T360, a: [525, 187.5], b: [175, 62.5] },
    ] as const;

    it.each(OHNE_FLAECHE)('$name: equal split although rooms exist', ({ szenario, basis, a, b }) => {
      // the suggestion exists but is not accepted: the tenants keep no area
      expect(berechneZimmerVorschlag({
        wohnungsgroesse: 70, zimmer: szenario.zimmer, zuordnungen: szenario.zuordnungen, vertraege: szenario.vertraege, stichtag: STICHTAG, verteilung: 'gleich',
      }).status).toBe('vorschlag');

      const ergebnis = rechne(szenario.mieter, null, basis);
      expect(ergebnis.anteile['tenant-a'].grundsteuer).toBeCloseTo(a[0], EUR);
      expect(ergebnis.anteile['tenant-a'].muell).toBeCloseTo(a[1], EUR);
      expect(ergebnis.anteile['tenant-b'].grundsteuer).toBeCloseTo(b[0], EUR);
      expect(ergebnis.anteile['tenant-b'].muell).toBeCloseTo(b[1], EUR);
      expect(ergebnis.leerstand).toEqual({ grundsteuer: 0, muell: 0 });
      expect(ergebnis.anteile['tenant-x']).toEqual({ grundsteuer: 1300, muell: 250 });
    });

    it('an area accepted for A only (B none) changes nothing while both live there: equal split 350 € / 125 € each', () => {
      // `restflaeche_verteilen` is off, so one present tenant without area makes the day split equally
      const ergebnis = rechne(VOLLES_JAHR.mieter, { 'mv-a': 45 }, KAL);
      expect(ergebnis.anteile['tenant-a'].grundsteuer).toBeCloseTo(350, EUR);
      expect(ergebnis.anteile['tenant-b'].grundsteuer).toBeCloseTo(350, EUR);
      expect(ergebnis.anteile['tenant-a'].muell).toBeCloseTo(125, EUR);
      expect(ergebnis.anteile['tenant-b'].muell).toBeCloseTo(125, EUR);
    });

    // B out 30.06., only A accepted: Jan-Jun (181 days) equal split 350 € per year, Jul-Dec (184 days) A alone with 45 of 70 m²
    //   A: 350 × 181/365 + 450 × 184/365 = 400.410959 € (the rest of the empty room is vacancy), B: 350 × 181/365 = 173.561644 €
    it('an area accepted for A only, B moves out: A bears only its 45 m² once alone, vacancy 126.027397 €', () => {
      const ergebnis = rechne(B_BIS_30_06.mieter, { 'mv-a': 45 }, KAL);
      expect(ergebnis.anteile['tenant-a'].grundsteuer).toBeCloseTo(400.410959, EUR);
      expect(ergebnis.anteile['tenant-b'].grundsteuer).toBeCloseTo(173.561644, EUR);
      expect(ergebnis.leerstand.grundsteuer).toBeCloseTo(126.027397, EUR);
    });
  });

  describe('no suggestion', () => {
    it('one single room only (A 30 m² + common area): keine_wg, the settlement stays as it is', () => {
      const [, , ...gemeinschaft] = ZIMMER_STANDARD; // without room B
      const vorschlag = berechneZimmerVorschlag({
        wohnungsgroesse: 70, zimmer: [ZIMMER_STANDARD[0], ...gemeinschaft], zuordnungen: [buildZuordnung('z-a', 'mv-a')],
        vertraege: [buildVertrag('mv-a', '2024-01-01', null)], stichtag: STICHTAG, verteilung: 'gleich',
      });
      expect(vorschlag).toEqual({ status: 'kein_vorschlag', grund: 'keine_wg' });
    });

    it('three-room flat share with room 3 missing (50 of 70 m²): flaeche_passt_nicht, difference -20 m²', () => {
      const vorschlag = berechneZimmerVorschlag({
        wohnungsgroesse: 70, zimmer: ZIMMER_3X20.filter(z => z.id !== 'z-3'), zuordnungen: DREI_ZIMMER.zuordnungen,
        vertraege: DREI_ZIMMER.vertraege, stichtag: STICHTAG, verteilung: 'gleich',
      });
      expect(vorschlag).toEqual({ status: 'kein_vorschlag', grund: 'flaeche_passt_nicht', differenz: -20 });
    });

    it('rooms larger than the apartment (75 of 70 m²): flaeche_passt_nicht, difference +5 m²', () => {
      const zimmer = ZIMMER_3X20.map(z => (z.id === 'z-gem' ? { ...z, flaeche: 15 } : z));
      const vorschlag = berechneZimmerVorschlag({
        wohnungsgroesse: 70, zimmer, zuordnungen: DREI_ZIMMER.zuordnungen, vertraege: DREI_ZIMMER.vertraege, stichtag: STICHTAG, verteilung: 'groesse',
      });
      expect(vorschlag).toEqual({ status: 'kein_vorschlag', grund: 'flaeche_passt_nicht', differenz: 5 });
    });
  });

  describe('couple in one tenancy', () => {
    // Tenancy A has two tenant rows (a couple) and the room A: it is settled together with the area of A (45 m²), exactly as
    // a single tenant. "pro Wohnung" and "pro Fläche" do not depend on the number of persons.
    const mieter = [
      buildWgMieter('tenant-a1', 'mv-a', '2024-01-01', null),
      buildWgMieter('tenant-a2', 'mv-a', '2024-01-01', null),
      buildWgMieter('tenant-b', 'mv-b', '2024-01-01', null),
    ];
    const paar = (verteilung: GemeinschaftsVerteilung) => {
      const v = berechneZimmerVorschlag({
        wohnungsgroesse: 70, zimmer: VOLLES_JAHR.zimmer, zuordnungen: VOLLES_JAHR.zuordnungen, vertraege: VOLLES_JAHR.vertraege, stichtag: STICHTAG, verteilung,
      });
      if (v.status !== 'vorschlag') throw new Error(v.grund);
      const flaechen = Object.fromEntries(v.vertraege.map(x => [x.mietverhaeltnisId, x.flaeche]));
      return { flaechen, ...rechne(mieter, flaechen, KAL) };
    };

    it('gleich: the couple is one settlement with 45 m² (450.00 € / 160.714286 €), B pays 250.00 € / 89.285714 €', () => {
      const ergebnis = paar('gleich');
      expect(ergebnis.flaechen).toEqual({ 'mv-a': 45, 'mv-b': 25 });
      expect(Object.keys(ergebnis.anteile).sort()).toEqual(['tenant-a1', 'tenant-b', 'tenant-x']);
      expect(ergebnis.anteile['tenant-a1'].grundsteuer).toBeCloseTo(450, EUR);
      expect(ergebnis.anteile['tenant-a1'].muell).toBeCloseTo(160.714286, EUR);
      expect(ergebnis.anteile['tenant-b'].grundsteuer).toBeCloseTo(250, EUR);
      expect(ergebnis.anteile['tenant-b'].muell).toBeCloseTo(89.285714, EUR);
      expect(ergebnis.leerstand).toEqual({ grundsteuer: 0, muell: 0 });
    });

    it('groesse: the couple pays 52.5 m² (525.00 € / 187.50 €), B 17.5 m² (175.00 € / 62.50 €)', () => {
      const ergebnis = paar('groesse');
      expect(ergebnis.anteile['tenant-a1'].grundsteuer).toBeCloseTo(525, EUR);
      expect(ergebnis.anteile['tenant-a1'].muell).toBeCloseTo(187.5, EUR);
      expect(ergebnis.anteile['tenant-b'].grundsteuer).toBeCloseTo(175, EUR);
      expect(ergebnis.anteile['tenant-b'].muell).toBeCloseTo(62.5, EUR);
    });
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Property test: fixed list of deterministic combinations (own small seeded generator, no Math.random)
// ---------------------------------------------------------------------------------------------------------------------

/** mulberry32: small deterministic generator, same sequence on every run. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Kombination {
  /** Areas of the single rooms and of the common rooms in hundredths of m². */
  einzeln: number[];
  gemeinschaft: number[];
}

const KOMBINATIONEN: Kombination[] = (() => {
  const zufall = seededRandom(20250101);
  const ganzzahl = (von: number, bis: number) => von + Math.floor(zufall() * (bis - von + 1));
  const liste: Kombination[] = [];
  for (let i = 0; i < 300; i++) {
    const anzahlEinzeln = ganzzahl(2, 7);
    const anzahlGemeinschaft = ganzzahl(0, 4);
    // every 5th combination: equal single rooms (the case where `gleich` must give equal areas)
    const gleicheZimmer = i % 5 === 0;
    const einheit = ganzzahl(600, 2500);
    liste.push({
      einzeln: Array.from({ length: anzahlEinzeln }, () => (gleicheZimmer ? einheit : ganzzahl(600, 2500))),
      gemeinschaft: Array.from({ length: anzahlGemeinschaft }, () => ganzzahl(100, 1800)),
    });
  }
  return liste;
})();

describe('Property test: effective areas of single rooms (300 deterministic combinations, both splits)', () => {
  it('uses a fixed list of at least 200 combinations', () => {
    expect(KOMBINATIONEN.length).toBeGreaterThanOrEqual(200);
  });

  describe.each<GemeinschaftsVerteilung>(['gleich', 'groesse'])('verteilung %s', verteilung => {
    it('keeps the invariants for every combination', () => {
      for (const [index, k] of KOMBINATIONEN.entries()) {
        const einzeln = k.einzeln.map((h, i) => ({ id: `e${i}`, name: `Zimmer ${i}`, flaeche: h / 100, typ: 'einzeln' as const }));
        const gemeinschaft = k.gemeinschaft.map((h, i) => ({ id: `g${i}`, name: `Gemeinschaft ${i}`, flaeche: h / 100, typ: 'gemeinschaft' as const }));
        const summeEinzeln = summe(k.einzeln);
        const summeGemeinschaft = summe(k.gemeinschaft);
        const wohnung = summeEinzeln + summeGemeinschaft;

        // every single room its own tenancy: the tenancy area is the effective area of the room
        const vorschlag = berechneZimmerVorschlag({
          wohnungsgroesse: wohnung / 100,
          zimmer: [...einzeln, ...gemeinschaft],
          zuordnungen: einzeln.map(z => buildZuordnung(z.id, `mv-${z.id}`)),
          vertraege: einzeln.map(z => buildVertrag(`mv-${z.id}`, '2024-01-01', null)),
          stichtag: STICHTAG,
          verteilung,
        });
        if (vorschlag.status !== 'vorschlag') throw new Error(`Combination ${index}: ${vorschlag.grund}`);
        const effektiv = vorschlag.vertraege.map(v => v.flaeche);
        const label = `combination ${index} (${verteilung}): rooms ${k.einzeln.join('/')}, common ${k.gemeinschaft.join('/')}`;

        // 1. the effective areas add up to the apartment size in hundredths, no vacancy appears
        expect({ label, hundertstel: Math.round(summe(effektiv) * 100) }).toEqual({ label, hundertstel: wohnung });
        expect(vorschlag.leerstand).toBe(0);

        effektiv.forEach((flaeche, i) => {
          // 2. no area below the room area
          expect(flaeche * 100 >= k.einzeln[i] - 1e-6).toBe(true);
          // 3. within 0.01 m² of the exact value (independent floating point formula)
          const exakt = verteilung === 'gleich'
            ? (k.einzeln[i] + summeGemeinschaft / k.einzeln.length) / 100
            : (k.einzeln[i] * wohnung) / summeEinzeln / 100;
          expect(Math.abs(flaeche - exakt)).toBeLessThanOrEqual(0.01 + 1e-9);
        });

        // 4. gleich: rooms of the same area differ by at most 0.01 m²
        if (verteilung === 'gleich') {
          k.einzeln.forEach((a, i) => {
            k.einzeln.forEach((b, j) => {
              if (a === b) expect(Math.abs(effektiv[i] - effektiv[j])).toBeLessThanOrEqual(0.01 + 1e-9);
            });
          });
        }
      }
    });
  });
});
