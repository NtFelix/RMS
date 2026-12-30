'use client';

import type { RefObject } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatEuro, type ObjektWohnungInput } from '@/lib/tools/betriebskosten-rechner';
import { NumberStepper } from './number-stepper';

interface StepVorauszahlungenProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  objekt: ObjektWohnungInput;
  objektDraft: Record<keyof ObjektWohnungInput, string>;
  summeVorauszahlungen: number;
  onObjektChange: (key: keyof ObjektWohnungInput, rawValue: string) => void;
  onObjektStep: (key: keyof ObjektWohnungInput, nextValue: number) => void;
  onBack: () => void;
  onNext: () => void;
}

export function StepVorauszahlungen({
  headingRef,
  objekt,
  objektDraft,
  summeVorauszahlungen,
  onObjektChange,
  onObjektStep,
  onBack,
  onNext,
}: StepVorauszahlungenProps) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
      className="space-y-8"
    >
      <div className="space-y-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground focus:outline-none"
        >
          3. Geleistete Vorauszahlungen
        </h2>
        <p className="text-sm text-muted-foreground">
          Optional: Tragen Sie die vereinbarten monatlichen Nebenkosten-Vorauszahlungen ein, um
          sofort Nachzahlung oder Guthaben zu sehen.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="space-y-1.5">
          <Label htmlFor="objekt-monatlicheVorauszahlung" className="text-sm font-medium">
            Monatliche Vorauszahlung
          </Label>
          <div className="relative">
            <Input
              id="objekt-monatlicheVorauszahlung"
              name="monatlicheVorauszahlung"
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              value={objektDraft.monatlicheVorauszahlung}
              onChange={(e) => onObjektChange('monatlicheVorauszahlung', e.target.value)}
              placeholder="z. B. 220"
              className="h-11 rounded-xl pr-10 text-base tabular-nums"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-medium text-muted-foreground"
            >
              €
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Ohne Vorauszahlung (0 €) erhalten Sie die reinen jährlichen und monatlichen Kosten.
          </p>
        </div>

        <NumberStepper
          id="objekt-vorauszahlungMonate"
          label="Anzahl gezahlter Monate"
          value={objekt.vorauszahlungMonate}
          draftValue={objektDraft.vorauszahlungMonate}
          unit="Mon."
          min={0}
          max={24}
          onChangeRaw={(raw) => onObjektChange('vorauszahlungMonate', raw)}
          onStep={(next) => onObjektStep('vorauszahlungMonate', next)}
        />
      </div>

      <div className="rounded-2xl border border-border/80 bg-muted/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-foreground">Summe Vorauszahlungen</div>
          <div className="text-xs text-muted-foreground">
            {formatEuro(objekt.monatlicheVorauszahlung)} × {objekt.vorauszahlungMonate} Monate
          </div>
        </div>
        <div className="text-2xl font-bold tabular-nums text-foreground">
          {formatEuro(summeVorauszahlungen)}
        </div>
      </div>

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
          Ergebnis berechnen
          <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}
