'use client';

import type { RefObject } from 'react';
import { ArrowLeft, ArrowRight, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  formatEuro,
  UMLAGESCHLUESSEL_OPTIONS,
  type KostenartId,
  type KostenpositionErgebnis,
  type KostenpositionInput,
  type Umlageschluessel,
} from '@/lib/tools/betriebskosten-rechner';

interface StepKostenProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  activePositionen: KostenpositionInput[];
  inactivePositionen: KostenpositionInput[];
  kostenDraft: Record<KostenartId, string>;
  ergebnisById: Record<string, KostenpositionErgebnis>;
  onKostenChange: (id: KostenartId, rawValue: string) => void;
  onSchluesselChange: (id: KostenartId, schluessel: Umlageschluessel) => void;
  onGlobalSchluessel: (schluessel: Umlageschluessel) => void;
  onAddPosition: (id: KostenartId) => void;
  onRemovePosition: (id: KostenartId) => void;
  onBack: () => void;
  onNext: () => void;
}

export function StepKosten({
  headingRef,
  activePositionen,
  inactivePositionen,
  kostenDraft,
  ergebnisById,
  onKostenChange,
  onSchluesselChange,
  onGlobalSchluessel,
  onAddPosition,
  onRemovePosition,
  onBack,
  onNext,
}: StepKostenProps) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
      className="space-y-6"
    >
      <div className="space-y-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground focus:outline-none"
        >
          2. Umlagefähige Betriebskosten (§ 2 BetrKV)
        </h2>
        <p className="text-sm text-muted-foreground">
          Tragen Sie die Jahresgesamtkosten des Gebäudes ein – oder bei „direkt / nach Verbrauch“
          den konkreten Anteil der Wohnung.
        </p>
      </div>

      {/* Globaler Schnell-Umschalter */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
        <span className="text-xs font-medium text-muted-foreground mr-1">
          Alle umlegen nach:
        </span>
        {UMLAGESCHLUESSEL_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onGlobalSchluessel(opt.value)}
            className="h-8 rounded-lg text-xs"
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* Aktive Kostenpositionen */}
      {activePositionen.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Noch keine Kostenposition ausgewählt. Wählen Sie unten eine oder mehrere BetrKV-Positionen
          aus.
        </div>
      ) : (
        <div className="space-y-3">
          {activePositionen.map((pos) => {
            const calculated = ergebnisById[pos.id];
            const amountId = `kosten-betrag-${pos.id}`;
            const keyId = `kosten-schluessel-${pos.id}`;

            return (
              <div
                key={pos.id}
                className="rounded-2xl border border-border/80 bg-background/70 p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end"
              >
                <div className="md:col-span-4 flex items-start justify-between gap-2 md:self-center">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground leading-snug">
                      {pos.label}
                    </div>
                    <div className="text-xs text-muted-foreground">{pos.betrkvRef}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemovePosition(pos.id)}
                    aria-label={`${pos.label} entfernen`}
                    className="md:hidden h-9 w-9 shrink-0 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <Label htmlFor={amountId} className="text-xs text-muted-foreground">
                    {pos.umlageschluessel === 'verbrauch' ? 'Wohnungsanteil (€)' : 'Gebäudekosten (€)'}
                  </Label>
                  <div className="relative">
                    <Input
                      id={amountId}
                      name={amountId}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      value={kostenDraft[pos.id] ?? ''}
                      onChange={(e) => onKostenChange(pos.id, e.target.value)}
                      className="h-11 rounded-xl pr-8 text-base tabular-nums"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-muted-foreground"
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
                    name={keyId}
                    value={pos.umlageschluessel}
                    onChange={(e) => onSchluesselChange(pos.id, e.target.value as Umlageschluessel)}
                    className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {UMLAGESCHLUESSEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2 md:self-center">
                  <div className="md:text-right">
                    <div className="text-[11px] text-muted-foreground">Ihr Anteil</div>
                    <div className="text-sm font-semibold tabular-nums text-foreground">
                      {formatEuro(calculated?.wohnungsanteil ?? 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemovePosition(pos.id)}
                    aria-label={`${pos.label} entfernen`}
                    className="hidden md:inline-flex h-9 w-9 shrink-0 rounded-lg items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick-Add-Chips für weitere BetrKV-Positionen (Vermietly-Muster) */}
      {inactivePositionen.length > 0 ? (
        <div className="space-y-2.5 pt-2">
          <div className="text-xs font-medium text-muted-foreground">
            Weitere typische Kostenarten hinzufügen:
          </div>
          <div className="flex flex-wrap gap-2">
            {inactivePositionen.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => onAddPosition(pos.id)}
                className="min-h-10 px-3.5 py-2 rounded-full border border-border bg-background hover:bg-muted/70 hover:border-primary/40 text-xs sm:text-sm font-medium text-foreground inline-flex items-center gap-1.5 transition-colors active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                {pos.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onBack}
          className="rounded-xl min-h-11 w-full sm:w-auto"
        >
          <ArrowLeft className="w-4 h-4 mr-2" aria-hidden="true" />
          Zurück
        </Button>
        <Button type="submit" size="lg" className="rounded-xl min-h-11 w-full sm:w-auto px-6 active:scale-[0.96]">
          Weiter zu Vorauszahlungen
          <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
