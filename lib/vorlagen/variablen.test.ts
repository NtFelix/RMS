import { AUFLOESBARE_ABRECHNUNG_VARIABLEN, anredeVoll, loeseVariable, type VorlagenKontext } from './variablen';

const musterMieterin: VorlagenKontext['mieter'] = {
  anrede: 'frau',
  vorname: 'Erika',
  nachname: 'Muster',
  name: 'Erika Muster',
  email: 'erika@example.test',
  telefonnummer: '0000 1234567',
};

describe('anredeVoll', () => {
  it('bildet "Sehr geehrte Frau <Nachname>" bei Anrede frau', () => {
    expect(anredeVoll(musterMieterin)).toBe('Sehr geehrte Frau Muster');
  });

  it('bildet "Sehr geehrter Herr <Nachname>" bei Anrede herr', () => {
    expect(anredeVoll({ anrede: 'herr', vorname: 'Max', nachname: 'Muster', name: 'Max Muster' })).toBe(
      'Sehr geehrter Herr Muster'
    );
  });

  it('nutzt "Guten Tag <Vorname Nachname>" bei keine_angabe', () => {
    expect(anredeVoll({ anrede: 'keine_angabe', vorname: 'Max', nachname: 'Muster', name: 'Max Muster' })).toBe(
      'Guten Tag Max Muster'
    );
  });

  it('nutzt "Guten Tag <ganzer Name>" bei Altdaten im Nachnamen', () => {
    expect(anredeVoll({ anrede: 'keine_angabe', vorname: null, nachname: 'Erika Mustermann', name: 'Erika Mustermann' })).toBe(
      'Guten Tag Erika Mustermann'
    );
  });

  it('nutzt "Guten Tag <Vorname>" bei Anrede frau ohne Nachname', () => {
    expect(anredeVoll({ anrede: 'frau', vorname: 'Erika', nachname: null, name: 'Erika' })).toBe('Guten Tag Erika');
  });

  it('fällt auf das Feld name zurück, wenn Vor- und Nachname fehlen', () => {
    expect(anredeVoll({ anrede: 'keine_angabe', vorname: null, nachname: null, name: 'Erika Muster' })).toBe(
      'Guten Tag Erika Muster'
    );
  });

  it('liefert "Guten Tag" ohne jeden Namen', () => {
    expect(anredeVoll({ anrede: null, vorname: null, nachname: null, name: null })).toBe('Guten Tag');
    expect(anredeVoll({ anrede: 'frau', vorname: '  ', nachname: '  ', name: '' })).toBe('Guten Tag');
  });

  it('liefert "Guten Tag" ohne Mieter', () => {
    expect(anredeVoll(null)).toBe('Guten Tag');
    expect(anredeVoll(undefined)).toBe('Guten Tag');
  });

  it('hängt kein Komma an', () => {
    expect(anredeVoll(musterMieterin).endsWith(',')).toBe(false);
  });

  it('entfernt Leerzeichen am Rand des Nachnamens', () => {
    expect(anredeVoll({ anrede: 'frau', nachname: '  Muster  ' })).toBe('Sehr geehrte Frau Muster');
  });
});

describe('loeseVariable', () => {
  const kontext: VorlagenKontext = {
    mieter: musterMieterin,
    vermieter: { name: 'Hausverwaltung Beispiel' },
    heute: new Date(2026, 10, 21),
  };

  it('löst Mieter-Felder per ID auf', () => {
    expect(loeseVariable('mieter.name', kontext)).toBe('Erika Muster');
    expect(loeseVariable('mieter.vorname', kontext)).toBe('Erika');
    expect(loeseVariable('mieter.nachname', kontext)).toBe('Muster');
    expect(loeseVariable('mieter.email', kontext)).toBe('erika@example.test');
    expect(loeseVariable('mieter.telefon', kontext)).toBe('0000 1234567');
  });

  it('löst die Anrede als Kurzform auf', () => {
    expect(loeseVariable('mieter.anrede', kontext)).toBe('Frau');
    expect(loeseVariable('mieter.anrede', { mieter: { ...musterMieterin, anrede: 'herr' } })).toBe('Herr');
  });

  it('liefert bei keine_angabe einen leeren String für die Anrede', () => {
    expect(loeseVariable('mieter.anrede', { mieter: { anrede: 'keine_angabe', nachname: 'Muster' } })).toBe('');
  });

  it('liefert leeren Text für die Anrede, wenn sie nicht gepflegt ist (kein Platzhalter)', () => {
    expect(loeseVariable('mieter.anrede', { mieter: { anrede: null, nachname: 'Muster' } })).toBe('');
  });

  it('löst die komplette Briefanrede auf', () => {
    expect(loeseVariable('mieter.anrede_voll', kontext)).toBe('Sehr geehrte Frau Muster');
    expect(loeseVariable('mieter.anrede_voll', { mieter: { anrede: 'keine_angabe', name: 'Max Muster' } })).toBe(
      'Guten Tag Max Muster'
    );
  });

  it('liefert null für Mieter-Variablen ohne Mieter', () => {
    expect(loeseVariable('mieter.name', {})).toBeNull();
    expect(loeseVariable('mieter.anrede', {})).toBeNull();
    expect(loeseVariable('mieter.anrede_voll', {})).toBeNull();
    expect(loeseVariable('mieter.email', { mieter: null })).toBeNull();
  });

  it('liefert leeren Text für leere Mieter-Felder (kein Platzhalter im versendeten Text)', () => {
    expect(loeseVariable('mieter.email', { mieter: { email: '  ' } })).toBe('');
    expect(loeseVariable('mieter.telefon', { mieter: { telefonnummer: null } })).toBe('');
    expect(loeseVariable('mieter.nachname', { mieter: { nachname: '' } })).toBe('');
  });

  it('liefert null ohne Mieter-Kontext', () => {
    expect(loeseVariable('mieter.email', {})).toBeNull();
  });

  it('nutzt das Feld name, wenn Vor- und Nachname fehlen', () => {
    expect(loeseVariable('mieter.name', { mieter: { name: 'Erika Muster' } })).toBe('Erika Muster');
  });

  it('formatiert das Datum im deutschen Format', () => {
    expect(loeseVariable('datum.heute', kontext)).toBe('21.11.2026');
  });

  it('löst den Vermieternamen auf', () => {
    expect(loeseVariable('vermieter.name', kontext)).toBe('Hausverwaltung Beispiel');
    expect(loeseVariable('vermieter.name', {})).toBeNull();
  });

  it('liefert null für unbekannte und nicht unterstützte IDs', () => {
    expect(loeseVariable('wohnung.adresse', kontext)).toBeNull();
    expect(loeseVariable('haus.name', kontext)).toBeNull();
    expect(loeseVariable('gibt.es.nicht', kontext)).toBeNull();
  });

  it('löst nicht über das Label auf', () => {
    expect(loeseVariable('Mieter.Name', kontext)).toBeNull();
    expect(loeseVariable('mieter.Name', kontext)).toBeNull();
  });
});

describe('Variablen des Abrechnungsversands (GH-23)', () => {
  const abrechnung = { startdatum: '2025-01-01', enddatum: '2025-12-31', ergebnis: 120.5 };
  const vorauszahlung = { alterBetrag: 80, erhoehung: { neuerBetrag: 95, abDatum: '2026-06-01' } };
  // Intl setzt ein geschütztes Leerzeichen vor das Eurozeichen
  const wert = (id: string, k: Parameters<typeof loeseVariable>[1]) => loeseVariable(id, k)?.replace(/\u00a0/g, ' ') ?? null;

  it('füllt genau eines von Nachzahlung und Guthaben, bei null Euro keines', () => {
    expect(wert('abrechnung.nachzahlung', { abrechnung })).toBe('120,50 €');
    expect(wert('abrechnung.guthaben', { abrechnung })).toBe('');
    expect(wert('abrechnung.nachzahlung', { abrechnung: { ...abrechnung, ergebnis: -40 } })).toBe('');
    expect(wert('abrechnung.guthaben', { abrechnung: { ...abrechnung, ergebnis: -40 } })).toBe('40,00 €');
    for (const ergebnis of [0, 0.004, -0.004]) {
      expect(wert('abrechnung.nachzahlung', { abrechnung: { ...abrechnung, ergebnis } })).toBe('');
      expect(wert('abrechnung.guthaben', { abrechnung: { ...abrechnung, ergebnis } })).toBe('');
    }
  });

  it('löst Zeitraum und Erhöhung auf; ohne Erhöhung sind Betrag und Datum leer', () => {
    expect(wert('abrechnung.zeitraum', { abrechnung })).toBe('1.1.2025 – 31.12.2025');
    expect(wert('vorauszahlung.alter_betrag', { vorauszahlung })).toBe('80,00 €');
    expect(wert('vorauszahlung.neuer_betrag', { vorauszahlung })).toBe('95,00 €');
    expect(wert('vorauszahlung.ab_datum', { vorauszahlung })).toBe('1.6.2026');
    expect(wert('vorauszahlung.neuer_betrag', { vorauszahlung: { alterBetrag: 80 } })).toBe('');
    expect(wert('vorauszahlung.ab_datum', { vorauszahlung: { alterBetrag: 80 } })).toBe('');
  });

  it('bleibt außerhalb des Abrechnungsversands ein sichtbarer Platzhalter', () => {
    for (const id of ['abrechnung.zeitraum', 'abrechnung.nachzahlung', 'abrechnung.guthaben', 'vorauszahlung.alter_betrag', 'vorauszahlung.neuer_betrag', 'vorauszahlung.ab_datum', 'wohnung.bezeichnung', 'vermieter.adresse']) {
      expect(loeseVariable(id, { mieter: { name: 'Erika Muster' }, vermieter: { name: 'V' } })).toBeNull();
    }
  });

  it('löst jede Variable auf, die in Bedingungen erlaubt ist', () => {
    const alles = {
      mieter: { name: 'E', email: 'e@example.invalid' }, wohnung: { bezeichnung: 'EG' },
      vermieter: { name: 'V', vorname: 'V', nachname: 'V', adresse: 'A' }, abrechnung, vorauszahlung,
    };
    for (const id of AUFLOESBARE_ABRECHNUNG_VARIABLEN) expect(loeseVariable(id, alles)).not.toBeNull();
  });

  it('spricht bei einem gemeinsamen Mietverhältnis alle Personen an', () => {
    const paar = { mieter: { personen: [
      { anrede: 'frau', vorname: 'Erika', nachname: 'Muster', name: 'Erika Muster' },
      { anrede: 'herr', vorname: 'Otto', nachname: 'Beispiel', name: 'Otto Beispiel' },
    ] } };
    expect(loeseVariable('mieter.anrede_voll', paar)).toBe('Sehr geehrte Frau Muster, sehr geehrter Herr Beispiel');
    expect(loeseVariable('mieter.name', paar)).toBe('Erika Muster, Otto Beispiel');
    expect(loeseVariable('mieter.vorname', paar)).toBe('Erika, Otto');
  });
});
