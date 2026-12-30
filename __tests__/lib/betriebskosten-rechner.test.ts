import {
  applyGlobalUmlageschluessel,
  berechneBetriebskosten,
  berechneTageInklusive,
  bewerteKostenProQm,
  createDefaultInput,
  createEmptyInput,
  formatEuro,
  parseDeNumber,
  roundCurrency,
  type BetriebskostenRechnerInput,
} from '@/lib/tools/betriebskosten-rechner';

describe('betriebskosten-rechner', () => {
  describe('berechneBetriebskosten – Standardbeispiel', () => {
    it('berechnet das vorbelegte Beispiel exakt und erzeugt eine Nachzahlung', () => {
      const input = createDefaultInput();
      const result = berechneBetriebskosten(input);

      expect(result.positionen).toHaveLength(8);
      expect(result.warnungen).toEqual([]);
      expect(result.zeitfaktor).toBe(1);
      expect(result.effektiveMonate).toBe(12);

      // Einzelpositionen prüfen
      const byId = Object.fromEntries(result.positionen.map((p) => [p.id, p.wohnungsanteil]));
      expect(byId.heizung).toBe(1050); // 5600 * (75/400)
      expect(byId.wasser).toBe(400); // 1600 * (2/8)
      expect(byId.muell).toBe(270); // 1080 * (2/8)
      expect(byId.grundsteuer).toBe(270); // 1440 * (75/400)
      expect(byId.versicherung).toBe(300); // 1600 * (75/400)
      expect(byId.hausmeister).toBe(360); // 1800 * (1/5)
      expect(byId.allgemeinstrom).toBe(96); // 480 * (1/5)
      expect(byId.sonstige).toBe(60); // 320 * (75/400)

      expect(result.gesamtkostenWohnung).toBe(2806);
      expect(result.summeVorauszahlungen).toBe(2640); // 220 * 12
      expect(result.saldo).toBe(166);
      expect(result.ergebnisTyp).toBe('nachzahlung');
      expect(result.kostenProMonat).toBe(roundCurrency(2806 / 12));
      expect(result.kostenProQmMonat).toBe(roundCurrency(2806 / 75 / 12));
    });
  });

  describe('Umlageschlüssel', () => {
    it('berechnet alle vier Umlageschlüssel korrekt', () => {
      const input: BetriebskostenRechnerInput = {
        objekt: {
          gesamtflaecheQm: 500,
          wohnungsflaecheQm: 100, // 20 %
          gesamtpersonen: 10,
          personenWohnung: 3, // 30 %
          anzahlWohnungen: 4, // 25 %
          abrechnungszeitraumTage: 365,
          nutzungstage: 365,
          monatlicheVorauszahlung: 100,
          vorauszahlungMonate: 12,
        },
        kostenpositionen: [
          {
            id: 'heizung',
            label: 'Heizung',
            betrkvRef: '§ 2 Nr. 4 BetrKV',
            gesamtkosten: 1000,
            umlageschluessel: 'flaeche',
          },
          {
            id: 'wasser',
            label: 'Wasser',
            betrkvRef: '§ 2 Nr. 2 BetrKV',
            gesamtkosten: 1000,
            umlageschluessel: 'person',
          },
          {
            id: 'muell',
            label: 'Müll',
            betrkvRef: '§ 2 Nr. 8 BetrKV',
            gesamtkosten: 1000,
            umlageschluessel: 'wohnung',
          },
          {
            id: 'sonstige',
            label: 'Direktverbrauch',
            betrkvRef: '§ 2 Nr. 17 BetrKV',
            gesamtkosten: 450,
            umlageschluessel: 'verbrauch',
          },
        ],
      };

      const result = berechneBetriebskosten(input);
      expect(result.positionen.map((p) => p.wohnungsanteil)).toEqual([200, 300, 250, 450]);
      expect(result.gesamtkostenWohnung).toBe(1200);
      expect(result.summeVorauszahlungen).toBe(1200);
      expect(result.saldo).toBe(0);
      expect(result.ergebnisTyp).toBe('ausgeglichen');
    });

    it('setzt globalen Umlageschlüssel auf alle Positionen', () => {
      const input = createDefaultInput();
      const updated = applyGlobalUmlageschluessel(input.kostenpositionen, 'wohnung');
      expect(updated.every((pos) => pos.umlageschluessel === 'wohnung')).toBe(true);
      // Original bleibt unverändert
      expect(input.kostenpositionen[0].umlageschluessel).toBe('flaeche');
    });
  });

  describe('Teilzeitraum & Guthaben vs. Nachzahlung', () => {
    it('kürzt zeitabhängige Positionen anteilig nach Tagen, aber nicht direkte Verbrauchskosten', () => {
      const input: BetriebskostenRechnerInput = {
        objekt: {
          gesamtflaecheQm: 400,
          wohnungsflaecheQm: 100, // 25 %
          gesamtpersonen: 4,
          personenWohnung: 1, // 25 %
          anzahlWohnungen: 4, // 25 %
          abrechnungszeitraumTage: 360,
          nutzungstage: 180, // exakt 50 %
          monatlicheVorauszahlung: 100,
          vorauszahlungMonate: 6,
        },
        kostenpositionen: [
          {
            id: 'grundsteuer',
            label: 'Grundsteuer',
            betrkvRef: '§ 2 Nr. 1 BetrKV',
            gesamtkosten: 1600, // 25 % = 400, 50 % Zeit = 200
            umlageschluessel: 'flaeche',
          },
          {
            id: 'heizung',
            label: 'Heizung',
            betrkvRef: '§ 2 Nr. 4/5 BetrKV',
            gesamtkosten: 300, // direkt, keine Zeitkürzung
            umlageschluessel: 'verbrauch',
          },
        ],
      };

      const result = berechneBetriebskosten(input);
      expect(result.zeitfaktor).toBe(0.5);
      expect(result.effektiveMonate).toBe(6);
      expect(result.positionen[0].wohnungsanteil).toBe(200);
      expect(result.positionen[1].wohnungsanteil).toBe(300);
      expect(result.positionen[1].zeitfaktor).toBe(1);
      expect(result.gesamtkostenWohnung).toBe(500);
      expect(result.summeVorauszahlungen).toBe(600);
      expect(result.saldo).toBe(-100);
      expect(result.ergebnisTyp).toBe('guthaben');
      expect(result.kostenProMonat).toBe(roundCurrency(500 / 6));
      expect(result.kostenProQmMonat).toBe(roundCurrency(500 / 100 / 6));
    });

    it('erkennt ein Guthaben bei höheren Vorauszahlungen', () => {
      const input = createDefaultInput();
      input.objekt.monatlicheVorauszahlung = 300; // 3.600 € vs 2.806 €
      const result = berechneBetriebskosten(input);
      expect(result.summeVorauszahlungen).toBe(3600);
      expect(result.saldo).toBe(-794);
      expect(result.ergebnisTyp).toBe('guthaben');
    });
  });

  describe('Edge-Cases & Validierungshinweise', () => {
    it('verhindert Division durch 0 bei 0 m², 0 Personen und 0 Wohnungen', () => {
      const input = createEmptyInput();
      input.kostenpositionen[0].gesamtkosten = 1000; // flaeche
      input.kostenpositionen[1].gesamtkosten = 500; // person
      input.kostenpositionen[5].gesamtkosten = 400; // wohnung

      const result = berechneBetriebskosten(input);
      expect(result.gesamtkostenWohnung).toBe(0);
      expect(result.kostenProQmMonat).toBeNull();
      expect(Number.isFinite(result.saldo)).toBe(true);
      expect(result.warnungen).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Gesamtfläche ist 0 m²'),
          expect.stringContaining('Gesamtpersonen sind 0'),
          expect.stringContaining('Anzahl Wohnungen ist 0'),
        ])
      );
    });

    it('behandelt negative Eingaben sicher als 0 und meldet Warnungen', () => {
      const input = createDefaultInput();
      input.objekt.wohnungsflaecheQm = -50;
      input.kostenpositionen[0].gesamtkosten = -1000;

      const result = berechneBetriebskosten(input);
      expect(result.positionen[0].ausgangsbetrag).toBe(0);
      expect(result.positionen[0].wohnungsanteil).toBe(0);
      expect(result.warnungen).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Negative Objekt- oder Vorauszahlungswerte'),
          expect.stringContaining('Negative Kostenpositionen'),
        ])
      );
    });

    it('begrenzt Nutzungstage auf den Abrechnungszeitraum und warnt bei 0 Tagen', () => {
      const overInput = createDefaultInput();
      overInput.objekt.nutzungstage = 400;
      const overResult = berechneBetriebskosten(overInput);
      expect(overResult.zeitfaktor).toBe(1);
      expect(overResult.warnungen).toEqual(
        expect.arrayContaining([expect.stringContaining('Nutzungsdauer wurde auf den angegebenen Abrechnungszeitraum begrenzt')])
      );

      const zeroPeriodInput = createDefaultInput();
      zeroPeriodInput.objekt.abrechnungszeitraumTage = 0;
      const zeroPeriodResult = berechneBetriebskosten(zeroPeriodInput);
      expect(zeroPeriodResult.zeitfaktor).toBe(0);
      expect(zeroPeriodResult.kostenProMonat).toBeNull();
      expect(zeroPeriodResult.warnungen).toEqual(
        expect.arrayContaining([expect.stringContaining('mindestens 1 Tag')])
      );
    });

    it('warnt, wenn Wohnungsfläche oder Personen größer als Gebäudewerte sind', () => {
      const input = createDefaultInput();
      input.objekt.wohnungsflaecheQm = 500;
      input.objekt.personenWohnung = 12;

      const result = berechneBetriebskosten(input);
      expect(result.warnungen).toEqual(
        expect.arrayContaining([
          expect.stringContaining('Wohnungsfläche ist größer als die Gesamtfläche'),
          expect.stringContaining('Personenzahl in der Wohnung ist größer als die Gesamtpersonenzahl'),
        ])
      );
    });

    it('vermeidet -0 und rundet sauber auf zwei Nachkommastellen', () => {
      expect(roundCurrency(-0)).toBe(0);
      expect(Object.is(roundCurrency(-0), 0)).toBe(true);
      expect(roundCurrency(1.005)).toBe(1.01);
      expect(roundCurrency(Number.NaN)).toBe(0);
    });
  });

  describe('Hilfsfunktionen', () => {
    it('parst deutsche und englische Zahlenformate zuverlässig', () => {
      expect(parseDeNumber('')).toBe(0);
      expect(parseDeNumber('   ')).toBe(0);
      expect(parseDeNumber('75,5')).toBe(75.5);
      expect(parseDeNumber('75.5')).toBe(75.5);
      expect(parseDeNumber('1.250,75')).toBe(1250.75);
      expect(parseDeNumber('1,250.75')).toBe(1250.75);
      expect(parseDeNumber('-10,5')).toBe(-10.5);
      expect(parseDeNumber('abc')).toBe(0);
    });

    it('formatiert Beträge im deutschen Euro-Format', () => {
      const formatted = formatEuro(166);
      expect(formatted).toContain('166,00');
      expect(formatted).toContain('€');
    });

    it('berechnet Kalendertage inkl. Start- und Enddatum inkl. Schaltjahr und fängt Ungültiges ab', () => {
      expect(berechneTageInklusive('2025-01-01', '2025-12-31')).toBe(365);
      expect(berechneTageInklusive('2024-01-01', '2024-12-31')).toBe(366);
      expect(berechneTageInklusive('2025-01-01', '2025-06-30')).toBe(181);
      expect(berechneTageInklusive('2025-06-30', '2025-01-01')).toBe(0);
      expect(berechneTageInklusive('2025-02-30', '2025-03-01')).toBe(0);
      expect(berechneTageInklusive('', '2025-12-31')).toBe(0);
    });

    it('ordnet Betriebskosten pro m² sachlich gegen den DMB-Orientierungswert ein', () => {
      expect(bewerteKostenProQm(null)).toBeNull();
      expect(bewerteKostenProQm(0)).toBeNull();
      expect(bewerteKostenProQm(1.8)?.stufe).toBe('guenstig');
      expect(bewerteKostenProQm(2.67)?.stufe).toBe('ueblich');
      expect(bewerteKostenProQm(4.2)?.stufe).toBe('erhoeht');
    });
  });
});
