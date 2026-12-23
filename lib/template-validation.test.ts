import type { JSONContent } from '@tiptap/react';
import {
  validateTemplate,
  validateMentionVariables,
  validateBedingungen,
  isEmptyTipTapContent,
} from './template-validation';
import { MENTION_VARIABLES } from './template-constants';

const absatz = (...inhalt: JSONContent[]): JSONContent => ({ type: 'paragraph', content: inhalt });

describe('validateTemplate', () => {
  const validDoc: JSONContent = {
    type: 'doc',
    content: [absatz({ type: 'text', text: 'Gültiger Inhalt' })],
  };

  it('akzeptiert eine gültige Vorlage mit führenden und nachfolgenden Leerzeichen im Titel', () => {
    const result = validateTemplate({
      titel: '  Mietvertrag  ',
      inhalt: validDoc,
      kategorie: 'Dokumente',
      kontext_anforderungen: ['mieter'],
    });

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('trimmt den Titel vor der Längenprüfung', () => {
    const tooShort = validateTemplate({
      titel: '  ab  ',
      inhalt: validDoc,
      kategorie: 'Mail',
    });
    expect(tooShort.isValid).toBe(false);
    expect(tooShort.errors).toEqual([
      { field: 'titel', message: 'Titel muss mindestens 3 Zeichen lang sein' },
    ]);

    const exactMaxWithPadding = validateTemplate({
      titel: `  ${'a'.repeat(100)}  `,
      inhalt: validDoc,
      kategorie: 'Mail',
    });
    expect(exactMaxWithPadding.isValid).toBe(true);
  });

  it('lehnt nicht-String-Werte für titel und kategorie ohne Exception ab', () => {
    const result = validateTemplate({
      titel: 123 as unknown as string,
      inhalt: validDoc,
      kategorie: 0 as unknown as 'Mail',
    });

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual([
      { field: 'titel', message: 'Titel muss ein Text sein' },
      { field: 'kategorie', message: 'Kategorie muss ein Text sein' },
    ]);
  });

  it('lehnt ungültige Kategorien und fehlerhafte TipTap-Inhalte ab', () => {
    const result = validateTemplate({
      titel: 'Vorlage',
      inhalt: { type: 'doc', content: 'kein-array' } as unknown as JSONContent,
      kategorie: 'Ungueltig' as unknown as 'Mail',
      kontext_anforderungen: false as unknown as string[],
    });

    expect(result.isValid).toBe(false);
    expect(result.errors).toEqual([
      { field: 'inhalt', message: 'Inhalt darf nicht leer sein' },
      { field: 'kategorie', message: 'Ungültige Kategorie' },
      { field: 'kontext_anforderungen', message: 'Kontext-Anforderungen müssen ein Array sein' },
    ]);
  });
});

describe('validateMentionVariables', () => {
  it('akzeptiert alle Variablen der Registry', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        absatz(...MENTION_VARIABLES.map(v => ({ type: 'mention', attrs: { id: v.id, label: v.label } }))),
      ],
    };

    expect(validateMentionVariables(doc).isValid).toBe(true);
  });

  it('akzeptiert die neuen Anrede-Variablen', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        absatz({ type: 'mention', attrs: { id: 'mieter.anrede_voll', label: 'Mieter.AnredeVoll' } }),
        absatz({ type: 'mention', attrs: { id: 'mieter.anrede', label: 'Mieter.Anrede' } }),
      ],
    };

    expect(validateMentionVariables(doc).isValid).toBe(true);
  });

  it('meldet unbekannte Mention-IDs', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [absatz({ type: 'mention', attrs: { id: 'mieter.gibtsnicht', label: 'Mieter.Gibtsnicht' } })],
    };

    const ergebnis = validateMentionVariables(doc);
    expect(ergebnis.isValid).toBe(false);
    expect(ergebnis.errors).toEqual([
      { field: 'inhalt', message: 'Ungültige Mention-Variable: mieter.gibtsnicht' },
    ]);
  });

  it('akzeptiert einen gültigen Bedingungsblock', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'bedingung',
          attrs: { variable: 'mieter.telefon', operator: 'ausgefuellt', wert: null },
          content: [absatz({ type: 'text', text: 'Telefon vorhanden' })],
        },
      ],
    };

    expect(validateBedingungen(doc).isValid).toBe(true);
  });

  it('meldet Bedingungen mit unbekannter Variable', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'bedingung',
          attrs: { variable: 'mieter.gibtsnicht', operator: 'ausgefuellt', wert: null },
          content: [absatz({ type: 'text', text: 'Text' })],
        },
      ],
    };

    const ergebnis = validateBedingungen(doc);
    expect(ergebnis.isValid).toBe(false);
    expect(ergebnis.errors.map(e => e.field)).toEqual(['inhalt']);
    expect(ergebnis.errors[0].message).toContain('mieter.gibtsnicht');
  });

  it('validateMentionVariables meldet keine Bedingungsfehler (eigene Prüfung)', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [{ type: 'bedingung', attrs: { variable: '', operator: 'ausgefuellt', wert: null }, content: [absatz({ type: 'text', text: 'Text' })] }],
    };
    expect(validateMentionVariables(doc).isValid).toBe(true);
    expect(validateBedingungen(doc).isValid).toBe(false);
  });

  it('meldet gleich-Bedingungen ohne Vergleichswert', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'bedingung',
          attrs: { variable: 'mieter.anrede', operator: 'gleich', wert: '   ' },
          content: [absatz({ type: 'text', text: 'Text' })],
        },
      ],
    };

    const ergebnis = validateBedingungen(doc);
    expect(ergebnis.isValid).toBe(false);
    expect(ergebnis.errors.length).toBeGreaterThan(0);
  });

  describe('GH-30 Bedingungen und leere Inhalte', () => {
    it('meldet Bedingungen auf Variablen, die beim Versand nicht aufgelöst werden', () => {
      const result = validateBedingungen({
        type: 'doc',
        content: [{ type: 'bedingung', attrs: { variable: 'wohnung.adresse', operator: 'ausgefuellt', wert: null }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }],
      } as any);
      expect(result.isValid).toBe(false);
    });

    it('akzeptiert Bedingungen auf aufloesbare Variablen', () => {
      const result = validateBedingungen({
        type: 'doc',
        content: [{ type: 'bedingung', attrs: { variable: 'mieter.anrede', operator: 'gleich', wert: 'Frau' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] }],
      } as any);
      expect(result.isValid).toBe(true);
    });

    it('wertet einen Bedingungsblock nur mit leerem Absatz als leeren Inhalt', () => {
      expect(isEmptyTipTapContent({
        type: 'doc',
        content: [{ type: 'bedingung', attrs: { variable: 'mieter.name', operator: 'ausgefuellt' }, content: [{ type: 'paragraph' }] }],
      } as any)).toBe(true);
    });
  });
});

describe('Variablen je Vorlagen-Kategorie', () => {
  const mitVariable = (id: string) => ({ type: 'doc', content: [absatz({ type: 'mention', attrs: { id, label: id } })] });
  const mitBedingung = (variable: string) => ({
    type: 'doc',
    content: [{ type: 'bedingung', attrs: { variable, operator: 'ausgefuellt', wert: null }, content: [absatz({ type: 'text', text: 'x' })] }],
  });

  it('erlaubt Abrechnungs-Variablen nur in Vorlagen vom Typ Betriebskostenabrechnung', () => {
    expect(validateMentionVariables(mitVariable('abrechnung.guthaben'), 'Betriebskostenabrechnung').isValid).toBe(true);
    expect(validateMentionVariables(mitVariable('abrechnung.guthaben'), 'Mail').isValid).toBe(false);
    expect(validateMentionVariables(mitVariable('mieter.name'), 'Mail').isValid).toBe(true);
  });

  it('erlaubt Bedingungen auf die Erhöhung nur dort, wo der Versand sie auflöst', () => {
    expect(validateBedingungen(mitBedingung('vorauszahlung.neuer_betrag'), 'Betriebskostenabrechnung').isValid).toBe(true);
    expect(validateBedingungen(mitBedingung('vorauszahlung.neuer_betrag'), 'Mail').isValid).toBe(false);
    expect(validateBedingungen(mitBedingung('vorauszahlung.neuer_betrag')).isValid).toBe(false);
  });
});
