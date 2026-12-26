'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  Eraser,
  Receipt,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ROUTES } from '@/lib/constants';
import { cn } from '@/lib/utils';
import {
  applyGlobalUmlageschluessel,
  berechneBetriebskosten,
  createDefaultInput,
  createEmptyInput,
  formatEuro,
  formatNumberDe,
  parseDeNumber,
  UMLAGESCHLUESSEL_LABELS,
  UMLAGESCHLUESSEL_OPTIONS,
  type BetriebskostenRechnerInput,
  type KostenartId,
  type ObjektWohnungInput,
  type Umlageschluessel,
} from '@/lib/tools/betriebskosten-rechner';

type ObjektFieldKey = keyof ObjektWohnungInput;

interface ObjektFieldConfig {
  key: ObjektFieldKey;
  label: string;
  unit: string;
  hint?: string;
}

const OBJEKT_GROUPS: ReadonlyArray<{
  title: string;
  fields: ReadonlyArray<ObjektFieldConfig>;
}> = [
  {
    title: 'Fläche & Verteilung',
    fields: [
      { key: 'gesamtflaecheQm', label: 'Gesamtfläche Gebäude', unit: 'm²' },
      { key: 'wohnungsflaecheQm', label: 'Wohnungsfläche', unit: 'm²' },
      { key: 'gesamtpersonen', label: 'Gesamtpersonen Gebäude', unit: 'Pers.' },
      { key: 'personenWohnung', label: 'Personen in Wohnung', unit: 'Pers.' },
      { key: 'anzahlWohnungen', label: 'Anzahl Wohnungen', unit: 'Whg.' },
    ],
  },
  {
    title: 'Zeitraum & Vorauszahlungen',
    fields: [
      {
        key: 'abrechnungszeitraumTage',
        label: 'Abrechnungszeitraum',
        unit: 'Tage',
        hint: 'Standard: 365 Tage (Schaltjahr: 366)',
      },
      {
        key: 'nutzungstage',
        label: 'Nutzungsdauer Wohnung',
        unit: 'Tage',
        hint: 'Bei unterjährigem Ein-/Auszug anpassen',
      },
      { key: 'monatlicheVorauszahlung', label: 'Monatliche Vorauszahlung', unit: '€' },
      { key: 'vorauszahlungMonate', label: 'Anzahl Monate gezahlt', unit: 'Mon.' },
    ],
  },
];

interface DraftState {
  objekt: Record<ObjektFieldKey, string>;
  kosten: Record<KostenartId, string>;
}

function toDraftNumber(value: number): string {
  return String(value).replace('.', ',');
}

function buildDraftFromInput(input: BetriebskostenRechnerInput): DraftState {
  const objekt = {
    gesamtflaecheQm: toDraftNumber(input.objekt.gesamtflaecheQm),
    wohnungsflaecheQm: toDraftNumber(input.objekt.wohnungsflaecheQm),
    gesamtpersonen: toDraftNumber(input.objekt.gesamtpersonen),
    personenWohnung: toDraftNumber(input.objekt.personenWohnung),
    anzahlWohnungen: toDraftNumber(input.objekt.anzahlWohnungen),
    abrechnungszeitraumTage: toDraftNumber(input.objekt.abrechnungszeitraumTage),
    nutzungstage: toDraftNumber(input.objekt.nutzungstage),
    monatlicheVorauszahlung: toDraftNumber(input.objekt.monatlicheVorauszahlung),
    vorauszahlungMonate: toDraftNumber(input.objekt.vorauszahlungMonate),
  };

  const kosten = {} as Record<KostenartId, string>;
  for (const pos of input.kostenpositionen) {
    kosten[pos.id] = toDraftNumber(pos.gesamtkosten);
  }

  return { objekt, kosten };
}

export function RechnerClient() {
  const [input, setInput] = useState<BetriebskostenRechnerInput>(() => createDefaultInput());
  const [draft, setDraft] = useState<DraftState>(() => buildDraftFromInput(createDefaultInput()));

  const ergebnis = useMemo(() => berechneBetriebskosten(input), [input]);

  const handleObjektChange = (key: ObjektFieldKey, rawValue: string) => {
    setDraft((prev) => ({
      ...prev,
      objekt: {
        ...prev.objekt,
        [key]: rawValue,
      },
    }));

    const numericValue = parseDeNumber(rawValue);
    setInput((prev) => ({
      ...prev,
      objekt: {
        ...prev.objekt,
        [key]: numericValue,
      },
    }));
  };

  const handleKostenChange = (id: KostenartId, rawValue: string) => {
    setDraft((prev) => ({
      ...prev,
      kosten: {
        ...prev.kosten,
        [id]: rawValue,
      },
    }));

    const numericValue = parseDeNumber(rawValue);
    setInput((prev) => ({
      ...prev,
      kostenpositionen: prev.kostenpositionen.map((pos) =>
        pos.id === id ? { ...pos, gesamtkosten: numericValue } : pos
      ),
    }));
  };

  const handleSchluesselChange = (id: KostenartId, schluessel: Umlageschluessel) => {
    setInput((prev) => ({
      ...prev,
      kostenpositionen: prev.kostenpositionen.map((pos) =>
        pos.id === id ? { ...pos, umlageschluessel: schluessel } : pos
      ),
    }));
  };

  const handleGlobalSchluessel = (schluessel: Umlageschluessel) => {
    setInput((prev) => ({
      ...prev,
      kostenpositionen: applyGlobalUmlageschluessel(prev.kostenpositionen, schluessel),
    }));
  };

  const handleLoadExample = () => {
    const defaults = createDefaultInput();
    setInput(defaults);
    setDraft(buildDraftFromInput(defaults));
  };

  const handleClearValues = () => {
    const empty = createEmptyInput();
    setInput(empty);
    setDraft(buildDraftFromInput(empty));
  };

  const ergebnisHeadline =
    ergebnis.ergebnisTyp === 'nachzahlung'
      ? 'Voraussichtliche Nachzahlung'
      : ergebnis.ergebnisTyp === 'guthaben'
        ? 'Voraussichtliches Guthaben'
        : 'Ausgeglichenes Ergebnis';

  const ergebnisAmount = formatEuro(Math.abs(ergebnis.saldo));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Linke Spalte: Eingaben */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Objekt & Wohnung */}
          <Card className="rounded-2xl border-border shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    Objekt, Wohnung &amp; Vorauszahlungen
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Tragen Sie die Bezugsgrößen des Gebäudes und Ihrer Wohnung ein.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleLoadExample}
                    className="rounded-xl"
                  >
                    <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
                    Beispielwerte
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClearValues}
                    className="rounded-xl text-muted-foreground hover:text-foreground"
                  >
                    <Eraser className="w-4 h-4 mr-1.5" aria-hidden="true" />
                    Zurücksetzen
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {OBJEKT_GROUPS.map((group) => (
                <div key={group.title} className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground border-b border-border pb-1.5">
                    {group.title}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {group.fields.map((field) => {
                      const inputId = `bk-objekt-${field.key}`;
                      const hintId = field.hint ? `${inputId}-hint` : undefined;
                      return (
                        <div key={field.key} className="space-y-1.5">
                          <Label htmlFor={inputId} className="text-sm text-foreground">
                            {field.label}
                          </Label>
                          <div className="relative">
                            <Input
                              id={inputId}
                              type="text"
                              inputMode="decimal"
                              value={draft.objekt[field.key]}
                              onChange={(e) => handleObjektChange(field.key, e.target.value)}
                              aria-describedby={hintId}
                              className="pr-14 tabular-nums"
                            />
                            <span
                              className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted-foreground"
                              aria-hidden="true"
                            >
                              {field.unit}
                            </span>
                          </div>
                          {field.hint && (
                            <p id={hintId} className="text-xs text-muted-foreground">
                              {field.hint}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Kostenpositionen */}
          <Card className="rounded-2xl border-border shadow-xs">
            <CardHeader className="pb-4">
              <div className="space-y-3">
                <div>
                  <CardTitle className="text-xl flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    Umlagefähige Kostenarten (§ 2 BetrKV)
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Geben Sie die Jahresgesamtkosten des Gebäudes an – oder bei{' '}
                    <span className="font-medium text-foreground">direkt / nach Verbrauch</span>{' '}
                    den konkreten Wohnungsanteil.
                  </CardDescription>
                </div>

                {/* Globaler Umlageschlüssel */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs font-medium text-muted-foreground mr-1">
                    Alle setzen auf:
                  </span>
                  {UMLAGESCHLUESSEL_OPTIONS.map((option) => (
                    <Button
                      key={option.value}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleGlobalSchluessel(option.value)}
                      className="h-8 rounded-full text-xs px-3"
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {input.kostenpositionen.map((pos) => {
                const amountId = `bk-kosten-${pos.id}`;
                const keyId = `bk-schluessel-${pos.id}`;
                const isDirekt = pos.umlageschluessel === 'verbrauch';
                const posResult = ergebnis.positionen.find((p) => p.id === pos.id);

                return (
                  <div
                    key={pos.id}
                    className="rounded-xl border border-border bg-background/60 p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                  >
                    <div className="md:col-span-4 space-y-0.5 self-center">
                      <p className="text-sm font-medium text-foreground">{pos.label}</p>
                      <p className="text-xs text-muted-foreground">{pos.betrkvRef}</p>
                    </div>

                    <div className="md:col-span-3 space-y-1">
                      <Label htmlFor={amountId} className="text-xs text-muted-foreground">
                        {isDirekt ? 'Wohnungsanteil (€)' : 'Gebäudekosten (€)'}
                      </Label>
                      <div className="relative">
                        <Input
                          id={amountId}
                          type="text"
                          inputMode="decimal"
                          value={draft.kosten[pos.id]}
                          onChange={(e) => handleKostenChange(pos.id, e.target.value)}
                          className="pr-8 tabular-nums bg-card"
                        />
                        <span
                          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
                          aria-hidden="true"
                        >
                          €
                        </span>
                      </div>
                    </div>

                    <div className="md:col-span-3 space-y-1">
                      <Label htmlFor={keyId} className="text-xs text-muted-foreground">
                        Umlageschlüssel
                      </Label>
                      <select
                        id={keyId}
                        value={pos.umlageschluessel}
                        onChange={(e) =>
                          handleSchluesselChange(pos.id, e.target.value as Umlageschluessel)
                        }
                        className="flex h-10 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground ring-offset-background transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        {UMLAGESCHLUESSEL_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2 flex md:flex-col items-baseline md:items-end justify-between md:justify-center self-center pt-1 md:pt-0">
                      <span className="text-xs text-muted-foreground md:mb-0.5">Ihr Anteil</span>
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {formatEuro(posResult?.wohnungsanteil ?? 0)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Rechte Spalte: Ergebnis (sticky auf Desktop) */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 space-y-4">
          <Card className="rounded-2xl border-border shadow-md overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-xl flex items-center gap-2">
                <Calculator className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                Ergebnis Ihrer Berechnung
              </CardTitle>
              <CardDescription>
                Aktualisiert sich automatisch bei jeder Änderung.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Live-Region für Screenreader */}
              <div
                aria-live="polite"
                aria-atomic="true"
                className={cn(
                  'rounded-xl border p-4 space-y-1.5',
                  ergebnis.ergebnisTyp === 'nachzahlung' &&
                    'bg-rose-500/10 border-rose-500/25',
                  ergebnis.ergebnisTyp === 'guthaben' &&
                    'bg-emerald-500/10 border-emerald-500/25',
                  ergebnis.ergebnisTyp === 'ausgeglichen' && 'bg-muted/60 border-border'
                )}
              >
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  {ergebnis.ergebnisTyp === 'nachzahlung' && (
                    <TrendingUp
                      className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {ergebnis.ergebnisTyp === 'guthaben' && (
                    <TrendingDown
                      className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {ergebnis.ergebnisTyp === 'ausgeglichen' && (
                    <CheckCircle2
                      className="w-4 h-4 text-primary shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{ergebnisHeadline}</span>
                </div>
                <p
                  data-testid="ergebnis-saldo"
                  className={cn(
                    'text-3xl font-bold tracking-tight tabular-nums',
                    ergebnis.ergebnisTyp === 'nachzahlung' &&
                      'text-rose-700 dark:text-rose-400',
                    ergebnis.ergebnisTyp === 'guthaben' &&
                      'text-emerald-700 dark:text-emerald-400',
                    ergebnis.ergebnisTyp === 'ausgeglichen' && 'text-foreground'
                  )}
                >
                  {ergebnisAmount}
                </p>
              </div>

              {/* Warnungen */}
              {ergebnis.warnungen.length > 0 && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-foreground space-y-1.5"
                >
                  <p className="font-semibold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Bitte prüfen Sie Ihre Eingaben
                  </p>
                  <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                    {ergebnis.warnungen.map((warnung) => (
                      <li key={warnung}>{warnung}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Kennzahlen */}
              <dl className="grid grid-cols-1 gap-3 text-sm">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
                  <dt className="text-muted-foreground">Betriebskosten Wohnung</dt>
                  <dd
                    data-testid="gesamtkosten-wohnung"
                    className="font-semibold tabular-nums text-foreground"
                  >
                    {formatEuro(ergebnis.gesamtkostenWohnung)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
                  <dt className="text-muted-foreground">Summe Vorauszahlungen</dt>
                  <dd
                    data-testid="summe-vorauszahlungen"
                    className="font-semibold tabular-nums text-foreground"
                  >
                    {formatEuro(ergebnis.summeVorauszahlungen)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
                  <dt className="text-muted-foreground">Kosten pro m² / Monat</dt>
                  <dd
                    data-testid="kosten-pro-qm-monat"
                    className="font-semibold tabular-nums text-foreground"
                  >
                    {ergebnis.kostenProQmMonat !== null
                      ? `${formatEuro(ergebnis.kostenProQmMonat)} / m²`
                      : '–'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Durchschnitt pro Monat</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {ergebnis.kostenProMonat !== null ? formatEuro(ergebnis.kostenProMonat) : '–'}
                  </dd>
                </div>
              </dl>

              {ergebnis.zeitfaktor < 1 && ergebnis.zeitfaktor > 0 && (
                <p className="text-xs text-muted-foreground rounded-lg bg-muted/60 px-3 py-2">
                  Zeitanteil für flächen-, personen- und wohnungsbezogene Kosten:{' '}
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatNumberDe(ergebnis.zeitfaktor * 100, 1)} %
                  </span>{' '}
                  ({formatNumberDe(ergebnis.effektiveMonate, 1)} effektive Monate).
                </p>
              )}

              {/* Verteilung nach Kostenarten (kompakt) */}
              {ergebnis.gesamtkostenWohnung > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-border">
                  <p className="text-xs font-semibold text-foreground">Größte Kostenblöcke</p>
                  <ul className="space-y-2">
                    {[...ergebnis.positionen]
                      .filter((pos) => pos.wohnungsanteil > 0)
                      .sort((a, b) => b.wohnungsanteil - a.wohnungsanteil)
                      .slice(0, 4)
                      .map((pos) => {
                        const share = Math.min(
                          100,
                          (pos.wohnungsanteil / ergebnis.gesamtkostenWohnung) * 100
                        );
                        return (
                          <li key={pos.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="text-muted-foreground truncate">{pos.label}</span>
                              <span className="font-medium tabular-nums text-foreground shrink-0">
                                {formatEuro(pos.wohnungsanteil)} ({formatNumberDe(share, 0)} %)
                              </span>
                            </div>
                            <div
                              className="h-1.5 w-full rounded-full bg-muted overflow-hidden"
                              aria-hidden="true"
                            >
                              <div
                                className="h-full rounded-full bg-primary transition-[width] duration-300"
                                style={{ width: `${share}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              )}

              {/* CTA */}
              <div className="pt-3 border-t border-border space-y-2.5">
                <Button asChild className="w-full rounded-xl">
                  <Link href={ROUTES.REGISTER}>
                    Abrechnung automatisch erstellen
                    <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full rounded-xl">
                  <Link href={ROUTES.FEATURES_BETRIEBSKOSTEN}>
                    Betriebskosten-Software ansehen
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Vollständige Aufschlüsselung als zugängliche Tabelle */}
      <Card className="rounded-2xl border-border shadow-xs overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-xl">Aufschlüsselung nach Positionen</CardTitle>
          <CardDescription>
            Alle gerundeten Einzelanteile summieren sich exakt auf Ihren Gesamtbetrag.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground border-y border-border">
                <tr>
                  <th scope="col" className="px-4 sm:px-6 py-3 font-semibold">
                    Kostenart
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Umlageschlüssel
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Ausgangsbetrag
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Anteil
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Zeitfaktor
                  </th>
                  <th scope="col" className="px-4 sm:px-6 py-3 font-semibold text-right">
                    Ihr Anteil
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ergebnis.positionen.map((pos) => (
                  <tr key={pos.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 sm:px-6 py-3.5">
                      <div className="font-medium text-foreground">{pos.label}</div>
                      <div className="text-xs text-muted-foreground">{pos.betrkvRef}</div>
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                      {UMLAGESCHLUESSEL_LABELS[pos.umlageschluessel]}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-foreground whitespace-nowrap">
                      {formatEuro(pos.ausgangsbetrag)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                      {formatNumberDe(pos.anteilProzent, 1)} %
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                      {pos.umlageschluessel === 'verbrauch'
                        ? 'direkt'
                        : `${formatNumberDe(pos.zeitfaktor * 100, 1)} %`}
                    </td>
                    <td className="px-4 sm:px-6 py-3.5 text-right font-semibold tabular-nums text-foreground whitespace-nowrap">
                      {formatEuro(pos.wohnungsanteil)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/40 border-t border-border font-semibold">
                <tr>
                  <td className="px-4 sm:px-6 py-3.5 text-foreground" colSpan={2}>
                    Summe Betriebskosten
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-foreground whitespace-nowrap">
                    {formatEuro(ergebnis.summeGebaeudekosten)}
                  </td>
                  <td colSpan={2} />
                  <td className="px-4 sm:px-6 py-3.5 text-right tabular-nums text-foreground whitespace-nowrap">
                    {formatEuro(ergebnis.gesamtkostenWohnung)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
