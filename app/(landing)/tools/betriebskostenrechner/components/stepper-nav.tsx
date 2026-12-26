'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type WizardStepId = 1 | 2 | 3 | 4;

export interface WizardStepMeta {
  id: WizardStepId;
  label: string;
  shortLabel: string;
}

export const WIZARD_STEPS: ReadonlyArray<WizardStepMeta> = [
  { id: 1, label: 'Objekt & Zeitraum', shortLabel: 'Objekt' },
  { id: 2, label: 'Betriebskosten', shortLabel: 'Kosten' },
  { id: 3, label: 'Vorauszahlungen', shortLabel: 'Vorauszahlung' },
  { id: 4, label: 'Ergebnis', shortLabel: 'Ergebnis' },
];

interface StepperNavProps {
  currentStep: WizardStepId;
  onSelectStep: (step: WizardStepId) => void;
}

export function StepperNav({ currentStep, onSelectStep }: StepperNavProps) {
  return (
    <nav aria-label="Fortschritt im Betriebskostenrechner" className="print:hidden">
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {WIZARD_STEPS.map((step) => {
          const isActive = step.id === currentStep;
          const isCompleted = step.id < currentStep;

          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => onSelectStep(step.id)}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'w-full min-h-11 px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98]',
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : isCompleted
                      ? 'border-primary/30 bg-primary/5 text-foreground hover:bg-primary/10'
                      : 'border-border bg-background/60 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums',
                    isActive
                      ? 'bg-primary-foreground text-primary'
                      : isCompleted
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                  )}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[2.25]" /> : step.id}
                </span>
                <span className="text-xs sm:text-sm font-medium leading-tight truncate">
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
