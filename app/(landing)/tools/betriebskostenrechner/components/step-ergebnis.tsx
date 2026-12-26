'use client';

import type { RefObject } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/lib/constants';
import { IS_PREVIEW_PHASE, PREVIEW_FREE_UNIT_LIMIT } from '@/lib/constants/preview-phase';
import { cn } from '@/lib/utils';
import {
  bewerteKostenProQm,
  DMB_ORIENTIERUNGSWERT_PRO_QM_MONAT,
  formatEuro,
  formatNumberDe,
  UMLAGESCHLUESSEL_LABELS,
  type BetriebskostenErgebnis,
  type ErgebnisTyp,
  type KostenpositionErgebnis,
} from '@/lib/tools/betriebskosten-rechner';
import type { WizardStepId } from './wizard-steps';

const SALDO_META: Record<
  ErgebnisTyp,
  { label: string; cardClass: string; textClass: string }
> = {
  nachzahlung: {
    label: 'Voraussichtliche Nachzahlung',
    cardClass: 'border-rose-500/25 bg-rose-500/5',
    textClass: 'text-rose-700 dark:text-rose-300',
  },
  guthaben: {
    label: 'Voraussichtliches Guthaben',
    cardClass: 'border-emerald-500/25 bg-emerald-500/5',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  ausgeglichen: {
    label: 'Abrechnung ausgeglichen',
    cardClass: 'border-border bg-muted/30',
    textClass: 'text-foreground',
  },
};

const BENCHMARK_BAR_CLASSES = {
  guenstig: 'bg-emerald-500',
  ueblich: 'bg-primary',
  erhoeht: 'bg-amber-500',
} as const;

function SaldoIcon({ typ }: { typ: ErgebnisTyp }) {
  if (typ === 'nachzahlung') {
    return <TrendingUp className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />;
  }
  if (typ === 'guthaben') {
    return (
      <TrendingDown
        className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    );
  }
  return <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />;
}

function ErgebnisSaldoCard({ ergebnis }: { ergebnis: BetriebskostenErgebnis }) {
  const meta = SALDO_META[ergebnis.ergebnisTyp];
  return (
    <div
      className={cn(
        'lg:col-span-5 rounded-2xl border p-6 flex flex-col justify-between gap-4',
        meta.cardClass
      )}
    >
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <SaldoIcon typ={ergebnis.ergebnisTyp} />
        <span>{meta.label}</span>
      </div>

      <div
        data-testid="ergebnis-saldo"
        className={cn('text-3xl sm:text-4xl font-bold tracking-tight tabular-nums', meta.textClass)}
      >
        {formatEuro(Math.abs(ergebnis.saldo))}
      </div>

      <div className="space-y-1.5 pt-3 border-t border-border/60 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Betriebskosten Wohnung</span>
          <span data-testid="gesamtkosten-wohnung" className="font-semibold tabular-nums">
            {formatEuro(ergebnis.gesamtkostenWohnung)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Summe Vorauszahlungen</span>
          <span data-testid="summe-vorauszahlungen" className="font-semibold tabular-nums">
            {formatEuro(ergebnis.summeVorauszahlungen)}
          </span>
        </div>
      </div>
    </div>
  );
}

function MonatswerteCard({ ergebnis }: { ergebnis: BetriebskostenErgebnis }) {
  const benchmark = bewerteKostenProQm(ergebnis.kostenProQmMonat);
  return (
    <div className="lg:col-span-7 rounded-2xl border border-border bg-background/70 p-6 space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs text-muted-foreground">Kosten pro m² / Monat</div>
          <div className="text-2xl font-bold tabular-nums text-foreground mt-0.5">
            {ergebnis.kostenProQmMonat !== null
              ? `${formatNumberDe(ergebnis.kostenProQmMonat, 2)} €`
              : '–'}
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground">Empfohlene Vorauszahlung / Mon.</div>
          <div className="text-2xl font-bold tabular-nums text-foreground mt-0.5">
            {ergebnis.kostenProMonat !== null ? formatEuro(ergebnis.kostenProMonat) : '–'}
          </div>
        </div>
      </div>

      {benchmark ? (
        <div className="space-y-2.5 pt-4 border-t border-border/70">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Einordnung: {benchmark.label}
            </span>
            <span className="text-muted-foreground tabular-nums">
              Richtwert: {formatNumberDe(DMB_ORIENTIERUNGSWERT_PRO_QM_MONAT, 2)} €/m²
            </span>
          </div>

          <div className="relative h-2.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-200',
                BENCHMARK_BAR_CLASSES[benchmark.stufe]
              )}
              style={{ width: `${benchmark.prozentImBalken}%` }}
            />
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">{benchmark.beschreibung}</p>
        </div>
      ) : null}
    </div>
  );
}

function PositionsTabelle({
  positionen,
  summeGebaeudekosten,
  gesamtkostenWohnung,
}: {
  positionen: KostenpositionErgebnis[];
  summeGebaeudekosten: number;
  gesamtkostenWohnung: number;
}) {
  const countLabel = positionen.length === 1 ? 'Position' : 'Positionen';
  return (
    <div className="rounded-2xl border border-border overflow-hidden">
      <div className="px-5 py-3.5 bg-muted/30 border-b border-border flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Aufschlüsselung nach Positionen</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {positionen.length} {countLabel}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="text-left font-medium py-3 px-5">
                Kostenart
              </th>
              <th scope="col" className="text-left font-medium py-3 px-4">
                Umlageschlüssel
              </th>
              <th scope="col" className="text-right font-medium py-3 px-4">
                Ausgangsbetrag
              </th>
              <th scope="col" className="text-right font-medium py-3 px-4">
                Anteil
              </th>
              <th scope="col" className="text-right font-medium py-3 px-5">
                Ihr Anteil
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {positionen.map((pos) => (
              <tr key={pos.id} className="hover:bg-muted/20">
                <td className="py-3 px-5">
                  <div className="font-medium text-foreground">{pos.label}</div>
                  <div className="text-xs text-muted-foreground">{pos.betrkvRef}</div>
                </td>
                <td className="py-3 px-4 text-muted-foreground">
                  {UMLAGESCHLUESSEL_LABELS[pos.umlageschluessel]}
                </td>
                <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">
                  {formatEuro(pos.ausgangsbetrag)}
                </td>
                <td className="py-3 px-4 text-right tabular-nums text-muted-foreground">
                  {formatNumberDe(pos.anteilProzent, 1)} %
                  {pos.zeitfaktor < 1
                    ? ` · ${formatNumberDe(pos.zeitfaktor * 100, 0)} % Zeit`
                    : ''}
                </td>
                <td className="py-3 px-5 text-right font-semibold tabular-nums text-foreground">
                  {formatEuro(pos.wohnungsanteil)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-muted/30 font-semibold">
              <td className="py-3.5 px-5" colSpan={2}>
                Summe Betriebskosten
              </td>
              <td className="py-3.5 px-4 text-right tabular-nums text-muted-foreground">
                {formatEuro(summeGebaeudekosten)}
              </td>
              <td className="py-3.5 px-4" />
              <td className="py-3.5 px-5 text-right tabular-nums text-foreground">
                {formatEuro(gesamtkostenWohnung)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

interface StepErgebnisProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  ergebnis: BetriebskostenErgebnis;
  onEditStep: (step: WizardStepId) => void;
}

export function StepErgebnis({ headingRef, ergebnis, onEditStep }: StepErgebnisProps) {
  const ctaHinweis = IS_PREVIEW_PHASE
    ? `Aktuell bis ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen kostenlos – ohne Kreditkarte.`
    : '14 Tage kostenlos testen – keine Kreditkarte erforderlich.';

  return (
    <div className="space-y-8" aria-live="polite">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground focus:outline-none"
          >
            4. Ergebnis &amp; Aufschlüsselung
          </h2>
          <p className="text-sm text-muted-foreground">
            Zusammenfassung der anteiligen Betriebskosten und Saldoberechnung.
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEditStep(2)}
            className="rounded-xl min-h-9"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Kosten anpassen
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="rounded-xl min-h-9"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Drucken / PDF
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <ErgebnisSaldoCard ergebnis={ergebnis} />
        <MonatswerteCard ergebnis={ergebnis} />
      </div>

      <PositionsTabelle
        positionen={ergebnis.positionen}
        summeGebaeudekosten={ergebnis.summeGebaeudekosten}
        gesamtkostenWohnung={ergebnis.gesamtkostenWohnung}
      />

      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <div className="text-base font-semibold text-foreground">
            Fertige PDF-Abrechnung für alle Wohnungen erstellen
          </div>
          <p className="text-sm text-muted-foreground">
            In Mietevo werden Zählerstände, Leerstand und Vorauszahlungen automatisch verrechnet.{' '}
            {ctaHinweis}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
          <Button asChild size="lg" className="rounded-xl min-h-11">
            <Link href={ROUTES.REGISTER}>
              Kostenlos starten
              <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-xl min-h-11">
            <Link href={ROUTES.FEATURES_BETRIEBSKOSTEN}>Zur Software</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
