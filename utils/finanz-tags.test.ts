import { gehoertZuMieter, istMietzahlung, istNebenkostenVorauszahlung } from './finanz-tags'

// Dieselbe Wahrheitstabelle prüft mietevo-db (supabase/tests/94-zahlungen-nach-tags.test.sql)
describe('Einordnung nach Tags', () => {
  it.each<[string[] | null | undefined, boolean, boolean]>([
    [['Miete'], true, false],
    [['Kaltmiete'], true, false],
    [['Warmmiete'], true, false],
    [['hamburg', ' miete '], true, false],
    [['Miete', 'Nachzahlung'], true, false],
    [['Kaution'], false, false],
    [['Nebenkosten'], false, true],
    [['Vorauszahlung'], false, true],
    [['NEBENKOSTEN '], false, true],
    [['Nebenkosten', 'Nachzahlung'], false, false],
    [['nachzahlung', 'Vorauszahlung'], false, false],
    [['Heizkosten'], false, false],
    [[], false, false],
    [null, false, false],
    [undefined, false, false],
  ])('%j: Miete %s, NK-Vorauszahlung %s', (tags, miete, nebenkosten) => {
    expect(istMietzahlung(tags)).toBe(miete)
    expect(istNebenkostenVorauszahlung(tags)).toBe(nebenkosten)
  })
})

describe('gehoertZuMieter', () => {
  it.each<[string | null, boolean]>([
    ['Mietzahlung von Erika Beispiel', true],
    ['Nebenkosten-Vorauszahlung von Erika Beispiel - Nachtrag', true],
    ['Mietzahlung von Max Muster', false],
    ['Nebenkosten-Vorauszahlung von Max Muster', false],
    ['Überweisung März', true],
    [null, true],
  ])('%s: %s', (notiz, erwartet) => {
    expect(gehoertZuMieter(notiz, 'Erika Beispiel')).toBe(erwartet)
  })
})
