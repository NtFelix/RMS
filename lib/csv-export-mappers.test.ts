import {
  APARTMENT_CSV_HEADERS,
  FINANCE_CSV_HEADERS,
  HOUSE_CSV_HEADERS,
  TENANT_CSV_HEADERS,
  mapApartmentToCsvRow,
  mapFinanceToCsvRow,
  mapHouseToCsvRow,
  mapTenantToCsvRow,
} from './csv-export-mappers';
import { buildCsvContent } from './csv-export';

describe('finance CSV mapper', () => {
  it('exports the canonical 6 finance headers', () => {
    expect(FINANCE_CSV_HEADERS).toEqual([
      'Bezeichnung',
      'Wohnung',
      'Datum',
      'Betrag',
      'Typ',
      'Notiz',
    ]);
  });

  it('maps income and expense entries including optional fields', () => {
    expect(
      mapFinanceToCsvRow({
        name: 'Kaltmiete',
        Wohnungen: { name: 'WE 01' },
        datum: '2026-01-01',
        betrag: 950,
        ist_einnahmen: true,
        notiz: 'Pünktlich',
      })
    ).toEqual(['Kaltmiete', 'WE 01', '2026-01-01', '950', 'Einnahme', 'Pünktlich']);

    expect(
      mapFinanceToCsvRow({
        name: null,
        Wohnungen: null,
        datum: undefined,
        betrag: 0,
        ist_einnahmen: false,
        notiz: null,
      })
    ).toEqual(['', '', '', '0', 'Ausgabe', '']);
  });
});

describe('tenant CSV mapper', () => {
  it('exports the canonical 7 tenant headers including Status', () => {
    expect(TENANT_CSV_HEADERS).toEqual([
      'Name',
      'Email',
      'Telefon',
      'Wohnung',
      'Einzug',
      'Auszug',
      'Status',
    ]);
  });

  it('maps tenant rows with wohnungsMap lookup and default status fallback', () => {
    const wohnungsMap = { 'w-1': 'DG Links' };

    expect(
      mapTenantToCsvRow(
        {
          name: 'Anna Beispiel',
          email: 'anna@example.com',
          telefonnummer: '0170123456',
          wohnung_id: 'w-1',
          einzug: '2024-03-01',
          auszug: '2026-02-28',
          status: 'bewerber',
        },
        wohnungsMap
      )
    ).toEqual([
      'Anna Beispiel',
      'anna@example.com',
      '0170123456',
      'DG Links',
      '2024-03-01',
      '2026-02-28',
      'bewerber',
    ]);

    expect(
      mapTenantToCsvRow(
        {
          name: 'Ohne Wohnung',
          wohnung_id: 'unknown',
        },
        wohnungsMap
      )
    ).toEqual(['Ohne Wohnung', '', '', '', '', '', 'mieter']);

    expect(
      mapTenantToCsvRow(
        {
          name: null,
          wohnung_id: null,
        },
        wohnungsMap
      )
    ).toEqual(['', '', '', '', '', '', 'mieter']);
  });
});

describe('house CSV mapper', () => {
  it('exports the canonical 6 house headers', () => {
    expect(HOUSE_CSV_HEADERS).toEqual([
      'Haus',
      'Ort',
      'Größe (m²)',
      'Miete (€)',
      '€/m²',
      'Status',
    ]);
  });

  it('formats Ort using formatPlzOrt and computes occupancy status safely', () => {
    expect(
      mapHouseToCsvRow({
        name: 'Hauptstraße 1',
        plz: 1067,
        ort: 'Dresden',
        size: '420 m²',
        rent: '4.200 €',
        pricePerSqm: '10,00 €',
        totalApartments: 6,
        freeApartments: 2,
      })
    ).toEqual(['Hauptstraße 1', '01067 Dresden', '420 m²', '4.200 €', '10,00 €', '4/6 belegt']);

    expect(
      mapHouseToCsvRow({
        name: null,
        plz: null,
        ort: 'Berlin',
      })
    ).toEqual(['', 'Berlin', '', '', '', '0/0 belegt']);
  });
});

describe('apartment CSV mapper', () => {
  it('exports the canonical 6 apartment headers', () => {
    expect(APARTMENT_CSV_HEADERS).toEqual([
      'Name',
      'Größe (m²)',
      'Miete (€)',
      'Miete pro m²',
      'Haus',
      'Status',
    ]);
  });

  it('computes Miete pro m² when groesse is non-zero and guards against 0 or missing values', () => {
    expect(
      mapApartmentToCsvRow({
        name: 'WE 1',
        groesse: 75,
        miete: 900,
        Haeuser: { name: 'Haus A' },
        status: 'vermietet',
      })
    ).toEqual(['WE 1', '75', '900', '12.00', 'Haus A', 'vermietet']);

    expect(
      mapApartmentToCsvRow({
        name: 'WE Zero Size',
        groesse: 0,
        miete: 500,
        Haeuser: null,
        status: 'frei',
      })
    ).toEqual(['WE Zero Size', '0', '500', '', '', 'frei']);

    expect(
      mapApartmentToCsvRow({
        name: 'WE Zero Rent',
        groesse: 50,
        miete: 0,
        Haeuser: { name: 'Haus B' },
        status: 'frei',
      })
    ).toEqual(['WE Zero Rent', '50', '0', '0.00', 'Haus B', 'frei']);

    expect(
      mapApartmentToCsvRow({
        name: null,
        groesse: null,
        miete: undefined,
        Haeuser: undefined,
        status: null,
      })
    ).toEqual(['', '', '', '', '', '']);
  });
});

describe('formula injection through the mapped export rows', () => {
  it('defuses user-controlled text in tenant and finance exports but keeps phone numbers and negative amounts', () => {
    const tenantCsv = buildCsvContent(
      TENANT_CSV_HEADERS,
      [
        mapTenantToCsvRow(
          { name: '=HYPERLINK("http://evil.test","x")', email: '@evil', telefonnummer: '+49 30 1234567', wohnung_id: 'w1' },
          { w1: '-cmd|x' }
        ),
      ].map((row) => row)
    );
    const [, tenantRow] = tenantCsv.split('\n');
    expect(tenantRow).toBe(`"'=HYPERLINK(""http://evil.test"",""x"")",'@evil,+49 30 1234567,'-cmd|x,,,mieter`);

    const financeCsv = buildCsvContent(FINANCE_CSV_HEADERS, [
      mapFinanceToCsvRow({ name: '+SUM(A1)', betrag: -50.5, ist_einnahmen: false, notiz: '=1+1' }),
    ]);
    expect(financeCsv.split('\n')[1]).toBe("'+SUM(A1),,,-50.5,Ausgabe,'=1+1");
  });
});
