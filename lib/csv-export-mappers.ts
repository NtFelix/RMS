import { formatPlzOrt } from '@/lib/address';
import type { CsvCellValue } from '@/lib/csv-export';

export interface FinanceCsvItem {
  name?: string | null;
  Wohnungen?: { name?: string | null } | null;
  datum?: string | null;
  betrag: number;
  ist_einnahmen: boolean;
  notiz?: string | null;
}

export const FINANCE_CSV_HEADERS = [
  'Bezeichnung',
  'Wohnung',
  'Datum',
  'Betrag',
  'Typ',
  'Notiz',
] as const;

export function mapFinanceToCsvRow(finance: FinanceCsvItem): CsvCellValue[] {
  return [
    finance.name ?? '',
    finance.Wohnungen?.name || '',
    finance.datum || '',
    finance.betrag.toString(),
    finance.ist_einnahmen ? 'Einnahme' : 'Ausgabe',
    finance.notiz || '',
  ];
}

export interface TenantCsvItem {
  name?: string | null;
  email?: string | null;
  telefonnummer?: string | null;
  wohnung_id?: string | null;
  einzug?: string | null;
  auszug?: string | null;
  status?: string | null;
}

export const TENANT_CSV_HEADERS = [
  'Name',
  'Email',
  'Telefon',
  'Wohnung',
  'Einzug',
  'Auszug',
  'Status',
] as const;

export function mapTenantToCsvRow(
  tenant: TenantCsvItem,
  wohnungsMap: Record<string, string>
): CsvCellValue[] {
  return [
    tenant.name ?? '',
    tenant.email || '',
    tenant.telefonnummer || '',
    tenant.wohnung_id ? wohnungsMap[tenant.wohnung_id] || '' : '',
    tenant.einzug || '',
    tenant.auszug || '',
    tenant.status || 'mieter',
  ];
}

export interface HouseCsvItem {
  name?: string | null;
  plz?: number | string | null;
  ort?: string | null;
  size?: string | null;
  rent?: string | null;
  pricePerSqm?: string | null;
  totalApartments?: number | null;
  freeApartments?: number | null;
}

export const HOUSE_CSV_HEADERS = [
  'Haus',
  'Ort',
  'Größe (m²)',
  'Miete (€)',
  '€/m²',
  'Status',
] as const;

export function mapHouseToCsvRow(house: HouseCsvItem): CsvCellValue[] {
  const totalApartments = house.totalApartments ?? 0;
  const freeApartments = house.freeApartments ?? 0;

  return [
    house.name ?? '',
    formatPlzOrt(house.plz, house.ort),
    house.size || '',
    house.rent || '',
    house.pricePerSqm || '',
    `${totalApartments - freeApartments}/${totalApartments} belegt`,
  ];
}

export interface ApartmentCsvItem {
  name?: string | null;
  groesse?: number | null;
  miete?: number | null;
  Haeuser?: { name?: string | null } | null;
  status?: string | null;
}

export const APARTMENT_CSV_HEADERS = [
  'Name',
  'Größe (m²)',
  'Miete (€)',
  'Miete pro m²',
  'Haus',
  'Status',
] as const;

export function mapApartmentToCsvRow(apartment: ApartmentCsvItem): CsvCellValue[] {
  const pricePerSqm =
    apartment.groesse != null && apartment.groesse !== 0 && apartment.miete != null
      ? (apartment.miete / apartment.groesse).toFixed(2)
      : '';

  return [
    apartment.name ?? '',
    apartment.groesse != null ? apartment.groesse.toString() : '',
    apartment.miete != null ? apartment.miete.toString() : '',
    pricePerSqm,
    apartment.Haeuser?.name || '',
    apartment.status || '',
  ];
}
