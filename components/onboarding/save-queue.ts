import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import type { Felder } from "@/lib/onboarding/felder";
import { QUICK_START_STEPS, STEP_LABELS, isStepDone, type OnboardingStatus, type QuickStartStep } from "@/lib/onboarding/progress";
import { saveStep, type SaveResult } from "./save-step";

export interface SaveError {
  schritt: QuickStartStep;
  /** `abgelehnt`: the server refused the inputs, only changing them helps. `verbindung`: trying again can help. */
  art: "abgelehnt" | "verbindung";
  title: string;
  message: string;
}

export interface SaveQueueState {
  /** Steps that are answered, but not stored and loaded yet. */
  offen: QuickStartStep[];
  fehler: SaveError | null;
}

interface Auftrag {
  felder: Felder;
  /** Set once the server has stored it; done when the new state is loaded as well. */
  gespeichert?: SaveResult;
  /** The connection broke while creating it: the record may exist all the same. */
  unsicher?: boolean;
}

interface Callbacks {
  onChange: (state: SaveQueueState) => void;
  /** The step is stored and the loaded state contains it. */
  onSaved: (schritt: QuickStartStep, felder: Felder, result: SaveResult) => void;
}

const position = (schritt: QuickStartStep) => QUICK_START_STEPS.indexOf(schritt);

/**
 * Saves the answers of the quick start in the background, one after the other in the order of the steps: the apartment
 * needs the id of the house, the tenant that of the apartment. An error stops the queue; what comes after it waits.
 */
export function createSaveQueue({ onChange, onSaved }: Callbacks) {
  const auftraege = new Map<QuickStartStep, Auftrag>();
  let fehler: SaveError | null = null;
  let lauf: Promise<SaveError | null> | null = null;
  /** Something was stored (or may have been) since the last load: without its id it would be created twice. */
  let mussLaden = false;
  let abrechnungUnsicher = false;

  const melden = () => onChange({ offen: QUICK_START_STEPS.filter((schritt) => auftraege.has(schritt)), fehler });
  const load = () => useOnboardingStore.getState().load({ always: true });

  const verbindungsfehler = (schritt: QuickStartStep): SaveError => ({
    schritt,
    art: "verbindung",
    title: `${STEP_LABELS[schritt]}: noch nicht gespeichert`,
    message: "Bitte prüfen Sie Ihre Internetverbindung.",
  });

  /** Removes what the loaded state contains. An answer given again in the meantime is another entry and stays. */
  const abhaken = (status: OnboardingStatus) => {
    mussLaden = false;
    for (const [schritt, auftrag] of [...auftraege]) {
      const istDa = auftrag.gespeichert ?? (auftrag.unsicher && isStepDone(status, schritt) ? {} : null);
      if (istDa) {
        auftraege.delete(schritt);
        if (schritt === "kosten") abrechnungUnsicher = false;
        onSaved(schritt, auftrag.felder, istDa);
      }
      auftrag.unsicher = false;
    }
    melden();
  };

  const abarbeiten = async (): Promise<SaveError | null> => {
    let { status } = useOnboardingStore.getState();
    for (;;) {
      const schritt = QUICK_START_STEPS.find((entry) => auftraege.has(entry));
      const auftrag = schritt && auftraege.get(schritt);
      if (!schritt || !auftrag || !status) return null;

      if (mussLaden) {
        const neu = await load();
        if (!neu) return verbindungsfehler(schritt);
        status = neu;
        abhaken(neu);
        continue;
      }

      const warFertig = isStepDone(status, schritt);
      try {
        const result = await saveStep(schritt, auftrag.felder, status);
        if (result.error) {
          return { schritt, art: "abgelehnt", title: `${STEP_LABELS[schritt]}: nicht gespeichert`, message: result.error };
        }
        auftrag.gespeichert = result;
        mussLaden = true;
      } catch (error) {
        console.error("Quick start: saving failed", error);
        auftrag.unsicher = !warFertig;
        mussLaden = true;
        const neu = await load();
        if (neu) {
          status = neu;
          abhaken(neu);
        }
        if (auftraege.get(schritt) === auftrag) return verbindungsfehler(schritt);
      }
    }
  };

  const starten = () => {
    lauf ??= abarbeiten().then((ergebnis) => {
      lauf = null;
      fehler = ergebnis;
      // The settlement is only created while the user waits for its result, never later in the background
      if (ergebnis) {
        abrechnungUnsicher = auftraege.get("kosten")?.unsicher ?? abrechnungUnsicher;
        auftraege.delete("kosten");
      }
      melden();
      return ergebnis;
    });
    return lauf;
  };

  return {
    add(schritt: QuickStartStep, felder: Felder) {
      auftraege.set(schritt, { felder, unsicher: schritt === "kosten" && abrechnungUnsicher });
      // Later steps depend on the refused one: they wait until it is answered again
      const mussWarten = fehler?.art === "abgelehnt" && position(schritt) > position(fehler.schritt);
      if (!mussWarten) {
        fehler = null;
        void starten();
      }
      melden();
    },
    retry() {
      fehler = null;
      void starten();
      melden();
    },
    /** Waits until everything is stored; resolves with the error that stopped it. */
    drained: (): Promise<SaveError | null> => lauf ?? Promise.resolve(fehler),
  };
}

export type SaveQueue = ReturnType<typeof createSaveQueue>;
