"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Loader2, Plus, Trash2 } from "lucide-react";
import { createAbrechnungCalculationAction } from "@/app/betriebskosten-actions";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { captureGuideEvent, useOnboardingStore } from "@/hooks/use-onboarding-store";
import { useToast } from "@/hooks/use-toast";
import { BRAND_NAME, LOGO_URL } from "@/lib/constants";
import {
  FELDER_JE_SCHRITT,
  WEITERE_KOSTENARTEN,
  felderAusStatus,
  mieterName,
  pruefeSchritt,
  vorgeschlagenesJahr,
  waehlbareJahre,
  type Fehler,
  type Felder,
  type Kostenzeile,
  type TextFeld,
} from "@/lib/onboarding/felder";
import { alsErgebnis, type Abrechnungsergebnis } from "@/lib/onboarding/preview";
import {
  QUICK_START_STEPS,
  STEP_LABELS,
  availableSteps,
  isStepDone,
  nextOpenStep,
  type OnboardingStatus,
  type QuickStartStep,
} from "@/lib/onboarding/progress";
import { formatEuro } from "@/lib/onboarding/zahlen";
import { cn } from "@/lib/utils";
import { generateId } from "@/lib/utils/generate-id";
import { createSaveQueue, type SaveError, type SaveQueueState } from "./save-queue";
import { SettlementPreview } from "./settlement-preview";

/** Result page after the last question. `ergebnis` is missing if the settlement is saved but could not be calculated. */
interface Abschluss {
  ergebnis: Abrechnungsergebnis | null;
  meldung?: string;
}

function frage(schritt: QuickStartStep, felder: Felder, hatAnschriftFelder: boolean): { title: string; description: string } {
  switch (schritt) {
    case "absender":
      return {
        title: "Wer verschickt die Abrechnung?",
        description: hatAnschriftFelder
          ? "Ihr Name und Ihre Anschrift stehen als Absender auf dem Schreiben."
          : "Ihr Name steht als Absender auf dem Schreiben.",
      };
    case "haus":
      return {
        title: "Wo steht Ihr Haus?",
        description: "Fangen Sie mit einem Haus an. Weitere können Sie später jederzeit anlegen.",
      };
    case "wohnung":
      return {
        title: "Welche Wohnung vermieten Sie?",
        description: "Die Größe bestimmt, welchen Anteil der Hauskosten Ihr Mieter trägt.",
      };
    case "mieter":
      return {
        title: "Wer wohnt dort?",
        description: "Die monatlichen Vorauszahlungen werden mit den Kosten verrechnet.",
      };
    case "kosten":
      return {
        title: `Welche Kosten hatte das Haus ${felder.jahr}?`,
        description: `Tragen Sie die Jahresbeträge für das ganze Haus ein. Den Anteil für ${mieterName(felder)} rechnet ${BRAND_NAME} nach Wohnfläche aus.`,
      };
  }
}

/**
 * Full-page start for new users: one question per page, next to it the first settlement fills up. Every answer is saved
 * in the background as a normal house, apartment or tenant while the next question is already open; only the settlement
 * at the end is waited for. The component stays mounted while it is closed, so
 * inputs that are not saved yet are still there when the user comes back.
 */
export function QuickStart() {
  const status = useOnboardingStore((s) => s.status);
  const isOpen = useOnboardingStore((s) => s.isQuickStartOpen);
  if (!status) return null;
  return <QuickStartDialog status={status} isOpen={isOpen} />;
}

function QuickStartDialog({ status, isOpen }: { status: OnboardingStatus; isOpen: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const [schritt, setSchritt] = useState<QuickStartStep>(() => nextOpenStep(status) ?? "absender");
  const [eingaben, setEingaben] = useState<Partial<Felder>>({});
  const [fehler, setFehler] = useState<Fehler>({});
  const [aktivesFeld, setAktivesFeld] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [{ offen, fehler: speicherfehler }, setQueueState] = useState<SaveQueueState>({ offen: [], fehler: null });
  /** Steps answered since the quick start was opened; only these can be changed here again. */
  const [beantwortet, setBeantwortet] = useState<QuickStartStep[]>([]);
  const [abschluss, setAbschluss] = useState<Abschluss | null>(null);
  const abrechnungId = useRef<string | undefined>(undefined);

  // `toast`, the router and the state setters stay the same, so the queue can keep those of the first render
  const [queue] = useState(() =>
    createSaveQueue({
      onChange: (state) => {
        setQueueState(state);
        // While the quick start is open, it shows the error itself
        if (state.fehler && !useOnboardingStore.getState().isQuickStartOpen) {
          toast({ title: state.fehler.title, description: state.fehler.message, variant: "destructive" });
        }
      },
      onSaved: (gespeichert, werte, result) => {
        if (result.warning) toast({ title: "Anschrift nicht gespeichert", description: result.warning, variant: "destructive" });
        if (gespeichert === "kosten") abrechnungId.current = result.abrechnungId;
        else {
          // From now on the stored values count, except for what was typed since. The costs stay for the last page
          const felder = FELDER_JE_SCHRITT[gespeichert];
          setEingaben((alt) =>
            Object.fromEntries(
              Object.entries(alt).filter(([feld, wert]) => !felder.includes(feld as keyof Felder) || wert !== werte[feld as keyof Felder]),
            ),
          );
        }
        // The page behind shows the new record as soon as the quick start closes
        if (gespeichert !== "absender") router.refresh();
      },
    }),
  );

  // Opening leads to the first open question, also if something was created in the normal forms in the meantime
  const [warOffen, setWarOffen] = useState(isOpen);
  if (isOpen !== warOffen) {
    setWarOffen(isOpen);
    if (isOpen) {
      // While it was closed, the records may have got more data in the normal forms, which saving a step again would drop
      setBeantwortet([]);
      setSchritt(speicherfehler?.schritt ?? nextOpenStep(status, undefined, offen) ?? "absender");
      setAbschluss(null);
      setFehler({});
    }
  }

  const heute = new Date();
  const felder: Felder = {
    ...felderAusStatus(status, heute),
    // The tenant may not be stored yet: the suggested year must not change while the costs are typed
    ...(eingaben.mieterEinzug && { jahr: vorgeschlagenesJahr(eingaben.mieterEinzug, heute) }),
    ...eingaben,
  };
  const schritte = availableSteps(status);
  // The address is stored at the Stripe customer; without one there is nowhere to save it
  const hatAnschriftFelder = status.setup.stripeCustomerId !== null;
  const { title, description } = frage(schritt, felder, hatAnschriftFelder);
  const vorheriger = beantwortet.findLast((entry) => schritte.indexOf(entry) < schritte.indexOf(schritt));

  // Closing the tab now would lose the answers. What the server refused stays unsaved anyway
  const istUngesichert = offen.length > 0 && speicherfehler?.art !== "abgelehnt";
  useEffect(() => {
    if (!istUngesichert) return;
    const warnen = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warnen);
    return () => window.removeEventListener("beforeunload", warnen);
  }, [istUngesichert]);

  // The first invalid field gets the focus, so its message is read out and the user can type right away
  useEffect(() => {
    if (Object.keys(fehler).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [fehler]);

  // Every question starts in its first empty field. When the page opens, the dialog calls this once its content exists
  const focusFirstField = () => {
    const inputs = [...(formRef.current?.querySelectorAll<HTMLInputElement>("input:not(:disabled)") ?? [])];
    (inputs.find((input) => !input.value) ?? inputs[0])?.focus();
  };
  useEffect(focusFirstField, [schritt]);

  const setFeld = <K extends keyof Felder>(feld: K, wert: Felder[K]) => setEingaben((alt) => ({ ...alt, [feld]: wert }));

  const goTo = (next: QuickStartStep) => {
    setFehler({});
    setAktivesFeld(null);
    setSchritt(next);
  };

  const calculate = async (neu: OnboardingStatus, abrechnungId: string | undefined): Promise<Abschluss> => {
    const ohneBetraege = { ergebnis: null, meldung: "Die Beträge sehen Sie in der Abrechnung unter „Betriebskosten“." };
    if (!abrechnungId) return ohneBetraege;
    try {
      const { success, data, message } = await createAbrechnungCalculationAction(abrechnungId);
      const mieter = data?.tenantCalculations.find(({ tenantId }) => tenantId === neu.progress?.mieter?.id);
      return success && mieter ? { ergebnis: alsErgebnis(mieter), meldung: message } : ohneBetraege;
    } catch (error) {
      console.error("Quick start: calculation failed", error);
      return ohneBetraege;
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    const gefunden = pruefeSchritt(schritt, felder, status);
    setFehler(gefunden);
    if (Object.keys(gefunden).length > 0) return;

    const next = nextOpenStep(status, schritt, offen);
    if (!next && speicherfehler && speicherfehler.schritt !== schritt) {
      goTo(speicherfehler.schritt);
      return;
    }
    // Going back and forth without a change saves nothing
    const istUnveraendert = isStepDone(status, schritt) && FELDER_JE_SCHRITT[schritt].every((feld) => eingaben[feld] === undefined);
    if (!istUnveraendert) queue.add(schritt, felder);
    setBeantwortet((alt) => [...alt.filter((entry) => entry !== schritt), schritt]);
    if (next) {
      goTo(next);
      return;
    }

    // Only the last step waits: its page shows the stored settlement
    setIsSaving(true);
    try {
      const gescheitert = await queue.drained();
      const neu = useOnboardingStore.getState().status;
      if (gescheitert || !neu) {
        if (gescheitert && gescheitert.schritt !== schritt) goTo(gescheitert.schritt);
        return;
      }
      const letzte = schritt === "kosten" ? await calculate(neu, abrechnungId.current) : null;
      captureGuideEvent("completed", schritte.length, schritte.length, "quick_start");
      if (letzte) {
        setAktivesFeld(null);
        setAbschluss(letzte);
      } else useOnboardingStore.getState().pauseQuickStart();
    } finally {
      setIsSaving(false);
    }
  };

  const text = (
    feld: TextFeld,
    label: string,
    { className, suffix, hint, ...input }: { className?: string; suffix?: string; hint?: string } & React.ComponentProps<typeof Input> = {},
  ) => (
    <Field id={`${formId}-${feld}`} label={label} error={fehler[feld]} hint={hint} className={className}>
      {(aria) => (
        <WithSuffix suffix={suffix}>
          <Input
            {...aria}
            maxLength={200}
            autoComplete="off"
            inputMode={suffix ? "decimal" : undefined}
            {...input}
            className={cn(
              "h-11 md:text-[15px]",
              suffix && "pr-10 tabular-nums",
            )}
            value={felder[feld]}
            onChange={(event) => setFeld(feld, event.target.value)}
            onFocus={() => setAktivesFeld(feld)}
            disabled={isSaving}
          />
        </WithSuffix>
      )}
    </Field>
  );

  return (
    <DialogPrimitive.Root open={isOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          // Only the buttons close the page: Escape would throw the user out in the middle of a form
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            focusFirstField();
          }}
          className="fixed inset-0 z-50 grid bg-background outline-hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]"
        >
          <div className="flex min-h-0 flex-col overflow-y-auto px-5 py-6 sm:px-12 lg:px-[4.5rem] lg:py-8">
            <header className="mb-7 flex min-h-10 shrink-0 items-center justify-between gap-4">
              <span className="flex items-center gap-2.5 font-semibold">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={LOGO_URL} alt="" className="size-8 object-contain" />
                {BRAND_NAME}
              </span>
              {!abschluss && (
                <Button
                  type="button"
                  variant="ghost"
                  className="-mr-3 font-normal text-muted-foreground hover:shadow-none"
                  disabled={isSaving}
                  onClick={() => useOnboardingStore.getState().pauseQuickStart()}
                >
                  Später weitermachen
                </Button>
              )}
            </header>

            {schritte.length > 1 && <Stepper steps={schritte} current={abschluss ? null : schritt} status={status} offen={offen} fehler={speicherfehler?.schritt} />}

            {abschluss ? (
              <Result
                abschluss={abschluss}
                name={mieterName(felder)}
                onTour={() => useOnboardingStore.getState().startTour()}
                onClose={() => useOnboardingStore.getState().pauseQuickStart()}
              />
            ) : (
              <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-1 flex-col pt-10 lg:pt-14">
                {speicherfehler && (
                  <SaveErrorNotice
                    fehler={speicherfehler}
                    istHier={speicherfehler.schritt === schritt}
                    onRetry={queue.retry}
                    onGoTo={() => goTo(speicherfehler.schritt)}
                  />
                )}
                <div key={schritt} className="max-w-[580px] animate-fade-in">
                  <DialogPrimitive.Title className="max-w-[14em] text-balance text-[28px] font-semibold leading-tight tracking-tight lg:text-[34px]">
                    {title}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="mb-8 mt-3 max-w-[34em] text-muted-foreground">
                    {description}
                  </DialogPrimitive.Description>

                  {schritt === "absender" && (
                    <Grid>
                      {text("absenderVorname", "Vorname", { autoComplete: "given-name", maxLength: 100, className: "sm:col-span-3" })}
                      {text("absenderNachname", "Nachname", { autoComplete: "family-name", maxLength: 100, className: "sm:col-span-3" })}
                      {hatAnschriftFelder && (
                        <>
                          {text("absenderStrasse", "Straße und Hausnummer (optional)", { autoComplete: "address-line1", className: "sm:col-span-6" })}
                          {text("absenderPlz", "PLZ", { autoComplete: "postal-code", maxLength: 20, className: "sm:col-span-2" })}
                          {text("absenderOrt", "Ort", { autoComplete: "address-level2", maxLength: 100, className: "sm:col-span-4" })}
                        </>
                      )}
                    </Grid>
                  )}

                  {schritt === "haus" && (
                    <Grid>
                      {text("hausStrasse", "Straße und Hausnummer", { className: "sm:col-span-6" })}
                      {text("hausPlz", "PLZ", { inputMode: "numeric", maxLength: 5, className: "sm:col-span-2" })}
                      {text("hausOrt", "Ort", { maxLength: 100, className: "sm:col-span-4" })}
                      {text("hausFlaeche", "Eigene Gesamtwohnfläche (optional)", {
                        suffix: "m²",
                        placeholder: "Automatisch",
                        className: "sm:col-span-6",
                        hint: `Ohne Angabe rechnet ${BRAND_NAME} mit der Summe der Wohnungen, die Sie anlegen. Hat das Haus weitere Wohnungen, tragen Sie die Fläche des ganzen Hauses ein, sonst trägt Ihr Mieter alle Kosten allein.`,
                      })}
                    </Grid>
                  )}

                  {schritt === "wohnung" && (
                    <Grid>
                      {text("wohnungName", "Bezeichnung", { placeholder: "z. B. EG links", className: "sm:col-span-6" })}
                      {text("wohnungGroesse", "Größe", { suffix: "m²", className: "sm:col-span-3" })}
                      {text("wohnungMiete", "Kaltmiete im Monat", { suffix: "€", className: "sm:col-span-3" })}
                    </Grid>
                  )}

                  {schritt === "mieter" && (
                    <Grid>
                      {text("mieterVorname", "Vorname", { maxLength: 100, className: "sm:col-span-3" })}
                      {text("mieterNachname", "Nachname", { maxLength: 100, className: "sm:col-span-3" })}
                      <Field id={`${formId}-mieterEinzug`} label="Eingezogen am" error={fehler.mieterEinzug} className="sm:col-span-3">
                        {(aria) => (
                          <div onFocus={() => setAktivesFeld("mieterEinzug")}>
                            <DatePicker
                              {...aria}
                              value={felder.mieterEinzug}
                              onChange={(datum) => setFeld("mieterEinzug", datum ? format(datum, "yyyy-MM-dd") : "")}
                              placeholder="TT.MM.JJJJ"
                              toYear={heute.getFullYear() + 1}
                              showClearButton={false}
                              closeOnSelect
                              disabled={isSaving}
                              className="[&_input]:h-11 md:[&_input]:text-[15px]"
                            />
                          </div>
                        )}
                      </Field>
                      {text("mieterVorauszahlung", "Vorauszahlung im Monat", { suffix: "€", className: "sm:col-span-3" })}
                    </Grid>
                  )}

                  {schritt === "kosten" && (
                    <CostFields
                      formId={formId}
                      jahr={felder.jahr}
                      jahre={waehlbareJahre(heute)}
                      kosten={felder.kosten}
                      fehler={fehler}
                      disabled={isSaving}
                      onJahr={(jahr) => setFeld("jahr", jahr)}
                      onKosten={(kosten) => setFeld("kosten", kosten)}
                      onFocus={setAktivesFeld}
                    />
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-4 pt-10">
                  {vorheriger ? (
                    <Button type="button" variant="ghost" className="-ml-4 text-muted-foreground hover:shadow-none" disabled={isSaving} onClick={() => goTo(vorheriger)}>
                      <ArrowLeft aria-hidden="true" />
                      Zurück
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button type="submit" size="lg" disabled={isSaving} className="h-12 px-6">
                    {isSaving ? "Wird gespeichert…" : schritt === "kosten" ? "Speichern und ansehen" : "Weiter"}
                    {isSaving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                  </Button>
                </div>
              </form>
            )}
          </div>

          <div className="hidden min-h-0 justify-center overflow-y-auto border-l bg-muted p-8 lg:flex">
            <div className="my-auto flex w-full justify-center">
              <SettlementPreview
                felder={felder}
                progress={status.progress}
                aktivesFeld={aktivesFeld}
                ergebnis={abschluss?.ergebnis ?? null}
              />
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** An answer could not be saved in the background. The user can finish the current question first. */
function SaveErrorNotice({ fehler, istHier, onRetry, onGoTo }: { fehler: SaveError; istHier: boolean; onRetry: () => void; onGoTo: () => void }) {
  return (
    <div role="alert" className="mb-8 flex max-w-[580px] flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-destructive/40 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{fehler.title}</p>
        <p className="text-muted-foreground">{fehler.message}</p>
      </div>
      {fehler.art === "verbindung" ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>Erneut versuchen</Button>
      ) : (
        !istHier && <Button type="button" variant="outline" size="sm" onClick={onGoTo}>Angaben ändern</Button>
      )}
    </div>
  );
}

interface StepperProps {
  steps: QuickStartStep[];
  current: QuickStartStep | null;
  status: OnboardingStatus;
  offen: QuickStartStep[];
  fehler: QuickStartStep | undefined;
}

function Stepper({ steps, current, status, offen, fehler }: StepperProps) {
  const reached = current ? steps.indexOf(current) : steps.length;
  return (
    <ol aria-label="Fortschritt" className="flex shrink-0 gap-1">
      {QUICK_START_STEPS.filter((step) => steps.includes(step)).map((step, index) => {
        const hatFehler = step === fehler;
        // After an error the later steps wait, nothing is being saved
        const wirdGespeichert = step !== current && !fehler && offen.includes(step);
        const done = step !== current && !offen.includes(step) && !hatFehler && isStepDone(status, step);
        return (
          <li
            key={step}
            aria-current={step === current ? "step" : undefined}
            className={cn(
              "flex min-w-0 flex-1 flex-col-reverse gap-3 text-[13px] text-muted-foreground",
              step === current && "font-semibold text-foreground",
            )}
          >
            <span className={cn("h-1 rounded-full transition-colors duration-300", done || index <= reached ? "bg-primary" : "bg-muted-foreground/20")} />
            <span className={cn("flex items-center gap-1.5", step !== current && "max-sm:sr-only")}>
              {done && <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />}
              {wirdGespeichert && <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {hatFehler && <CircleAlert className="size-3.5 shrink-0 text-destructive" aria-hidden="true" />}
              <span className="truncate">{STEP_LABELS[step]}</span>
              {(done || wirdGespeichert || hatFehler) && (
                <span className="sr-only">{done ? "erledigt" : hatFehler ? "nicht gespeichert" : "wird gespeichert"}</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Result({ abschluss, name, onTour, onClose }: { abschluss: Abschluss; name: string; onTour: () => void; onClose: () => void }) {
  const { ergebnis, meldung } = abschluss;
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => buttonRef.current?.focus(), []);

  const satz = !ergebnis
    ? "Die Abrechnung ist gespeichert."
    : ergebnis.saldo > 0
      ? `${name} zahlt ${formatEuro(ergebnis.saldo)} nach.`
      : `${name} bekommt ${formatEuro(Math.abs(ergebnis.saldo))} zurück.`;
  return (
    <div className="flex max-w-[580px] animate-fade-in flex-col items-start pt-10 lg:pt-14">
      <DialogPrimitive.Title className="max-w-[14em] text-balance text-[28px] font-semibold leading-tight tracking-tight lg:text-[34px]">
        Ihre erste Abrechnung ist angelegt
      </DialogPrimitive.Title>
      <DialogPrimitive.Description className="mt-3 max-w-[34em] text-muted-foreground">
        {satz} Prüfen Sie vor dem Versenden, ob alle Kosten enthalten sind. Heizkosten, Zähler und andere Verteilerschlüssel ergänzen
        Sie unter „Betriebskosten“.
      </DialogPrimitive.Description>
      {meldung && <p className="mt-4 max-w-[34em] rounded-xl border px-4 py-3 text-sm">{meldung}</p>}
      <div className="mt-8 flex flex-wrap gap-3">
        <Button ref={buttonRef} size="lg" className="h-12 px-6" onClick={onTour}>
          Kurzen Rundgang starten
          <ArrowRight aria-hidden="true" />
        </Button>
        <Button size="lg" variant="outline" className="h-12 px-6" onClick={onClose}>
          Schließen
        </Button>
      </div>
    </div>
  );
}

interface CostFieldsProps {
  formId: string;
  jahr: string;
  jahre: string[];
  kosten: Kostenzeile[];
  fehler: Fehler;
  disabled: boolean;
  onJahr: (jahr: string) => void;
  onKosten: (kosten: Kostenzeile[]) => void;
  onFocus: (feld: string) => void;
}

function CostFields({ formId, jahr, jahre, kosten, fehler, disabled, onJahr, onKosten, onFocus }: CostFieldsProps) {
  const [neueZeile, setNeueZeile] = useState<string | null>(null);

  // A new row continues where the user would type next
  useEffect(() => {
    if (neueZeile) document.getElementById(neueZeile)?.focus();
  }, [neueZeile]);

  const add = (art: string) => {
    const id = generateId();
    onKosten([...kosten, { id, art, betrag: "" }]);
    setNeueZeile(`${formId}-${art ? "betrag" : "art"}-${id}`);
  };
  const change = (id: string, teil: Partial<Kostenzeile>) =>
    onKosten(kosten.map((zeile) => (zeile.id === id ? { ...zeile, ...teil } : zeile)));

  const offen = WEITERE_KOSTENARTEN.filter((art) => !kosten.some((zeile) => zeile.art === art));
  return (
    <div className="flex flex-col gap-3">
      <div className="mb-2 flex items-center gap-3">
        <label htmlFor={`${formId}-jahr`} className="text-sm font-medium">Abrechnungsjahr</label>
        <Select value={jahr} onValueChange={onJahr} disabled={disabled}>
          <SelectTrigger id={`${formId}-jahr`} className="w-28 tabular-nums" onFocus={() => onFocus("jahr")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {jahre.map((eintrag) => (
              <SelectItem key={eintrag} value={eintrag}>{eintrag}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {kosten.map(({ id, art, betrag }, index) => {
        const artId = `art-${id}`;
        const betragId = `betrag-${id}`;
        const meldung = fehler[artId] ?? fehler[betragId];
        const aria = (feld: string) => ({
          id: `${formId}-${feld}`,
          "aria-invalid": fehler[feld] ? true : undefined,
          "aria-describedby": fehler[feld] ? `${formId}-${id}-error` : undefined,
          onFocus: () => onFocus(feld),
          disabled,
        });
        return (
          <div key={id} role="group" aria-label={art || `Kostenart ${index + 1}`} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 sm:gap-3">
              <Input
                {...aria(artId)}
                aria-label="Kostenart"
                placeholder="Kostenart"
                maxLength={100}
                value={art}
                onChange={(event) => change(id, { art: event.target.value })}
                className="h-11 min-w-0 flex-1 md:text-[15px]"
              />
              <WithSuffix suffix="€" className="w-32 shrink-0 sm:w-36">
                <Input
                  {...aria(betragId)}
                  aria-label={`Betrag für ${art || "diese Kostenart"} in Euro`}
                  inputMode="decimal"
                  placeholder="0,00"
                  maxLength={15}
                  value={betrag}
                  onChange={(event) => change(id, { betrag: event.target.value })}
                  className="h-11 pr-10 tabular-nums md:text-[15px]"
                />
              </WithSuffix>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:shadow-none"
                aria-label={`${art || "Kostenart"} entfernen`}
                disabled={disabled}
                onClick={() => onKosten(kosten.filter((zeile) => zeile.id !== id))}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
            {meldung && <p id={`${formId}-${id}-error`} className="text-xs text-destructive">{meldung}</p>}
          </div>
        );
      })}

      <div className="mt-3 flex flex-wrap gap-2">
        {[...offen, "Eigene Kostenart"].map((art) => (
          <Button
            key={art}
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 font-normal"
            disabled={disabled}
            onClick={() => add(art === "Eigene Kostenart" ? "" : art)}
          >
            <Plus aria-hidden="true" />
            {art}
          </Button>
        ))}
      </div>
    </div>
  );
}

const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-5 sm:grid-cols-6">{children}</div>;

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}

function Field({ id, label, error, hint, className, children }: FieldProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined })}
      {error && <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>}
      {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  );
}

function WithSuffix({ suffix, className, children }: { suffix?: string; className?: string; children: ReactNode }) {
  if (!suffix) return children;
  return (
    <div className={cn("relative", className)}>
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground">
        {suffix}
      </span>
    </div>
  );
}
