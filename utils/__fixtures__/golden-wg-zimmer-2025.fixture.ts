/**
 * Golden billing case for rooms (GH-33): a flat share whose contract areas come from the rooms.
 *
 * Every name, id and amount is invented. Asserted in ../abrechnung-golden-wg-zimmer.test.ts, the expected values there were
 * calculated independently with exact fractions (never taken from the code).
 *
 * House 200 m², 2 apartments, period 2025 (365 calendar days / 360 Rechentage):
 * - apt-wg 70 m²   flat share: room A 30 m², room B 10 m², kitchen 12 m², bath 8 m², hall 10 m² (common area 30 m²)
 * - apt-x 130 m²   one tenant all year (Grundsteuer 1300 €, Müll 250 €)
 *
 * Costs: Grundsteuer 2000 € "pro Fläche" (10 €/m²), Müll 500 € "pro Wohnung" (250 € per apartment).
 */
import type { Mieter, Nebenkosten } from '@/lib/types';
import type { Zimmer, ZimmerVertrag, ZimmerZuordnung } from '@/types/Zimmer';
import { buildTenant } from './abrechnung-builders';

export const PERIOD = { startdatum: '2025-01-01', enddatum: '2025-12-31' } as const;

export const HOUSE = { id: 'house-wg', area: 200, apartmentCount: 2 } as const;

export const APARTMENTS = {
  'apt-wg': { name: 'WG Musterstraße', groesse: 70 },
  'apt-x': { name: 'Wohnung X', groesse: 130 },
} as const;

export const COST_ITEMS = {
  grundsteuer: { name: 'Grundsteuer', betrag: 2000, berechnungsart: 'pro Fläche' },
  muell: { name: 'Müllabfuhr', betrag: 500, berechnungsart: 'pro Wohnung' },
} as const;

export type CostKey = keyof typeof COST_ITEMS;
export const COST_KEYS = Object.keys(COST_ITEMS) as CostKey[];

export type Rechenbasis = 'kalendertage' | '360_tage';

/** Nebenkosten of the house; `keys` restricts it to single cost items (to read the vacancy per item). */
export const buildNebenkosten = (rechenbasis: Rechenbasis, keys: readonly CostKey[] = COST_KEYS): Nebenkosten =>
  ({
    id: `nk-wg-${rechenbasis}`,
    startdatum: PERIOD.startdatum,
    enddatum: PERIOD.enddatum,
    nebenkostenart: keys.map(key => COST_ITEMS[key].name),
    betrag: keys.map(key => COST_ITEMS[key].betrag),
    berechnungsart: keys.map(key => COST_ITEMS[key].berechnungsart),
    zaehlerkosten: {},
    zaehlerverbrauch: {},
    haeuser_id: HOUSE.id,
    erstellt_von: 'user-test',
    gesamtFlaeche: HOUSE.area,
    anzahlWohnungen: HOUSE.apartmentCount,
    vorauszahlungs_art: 'soll',
    rechenbasis,
  }) as Nebenkosten;

/** Key date of the suggestion: all tenancies of the cases run on it. */
export const STICHTAG = '2025-03-01';

const zimmer = (id: string, name: string, flaeche: number, typ: Zimmer['typ']): Zimmer => ({ id, name, flaeche, typ });

/** Flat share 70 m²: A 30, B 10, kitchen 12, bath 8, hall 10. Common area 30 m², single rooms 40 m². */
export const ZIMMER_STANDARD: Zimmer[] = [
  zimmer('z-a', 'Zimmer A', 30, 'einzeln'),
  zimmer('z-b', 'Zimmer B', 10, 'einzeln'),
  zimmer('z-kueche', 'Küche', 12, 'gemeinschaft'),
  zimmer('z-bad', 'Bad', 8, 'gemeinschaft'),
  zimmer('z-flur', 'Flur', 10, 'gemeinschaft'),
];

/** Three equal rooms of 20 m² and 10 m² common area (70 m²): the common area does not divide evenly by three. */
export const ZIMMER_3X20: Zimmer[] = [
  zimmer('z-1', 'Zimmer 1', 20, 'einzeln'),
  zimmer('z-2', 'Zimmer 2', 20, 'einzeln'),
  zimmer('z-3', 'Zimmer 3', 20, 'einzeln'),
  zimmer('z-gem', 'Gemeinschaftsfläche', 10, 'gemeinschaft'),
];

/** Rooms 20, 15 and 15 m² and 20 m² common area (70 m²). Tenancy A has the rooms 1 and 2, tenancy B room 3. */
export const ZIMMER_20_15: Zimmer[] = [
  zimmer('z-1', 'Zimmer 1', 20, 'einzeln'),
  zimmer('z-2', 'Zimmer 2', 15, 'einzeln'),
  zimmer('z-3', 'Zimmer 3', 15, 'einzeln'),
  zimmer('z-gem', 'Gemeinschaftsfläche', 20, 'gemeinschaft'),
];

/** Tenancy as the suggestion needs it (no contract area stored yet). */
export const buildVertrag = (id: string, beginn: string, ende: string | null): ZimmerVertrag => ({ id, beginn, ende, flaeche: null });

/** Open-ended assignment of a room to a tenancy from the start of the tenancy. */
export const buildZuordnung = (zimmerId: string, mietverhaeltnisId: string, gueltigAb = '2024-01-01', gueltigBis: string | null = null): ZimmerZuordnung => ({
  id: `zu-${zimmerId}-${mietverhaeltnisId}`,
  zimmer_id: zimmerId,
  mietverhaeltnis_id: mietverhaeltnisId,
  gueltig_ab: gueltigAb,
  gueltig_bis: gueltigBis,
});

/** Tenant row of the flat share that belongs to a tenancy (contract area is set from the suggestion, not here). */
export const buildWgMieter = (id: string, mietverhaeltnisId: string, einzug: string, auszug: string | null): Mieter => ({
  ...buildTenant(id, 'apt-wg', APARTMENTS['apt-wg'], einzug, auszug, [['2025-01-01', '50']]),
  mietverhaeltnis_id: mietverhaeltnisId,
});

/** Tenant of apartment X (one tenant all year) completes the house. */
export const buildMieterX = (): Mieter => buildTenant('tenant-x', 'apt-x', APARTMENTS['apt-x'], '2020-01-01', null, [['2025-01-01', '80']]);
