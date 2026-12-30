'use client';

import { Minus, Plus } from 'lucide-react';
import { Label } from '@/components/ui/label';

interface NumberStepperProps {
  id: string;
  label: string;
  value: number;
  draftValue: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  onChangeRaw: (raw: string) => void;
  onStep: (nextValue: number) => void;
}

export function NumberStepper({
  id,
  label,
  value,
  draftValue,
  unit,
  min = 0,
  max = 999,
  step = 1,
  onChangeRaw,
  onStep,
}: NumberStepperProps) {
  const canDecrement = value > min;
  const canIncrement = value < max;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      <div className="flex items-center rounded-xl border border-input bg-background overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1">
        <button
          type="button"
          onClick={() => onStep(Math.max(min, value - step))}
          disabled={!canDecrement}
          aria-label={`${label} verringern`}
          className="h-11 w-11 shrink-0 flex items-center justify-center text-muted-foreground hover:bg-muted/70 hover:text-foreground disabled:opacity-40 disabled:pointer-events-none transition-colors active:scale-95"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="relative flex-1 flex items-center justify-center min-w-0">
          <input
            id={id}
            name={id}
            type="text"
            inputMode="numeric"
            enterKeyHint="next"
            value={draftValue}
            onChange={(e) => onChangeRaw(e.target.value)}
            className="w-full h-11 bg-transparent text-center text-base font-medium tabular-nums text-foreground focus:outline-none px-2"
          />
          {unit ? (
            <span
              aria-hidden="true"
              className="pr-2 text-xs font-medium text-muted-foreground select-none shrink-0"
            >
              {unit}
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onStep(Math.min(max, value + step))}
          disabled={!canIncrement}
          aria-label={`${label} erhöhen`}
          className="h-11 w-11 shrink-0 flex items-center justify-center text-muted-foreground hover:bg-muted/70 hover:text-foreground disabled:opacity-40 disabled:pointer-events-none transition-colors active:scale-95"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
