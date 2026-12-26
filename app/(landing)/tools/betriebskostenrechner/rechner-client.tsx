'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calculator } from 'lucide-react';
import {
  applyGlobalUmlageschluessel,
  berechneBetriebskosten,
  berechneTageInklusive,
  createDefaultInput,
  createEmptyInput,
  DEFAULT_INITIAL_KOSTEN_IDS,
  formatEuro,
  parseDeNumber,
  type BetriebskostenRechnerInput,
  type KostenartId,
  type KostenpositionErgebnis,
  type ObjektWohnungInput,
  type Umlageschluessel,
} from '@/lib/tools/betriebskosten-rechner';
import { StepperNav, type WizardStepId } from './components/stepper-nav';
import { StepObjekt, type ZeitraumDraft } from './components/step-objekt';
import { StepKosten } from './components/step-kosten';
import { StepVorauszahlungen } from './components/step-vorauszahlungen';
import { StepErgebnis } from './components/step-ergebnis';

type ObjektFieldKey = keyof ObjektWohnungInput;

const DEFAULT_ZEITRAUM: ZeitraumDraft = {
  abrechnungVon: '2025-01-01',
  abrechnungBis: '2025-12-31',
  abweichendeNutzung: false,
  nutzungVon: '2025-01-01',
  nutzungBis: '2025-12-31',
};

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
  const [step, setStep] = useState<WizardStepId>(1);
  const [input, setInput] = useState<BetriebskostenRechnerInput>(() => createDefaultInput());
  const [draft, setDraft] = useState<DraftState>(() => buildDraftFromInput(createDefaultInput()));
  const [activeIds, setActiveIds] = useState<KostenartId[]>(() => [...DEFAULT_INITIAL_KOSTEN_IDS]);
  const [zeitraum, setZeitraum] = useState<ZeitraumDraft>(() => ({ ...DEFAULT_ZEITRAUM }));

  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const didMountRef = useRef(false);

  // Move focus to the new step heading when transitioning steps (accessibility best practice)
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const activeIdSet = useMemo(() => new Set(activeIds), [activeIds]);

  const activePositionen = useMemo(
    () => input.kostenpositionen.filter((pos) => activeIdSet.has(pos.id)),
    [input.kostenpositionen, activeIdSet]
  );

  const inactivePositionen = useMemo(
    () => input.kostenpositionen.filter((pos) => !activeIdSet.has(pos.id)),
    [input.kostenpositionen, activeIdSet]
  );

  const ergebnis = useMemo(
    () =>
      berechneBetriebskosten({
        objekt: input.objekt,
        kostenpositionen: activePositionen,
      }),
    [input.objekt, activePositionen]
  );

  const ergebnisById = useMemo(() => {
    const map: Record<string, KostenpositionErgebnis> = {};
    for (const pos of ergebnis.positionen) {
      map[pos.id] = pos;
    }
    return map;
  }, [ergebnis.positionen]);

  const handleObjektChange = (key: ObjektFieldKey, rawValue: string) => {
    setDraft((prev) => ({
      ...prev,
      objekt: { ...prev.objekt, [key]: rawValue },
    }));
    const numericValue = parseDeNumber(rawValue);
    setInput((prev) => ({
      ...prev,
      objekt: { ...prev.objekt, [key]: numericValue },
    }));
  };

  const handleObjektStep = (key: ObjektFieldKey, nextValue: number) => {
    setDraft((prev) => ({
      ...prev,
      objekt: { ...prev.objekt, [key]: toDraftNumber(nextValue) },
    }));
    setInput((prev) => ({
      ...prev,
      objekt: { ...prev.objekt, [key]: nextValue },
    }));
  };

  const handleZeitraumChange = (patch: Partial<ZeitraumDraft>) => {
    setZeitraum((prev) => {
      const next: ZeitraumDraft = { ...prev, ...patch };
      const abrechnungsTage = berechneTageInklusive(next.abrechnungVon, next.abrechnungBis);
      const nutzungsTage = next.abweichendeNutzung
        ? berechneTageInklusive(next.nutzungVon, next.nutzungBis)
        : abrechnungsTage;

      setInput((prevInput) => ({
        ...prevInput,
        objekt: {
          ...prevInput.objekt,
          abrechnungszeitraumTage: abrechnungsTage,
          nutzungstage: nutzungsTage,
        },
      }));
      setDraft((prevDraft) => ({
        ...prevDraft,
        objekt: {
          ...prevDraft.objekt,
          abrechnungszeitraumTage: toDraftNumber(abrechnungsTage),
          nutzungstage: toDraftNumber(nutzungsTage),
        },
      }));

      return next;
    });
  };

  const handleKostenChange = (id: KostenartId, rawValue: string) => {
    setDraft((prev) => ({
      ...prev,
      kosten: { ...prev.kosten, [id]: rawValue },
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

  const handleAddPosition = (id: KostenartId) => {
    setActiveIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleRemovePosition = (id: KostenartId) => {
    setActiveIds((prev) => prev.filter((item) => item !== id));
  };

  const handleLoadExample = () => {
    const defaults = createDefaultInput();
    setInput(defaults);
    setDraft(buildDraftFromInput(defaults));
    setActiveIds([...DEFAULT_INITIAL_KOSTEN_IDS]);
    setZeitraum({ ...DEFAULT_ZEITRAUM });
  };

  const handleReset = () => {
    const empty = createEmptyInput();
    setInput(empty);
    setDraft(buildDraftFromInput(empty));
    setActiveIds([...DEFAULT_INITIAL_KOSTEN_IDS]);
    setZeitraum({ ...DEFAULT_ZEITRAUM });
  };

  return (
    <div className="max-w-4xl mx-auto rounded-3xl border border-border bg-card shadow-xs overflow-hidden">
      {/* Kopfzeile mit Fortschritts-Stepper und dezenter Live-Vorschau */}
      <div className="border-b border-border bg-muted/20 px-5 py-5 sm:px-8 sm:py-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Calculator className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Schritt {step} von 4</span>
          </div>

          {step < 4 ? (
            <div
              data-testid="live-vorschau"
              className="text-xs sm:text-sm text-muted-foreground tabular-nums"
            >
              Zwischenstand:{' '}
              <strong className="text-foreground font-semibold">
                {formatEuro(ergebnis.gesamtkostenWohnung)}
              </strong>{' '}
              / Zeitraum
              {ergebnis.kostenProMonat !== null ? (
                <span> ({formatEuro(ergebnis.kostenProMonat)} / Monat)</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <StepperNav currentStep={step} onSelectStep={setStep} />
      </div>

      {/* Aktiver Schritt */}
      <div className="p-5 sm:p-8 space-y-6">
        {ergebnis.warnungen.length > 0 ? (
          <div
            role="alert"
            className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <ul className="space-y-1">
              {ergebnis.warnungen.map((warnung) => (
                <li key={warnung}>{warnung}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {step === 1 ? (
          <StepObjekt
            headingRef={headingRef}
            objekt={input.objekt}
            objektDraft={draft.objekt}
            zeitraum={zeitraum}
            onObjektChange={handleObjektChange}
            onObjektStep={handleObjektStep}
            onZeitraumChange={handleZeitraumChange}
            onLoadExample={handleLoadExample}
            onReset={handleReset}
            onNext={() => setStep(2)}
          />
        ) : null}

        {step === 2 ? (
          <StepKosten
            headingRef={headingRef}
            activePositionen={activePositionen}
            inactivePositionen={inactivePositionen}
            kostenDraft={draft.kosten}
            ergebnisById={ergebnisById}
            onKostenChange={handleKostenChange}
            onSchluesselChange={handleSchluesselChange}
            onGlobalSchluessel={handleGlobalSchluessel}
            onAddPosition={handleAddPosition}
            onRemovePosition={handleRemovePosition}
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
          />
        ) : null}

        {step === 3 ? (
          <StepVorauszahlungen
            headingRef={headingRef}
            objekt={input.objekt}
            objektDraft={draft.objekt}
            summeVorauszahlungen={ergebnis.summeVorauszahlungen}
            onObjektChange={handleObjektChange}
            onObjektStep={handleObjektStep}
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
          />
        ) : null}

        {step === 4 ? (
          <StepErgebnis
            headingRef={headingRef}
            ergebnis={ergebnis}
            onEditStep={setStep}
          />
        ) : null}
      </div>
    </div>
  );
}
