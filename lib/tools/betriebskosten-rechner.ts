export type Umlageschluessel = 'flaeche' | 'person' | 'wohnung' | 'verbrauch';

export const UMLAGESCHLUESSEL_OPTIONS: ReadonlyArray<{
  value: Umlageschluessel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'flaeche',
    label: 'pro Fläche (m²)',
    shortLabel: 'Fläche',
    description: 'Verteilung nach Wohnungsfläche im Verhältnis zur Gesamtfläche.',
  },
  {
    value: 'person',
    label: 'pro Person',
    shortLabel: 'Personen',
    description: 'Verteilung nach Personen im Haushalt im Verhältnis zur Gesamtpersonenzahl.',
  },
  {
    value: 'wohnung',
    label: 'pro Wohnung',
    shortLabel: 'Wohnung',
    description: 'Gleichmäßige Verteilung auf alle Wohneinheiten im Gebäude.',
  },
  {
    value: 'verbrauch',
    label: 'direkt / nach Verbrauch',
    shortLabel: 'Verbrauch',
    description: 'Direkter Wohnungsanteil laut Zähler oder Einzelrechnung (ohne Zeitkürzung).',
  },
] as const;

export const UMLAGESCHLUESSEL_LABELS: Record<Umlageschluessel, string> = {
  flaeche: 'pro Fläche (m²)',
  person: 'pro Person',
  wohnung: 'pro Wohnung',
  verbrauch: 'direkt / nach Verbrauch',
};

export type KostenartId =
  | 'heizung'
  | 'wasser'
  | 'muell'
  | 'grundsteuer'
  | 'versicherung'
  | 'hausmeister'
  | 'allgemeinstrom'
  | 'sonstige';

export const DEFAULT_INITIAL_KOSTEN_IDS: ReadonlyArray<KostenartId> = [
  'heizung',
  'wasser',
  'muell',
  'grundsteuer',
];

/** Bundesweiter Richtwert laut Deutschem Mieterbund (Betriebskostenspiegel, EUR/m²/Monat). */
export const DMB_ORIENTIERUNGSWERT_PRO_QM_MONAT = 2.67;

export interface KostenpositionInput {
  id: KostenartId;
  label: string;
  betrkvRef: string;
  gesamtkosten: number;
  umlageschluessel: Umlageschluessel;
}

export interface ObjektWohnungInput {
  gesamtflaecheQm: number;
  wohnungsflaecheQm: number;
  gesamtpersonen: number;
  personenWohnung: number;
  anzahlWohnungen: number;
  abrechnungszeitraumTage: number;
  nutzungstage: number;
  monatlicheVorauszahlung: number;
  vorauszahlungMonate: number;
}

export interface BetriebskostenRechnerInput {
  objekt: ObjektWohnungInput;
  kostenpositionen: KostenpositionInput[];
}

export interface KostenpositionErgebnis {
  id: KostenartId;
  label: string;
  betrkvRef: string;
  umlageschluessel: Umlageschluessel;
  ausgangsbetrag: number;
  anteilFaktor: number;
  anteilProzent: number;
  zeitfaktor: number;
  wohnungsanteil: number;
  warnung?: string;
}

export type ErgebnisTyp = 'nachzahlung' | 'guthaben' | 'ausgeglichen';

export interface BetriebskostenErgebnis {
  positionen: KostenpositionErgebnis[];
  summeGebaeudekosten: number;
  gesamtkostenWohnung: number;
  summeVorauszahlungen: number;
  saldo: number;
  ergebnisTyp: ErgebnisTyp;
  kostenProQmMonat: number | null;
  kostenProMonat: number | null;
  effektiveMonate: number;
  zeitfaktor: number;
  warnungen: string[];
}

export interface KostenBenchmarkEinordnung {
  stufe: 'guenstig' | 'ueblich' | 'erhoeht';
  label: string;
  beschreibung: string;
  prozentImBalken: number;
}

export const DEFAULT_BETRIEBSKOSTEN_INPUT: BetriebskostenRechnerInput = {
  objekt: {
    gesamtflaecheQm: 400,
    wohnungsflaecheQm: 75,
    gesamtpersonen: 8,
    personenWohnung: 2,
    anzahlWohnungen: 5,
    abrechnungszeitraumTage: 365,
    nutzungstage: 365,
    monatlicheVorauszahlung: 220,
    vorauszahlungMonate: 12,
  },
  kostenpositionen: [
    {
      id: 'heizung',
      label: 'Heizung & Warmwasser',
      betrkvRef: '§ 2 Nr. 4/5 BetrKV',
      gesamtkosten: 5600,
      umlageschluessel: 'flaeche',
    },
    {
      id: 'wasser',
      label: 'Wasser & Abwasser',
      betrkvRef: '§ 2 Nr. 2/3 BetrKV',
      gesamtkosten: 1600,
      umlageschluessel: 'person',
    },
    {
      id: 'muell',
      label: 'Müllabfuhr',
      betrkvRef: '§ 2 Nr. 8 BetrKV',
      gesamtkosten: 1080,
      umlageschluessel: 'person',
    },
    {
      id: 'grundsteuer',
      label: 'Grundsteuer',
      betrkvRef: '§ 2 Nr. 1 BetrKV',
      gesamtkosten: 1440,
      umlageschluessel: 'flaeche',
    },
    {
      id: 'versicherung',
      label: 'Gebäudeversicherung',
      betrkvRef: '§ 2 Nr. 13 BetrKV',
      gesamtkosten: 1600,
      umlageschluessel: 'flaeche',
    },
    {
      id: 'hausmeister',
      label: 'Hausmeister & Reinigung',
      betrkvRef: '§ 2 Nr. 9/14 BetrKV',
      gesamtkosten: 1800,
      umlageschluessel: 'wohnung',
    },
    {
      id: 'allgemeinstrom',
      label: 'Allgemeinstrom',
      betrkvRef: '§ 2 Nr. 11 BetrKV',
      gesamtkosten: 480,
      umlageschluessel: 'wohnung',
    },
    {
      id: 'sonstige',
      label: 'Sonstige Betriebskosten',
      betrkvRef: '§ 2 Nr. 17 BetrKV',
      gesamtkosten: 320,
      umlageschluessel: 'flaeche',
    },
  ],
};

// Hoisted Intl.NumberFormat instances (avoids recreating formatters on every render/call)
const EURO_FORMATTER = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
});

const NUMBER_FORMATTERS = new Map<number, Intl.NumberFormat>([
  [
    0,
    new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }),
  ],
  [
    1,
    new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
  ],
  [
    2,
    new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
  ],
]);

export function createDefaultInput(): BetriebskostenRechnerInput {
  return {
    objekt: { ...DEFAULT_BETRIEBSKOSTEN_INPUT.objekt },
    kostenpositionen: DEFAULT_BETRIEBSKOSTEN_INPUT.kostenpositionen.map((pos) => ({ ...pos })),
  };
}

export function createEmptyInput(): BetriebskostenRechnerInput {
  return {
    objekt: {
      gesamtflaecheQm: 0,
      wohnungsflaecheQm: 0,
      gesamtpersonen: 0,
      personenWohnung: 0,
      anzahlWohnungen: 0,
      abrechnungszeitraumTage: 365,
      nutzungstage: 365,
      monatlicheVorauszahlung: 0,
      vorauszahlungMonate: 12,
    },
    kostenpositionen: DEFAULT_BETRIEBSKOSTEN_INPUT.kostenpositionen.map((pos) => ({
      ...pos,
      gesamtkosten: 0,
    })),
  };
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function sanitizeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

/**
 * Berechnet die Anzahl Kalendertage inkl. Start- und Enddatum (UTC-basiert, ohne DST-Versatz).
 * Gibt 0 zurück, wenn eines der Daten ungültig ist oder das Enddatum vor dem Startdatum liegt.
 */
export function berechneTageInklusive(vonIso: string, bisIso: string): number {
  const isoPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
  const startMatch = isoPattern.exec(vonIso.trim());
  const endMatch = isoPattern.exec(bisIso.trim());
  if (!startMatch || !endMatch) return 0;

  const sy = Number(startMatch[1]);
  const sm = Number(startMatch[2]);
  const sd = Number(startMatch[3]);
  const ey = Number(endMatch[1]);
  const em = Number(endMatch[2]);
  const ed = Number(endMatch[3]);

  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);

  // Ungültige Kalenderdaten (z. B. 2025-02-30) abfangen
  const startDate = new Date(startMs);
  const endDate = new Date(endMs);
  if (
    startDate.getUTCFullYear() !== sy ||
    startDate.getUTCMonth() !== sm - 1 ||
    startDate.getUTCDate() !== sd ||
    endDate.getUTCFullYear() !== ey ||
    endDate.getUTCMonth() !== em - 1 ||
    endDate.getUTCDate() !== ed
  ) {
    return 0;
  }

  if (endMs < startMs) return 0;
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((endMs - startMs) / msPerDay) + 1;
}

/**
 * Ordnet die berechneten monatlichen Betriebskosten pro m² sachlich gegenüber dem
 * bundesweiten Orientierungswert (DMB-Betriebskostenspiegel) ein.
 */
export function bewerteKostenProQm(
  kostenProQmMonat: number | null
): KostenBenchmarkEinordnung | null {
  if (kostenProQmMonat === null || !Number.isFinite(kostenProQmMonat) || kostenProQmMonat <= 0) {
    return null;
  }

  const maxSkala = 5;
  const prozentImBalken = Math.min(100, Math.max(4, Math.round((kostenProQmMonat / maxSkala) * 100)));

  if (kostenProQmMonat < 2.2) {
    return {
      stufe: 'guenstig',
      label: 'Unter Orientierungswert',
      beschreibung:
        'Ihre berechneten Kosten liegen unter dem bundesweiten Orientierungswert (ca. 2,67 €/m²/Monat). Prüfen Sie ggf., ob alle umlagefähigen Positionen enthalten sind.',
      prozentImBalken,
    };
  }

  if (kostenProQmMonat <= 3.4) {
    return {
      stufe: 'ueblich',
      label: 'Im üblichen Bereich',
      beschreibung:
        'Ihre berechneten Kosten bewegen sich im typischen Rahmen deutscher Mietwohnungen (Orientierungswert ca. 2,67 €/m²/Monat, je nach Region und Heizungsart meist 2,20–3,40 €).',
      prozentImBalken,
    };
  }

  return {
    stufe: 'erhoeht',
    label: 'Über Orientierungswert',
    beschreibung:
      'Ihre berechneten Kosten liegen über dem bundesweiten Orientierungswert (ca. 2,67 €/m²/Monat). Häufige Ursachen sind hohe Heizkosten, Aufzug/Hausmeister oder kommunale Gebühren.',
    prozentImBalken,
  };
}

/**
 * Parses German or standard decimal numbers entered in text inputs
 * (e.g. "1.250,50", "1250,5", "1250.5", "" -> 0).
 */
export function parseDeNumber(raw: string): number {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return 0;

  // Allow negative input to pass through so berechneBetriebskosten can emit warnings
  const hasComma = trimmed.includes(',');
  const hasDot = trimmed.includes('.');

  let normalized = trimmed;
  if (hasComma && hasDot) {
    // Assume dot is thousands separator when comma follows it (de-DE format)
    if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = trimmed.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatEuro(value: number): string {
  return EURO_FORMATTER.format(roundCurrency(value));
}

export function formatNumberDe(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return '0';
  let formatter = NUMBER_FORMATTERS.get(fractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('de-DE', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    NUMBER_FORMATTERS.set(fractionDigits, formatter);
  }
  return formatter.format(value);
}

export function applyGlobalUmlageschluessel(
  positionen: KostenpositionInput[],
  schluessel: Umlageschluessel
): KostenpositionInput[] {
  return positionen.map((pos) => ({
    ...pos,
    umlageschluessel: schluessel,
  }));
}

export function berechneBetriebskosten(
  input: BetriebskostenRechnerInput
): BetriebskostenErgebnis {
  const warnungen: string[] = [];
  const rawObj = input.objekt;

  const hasNegativeObjField =
    rawObj.gesamtflaecheQm < 0 ||
    rawObj.wohnungsflaecheQm < 0 ||
    rawObj.gesamtpersonen < 0 ||
    rawObj.personenWohnung < 0 ||
    rawObj.anzahlWohnungen < 0 ||
    rawObj.abrechnungszeitraumTage < 0 ||
    rawObj.nutzungstage < 0 ||
    rawObj.monatlicheVorauszahlung < 0 ||
    rawObj.vorauszahlungMonate < 0;

  if (hasNegativeObjField) {
    warnungen.push('Negative Objekt- oder Vorauszahlungswerte wurden als 0 behandelt.');
  }

  const gesamtflaecheQm = sanitizeNonNegative(rawObj.gesamtflaecheQm);
  const wohnungsflaecheQm = sanitizeNonNegative(rawObj.wohnungsflaecheQm);
  const gesamtpersonen = sanitizeNonNegative(rawObj.gesamtpersonen);
  const personenWohnung = sanitizeNonNegative(rawObj.personenWohnung);
  const anzahlWohnungen = sanitizeNonNegative(rawObj.anzahlWohnungen);
  const abrechnungszeitraumTage = sanitizeNonNegative(rawObj.abrechnungszeitraumTage);
  const rawNutzungstage = sanitizeNonNegative(rawObj.nutzungstage);
  const monatlicheVorauszahlung = sanitizeNonNegative(rawObj.monatlicheVorauszahlung);
  const vorauszahlungMonate = sanitizeNonNegative(rawObj.vorauszahlungMonate);

  let nutzungstage = rawNutzungstage;
  let zeitfaktor = 0;

  if (abrechnungszeitraumTage <= 0) {
    warnungen.push('Der Abrechnungszeitraum muss mindestens 1 Tag betragen.');
  } else {
    if (rawNutzungstage > abrechnungszeitraumTage) {
      nutzungstage = abrechnungszeitraumTage;
      warnungen.push(
        'Die Nutzungsdauer wurde auf den angegebenen Abrechnungszeitraum begrenzt.'
      );
    }
    zeitfaktor = nutzungstage / abrechnungszeitraumTage;
  }

  if (gesamtflaecheQm > 0 && wohnungsflaecheQm > gesamtflaecheQm) {
    warnungen.push('Die Wohnungsfläche ist größer als die Gesamtfläche des Gebäudes.');
  }

  if (gesamtpersonen > 0 && personenWohnung > gesamtpersonen) {
    warnungen.push('Die Personenzahl in der Wohnung ist größer als die Gesamtpersonenzahl.');
  }

  let hasNegativePosition = false;
  const positionWarnungsSet = new Set<string>();

  const positionen: KostenpositionErgebnis[] = input.kostenpositionen.map((pos) => {
    if (pos.gesamtkosten < 0) {
      hasNegativePosition = true;
    }
    const ausgangsbetrag = sanitizeNonNegative(pos.gesamtkosten);

    let anteilFaktor = 0;
    let effectiveZeitfaktor = zeitfaktor;
    let warnung: string | undefined;

    switch (pos.umlageschluessel) {
      case 'flaeche':
        if (gesamtflaecheQm <= 0) {
          warnung = 'Gesamtfläche ist 0 m² – Flächenanteil kann nicht berechnet werden.';
        } else {
          anteilFaktor = wohnungsflaecheQm / gesamtflaecheQm;
        }
        break;
      case 'person':
        if (gesamtpersonen <= 0) {
          warnung = 'Gesamtpersonen sind 0 – Personenanteil kann nicht berechnet werden.';
        } else {
          anteilFaktor = personenWohnung / gesamtpersonen;
        }
        break;
      case 'wohnung':
        if (anzahlWohnungen <= 0) {
          warnung = 'Anzahl Wohnungen ist 0 – Wohnungsanteil kann nicht berechnet werden.';
        } else {
          anteilFaktor = 1 / anzahlWohnungen;
        }
        break;
      case 'verbrauch':
        anteilFaktor = 1;
        effectiveZeitfaktor = 1;
        break;
    }

    if (warnung) {
      positionWarnungsSet.add(warnung);
    }

    const wohnungsanteil = roundCurrency(ausgangsbetrag * anteilFaktor * effectiveZeitfaktor);

    return {
      id: pos.id,
      label: pos.label,
      betrkvRef: pos.betrkvRef,
      umlageschluessel: pos.umlageschluessel,
      ausgangsbetrag: roundCurrency(ausgangsbetrag),
      anteilFaktor,
      anteilProzent: roundCurrency(anteilFaktor * 100),
      zeitfaktor: effectiveZeitfaktor,
      wohnungsanteil,
      ...(warnung ? { warnung } : {}),
    };
  });

  if (hasNegativePosition) {
    warnungen.push('Negative Kostenpositionen wurden als 0 € behandelt.');
  }

  for (const w of positionWarnungsSet) {
    warnungen.push(w);
  }

  const summeGebaeudekosten = roundCurrency(
    positionen.reduce((sum, pos) => sum + pos.ausgangsbetrag, 0)
  );
  const gesamtkostenWohnung = roundCurrency(
    positionen.reduce((sum, pos) => sum + pos.wohnungsanteil, 0)
  );
  const summeVorauszahlungen = roundCurrency(monatlicheVorauszahlung * vorauszahlungMonate);
  const saldo = roundCurrency(gesamtkostenWohnung - summeVorauszahlungen);

  let ergebnisTyp: ErgebnisTyp = 'ausgeglichen';
  if (saldo > 0) {
    ergebnisTyp = 'nachzahlung';
  } else if (saldo < 0) {
    ergebnisTyp = 'guthaben';
  }

  const effektiveMonate = abrechnungszeitraumTage > 0 ? zeitfaktor * 12 : 0;
  const kostenProMonat =
    effektiveMonate > 0 ? roundCurrency(gesamtkostenWohnung / effektiveMonate) : null;
  const kostenProQmMonat =
    effektiveMonate > 0 && wohnungsflaecheQm > 0
      ? roundCurrency(gesamtkostenWohnung / wohnungsflaecheQm / effektiveMonate)
      : null;

  return {
    positionen,
    summeGebaeudekosten,
    gesamtkostenWohnung,
    summeVorauszahlungen,
    saldo,
    ergebnisTyp,
    kostenProQmMonat,
    kostenProMonat,
    effektiveMonate,
    zeitfaktor,
    warnungen,
  };
}
