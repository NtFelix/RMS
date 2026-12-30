'use client';

import type { RefObject } from 'react';
import { ArrowRight, CalendarDays, Eraser, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ObjektWohnungInput } from '@/lib/tools/betriebskosten-rechner';
import { NumberStepper } from './number-stepper';

export interface ZeitraumDraft {
  abrechnungVon: string;
  abrechnungBis: string;
  abweichendeNutzung: boolean;
  nutzungVon: string;
  nutzungBis: string;
}

interface StepObjektProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  objekt: ObjektWohnungInput;
  objektDraft: Record<keyof ObjektWohnungInput, string>;
  zeitraum: ZeitraumDraft;
  onObjektChange: (key: keyof ObjektWohnungInput, rawValue: string) => void;
  onObjektStep: (key: keyof ObjektWohnungInput, nextValue: number) => void;
  onZeitraumChange: (patch: Partial<ZeitraumDraft>) => void;
  onLoadExample: () => void;
  onReset: () => void;
  onNext: () => void;
}

export function StepObjekt({
  headingRef,
  objekt,
  objektDraft,
  zeitraum,
  onObjektChange,
  onObjektStep,
  onZeitraumChange,
  onLoadExample,
  onReset,
  onNext,
}: StepObjektProps) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
      className="space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground focus:outline-none"
          >
            1. Objekt, Wohnung &amp; Zeitraum
          </h2>
          <p className="text-sm text-muted-foreground">
            Tragen Sie die Bezugsgrößen von Gebäude und Wohnung ein. Daraus werden die
            Verteilerschlüssel berechnet.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onLoadExample}
            className="rounded-xl min-h-9"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Beispielwerte
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="rounded-xl min-h-9"
          >
            <Eraser className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Zurücksetzen
          </Button>
        </div>
      </div>

      {/* Gruppe 1: Wohnfläche */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Fläche (Verteilerschlüssel m²)
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="objekt-gesamtflaecheQm" className="text-sm font-medium">
              Gesamtfläche Gebäude
            </Label>
            <div className="relative">
              <Input
                id="objekt-gesamtflaecheQm"
                name="gesamtflaecheQm"
                type="text"
                inputMode="decimal"
                enterKeyHint="next"
                value={objektDraft.gesamtflaecheQm}
                onChange={(e) => onObjektChange('gesamtflaecheQm', e.target.value)}
                placeholder="z. B. 400"
                className="h-11 rounded-xl pr-12 text-base tabular-nums"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-muted-foreground"
              >
                m²
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="objekt-wohnungsflaecheQm" className="text-sm font-medium">
              Wohnungsfläche
            </Label>
            <div className="relative">
              <Input
                id="objekt-wohnungsflaecheQm"
                name="wohnungsflaecheQm"
                type="text"
                inputMode="decimal"
                enterKeyHint="next"
                value={objektDraft.wohnungsflaecheQm}
                onChange={(e) => onObjektChange('wohnungsflaecheQm', e.target.value)}
                placeholder="z. B. 75"
                className="h-11 rounded-xl pr-12 text-base tabular-nums"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-muted-foreground"
              >
                m²
              </span>
            </div>
          </div>
        </div>
      </fieldset>

      {/* Gruppe 2: Personen & Wohneinheiten */}
      <fieldset className="space-y-4">
        <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Personen &amp; Wohneinheiten
        </legend>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <NumberStepper
            id="objekt-anzahlWohnungen"
            label="Anzahl Wohnungen"
            value={objekt.anzahlWohnungen}
            draftValue={objektDraft.anzahlWohnungen}
            unit="Whg."
            min={0}
            max={500}
            onChangeRaw={(raw) => onObjektChange('anzahlWohnungen', raw)}
            onStep={(next) => onObjektStep('anzahlWohnungen', next)}
          />
          <NumberStepper
            id="objekt-gesamtpersonen"
            label="Gesamtpersonen Gebäude"
            value={objekt.gesamtpersonen}
            draftValue={objektDraft.gesamtpersonen}
            unit="Pers."
            min={0}
            max={500}
            onChangeRaw={(raw) => onObjektChange('gesamtpersonen', raw)}
            onStep={(next) => onObjektStep('gesamtpersonen', next)}
          />
          <NumberStepper
            id="objekt-personenWohnung"
            label="Personen in Wohnung"
            value={objekt.personenWohnung}
            draftValue={objektDraft.personenWohnung}
            unit="Pers."
            min={0}
            max={50}
            onChangeRaw={(raw) => onObjektChange('personenWohnung', raw)}
            onStep={(next) => onObjektStep('personenWohnung', next)}
          />
        </div>
      </fieldset>

      {/* Gruppe 3: Abrechnungszeitraum */}
      <fieldset className="space-y-4 rounded-2xl border border-border/80 bg-muted/20 p-4 sm:p-5">
        <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 px-1">
          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
          Abrechnungszeitraum ({objekt.abrechnungszeitraumTage} Tage)
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="zeitraum-von" className="text-sm font-medium">
              Abrechnungszeitraum von
            </Label>
            <Input
              id="zeitraum-von"
              name="abrechnungVon"
              type="date"
              value={zeitraum.abrechnungVon}
              onChange={(e) => onZeitraumChange({ abrechnungVon: e.target.value })}
              className="h-11 rounded-xl text-base tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="zeitraum-bis" className="text-sm font-medium">
              Abrechnungszeitraum bis
            </Label>
            <Input
              id="zeitraum-bis"
              name="abrechnungBis"
              type="date"
              value={zeitraum.abrechnungBis}
              onChange={(e) => onZeitraumChange({ abrechnungBis: e.target.value })}
              className="h-11 rounded-xl text-base tabular-nums"
            />
          </div>
        </div>

        <div className="pt-1">
          <label className="inline-flex items-center gap-2.5 text-sm text-foreground cursor-pointer select-none py-1">
            <input
              type="checkbox"
              checked={zeitraum.abweichendeNutzung}
              onChange={(e) => onZeitraumChange({ abweichendeNutzung: e.target.checked })}
              className="w-4 h-4 rounded accent-primary cursor-pointer"
            />
            <span>Abweichende Nutzungsdauer (z. B. unterjähriger Ein- oder Auszug)</span>
          </label>
        </div>

        {zeitraum.abweichendeNutzung ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
            <div className="space-y-1.5">
              <Label htmlFor="nutzung-von" className="text-sm font-medium">
                Nutzung von
              </Label>
              <Input
                id="nutzung-von"
                name="nutzungVon"
                type="date"
                value={zeitraum.nutzungVon}
                onChange={(e) => onZeitraumChange({ nutzungVon: e.target.value })}
                className="h-11 rounded-xl text-base tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nutzung-bis" className="text-sm font-medium">
                Nutzung bis
              </Label>
              <Input
                id="nutzung-bis"
                name="nutzungBis"
                type="date"
                value={zeitraum.nutzungBis}
                onChange={(e) => onZeitraumChange({ nutzungBis: e.target.value })}
                className="h-11 rounded-xl text-base tabular-nums"
              />
            </div>
            <p className="sm:col-span-2 text-xs text-muted-foreground">
              Berechnete Nutzungsdauer: <strong className="text-foreground tabular-nums">{objekt.nutzungstage} Tage</strong>{' '}
              von {objekt.abrechnungszeitraumTage} Tagen (Start- und Endtag zählen mit).
            </p>
          </div>
        ) : null}
      </fieldset>

      <div className="flex justify-end pt-2">
        <Button type="submit" size="lg" className="rounded-xl min-h-11 w-full sm:w-auto px-6 active:scale-[0.96]">
          Weiter zu den Kosten
          <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
