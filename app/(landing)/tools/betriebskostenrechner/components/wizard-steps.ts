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
