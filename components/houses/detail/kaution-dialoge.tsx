"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getKautionDetailsAction, type KautionActionError } from "@/app/kautionen-actions";
import { KautionAnlegenForm } from "@/components/kaution/kaution-anlegen-form";
import { KautionBuchungForm, type KautionBuchungVorgabe } from "@/components/kaution/kaution-buchung-form";
import { KautionFruehereListe } from "@/components/kaution/kaution-fruehere-liste";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useModalStore } from "@/hooks/use-modal-store";
import { toast } from "@/hooks/use-toast";
import { KAUTION_FEHLER_FALLBACK_MESSAGE, KAUTION_FEHLER_TITEL, getKautionFehlerVerhalten } from "@/lib/kautionen-errors";
import type { KautionBewegungsArt, KautionListenEintrag, KautionRechte, KautionVorschlag } from "@/types/Kaution";

/**
 * Fehler der Kautions-Aktionen: `false` heißt, das Formular zeigt die Meldung selbst. Sonst Hinweis und, wenn sich Daten
 * oder Rechte geändert haben, neu laden; ohne Zugriff schließt der Dialog.
 */
export function useKautionFehler(onSchliessen: () => void) {
  const router = useRouter();
  return useCallback(
    (fehler: KautionActionError): boolean => {
      const verhalten = getKautionFehlerVerhalten(fehler.code);
      if (verhalten === "formular" || verhalten === "wiederholen") return false;
      toast({ title: KAUTION_FEHLER_TITEL[verhalten], description: fehler.message, variant: "destructive" });
      if (verhalten === "anmelden") router.push("/auth/login");
      else if (verhalten !== "toast") router.refresh();
      if (verhalten === "dialog_schliessen") onSchliessen();
      return true;
    },
    [router, onSchliessen],
  );
}

/** Rahmen für ein Kautions-Formular: die Überschrift steht im Formular, mit Eingaben fragt das Schließen nach. */
export function KautionFormDialog({
  titel,
  beschreibung,
  onClose,
  children,
}: {
  titel: string;
  beschreibung?: string;
  onClose: () => void;
  /** `verlassen` fragt bei Eingaben nach, `meldeEingaben` bekommt das Formular als onDirtyChange. */
  children: (werkzeug: { verlassen: () => void; meldeEingaben: (ungespeichert: boolean) => void }) => React.ReactNode;
}) {
  const [ungespeichert, setUngespeichert] = useState(false);
  const verlassen = () => {
    const { isConfirmationModalOpen, openConfirmationModal, closeConfirmationModal } = useModalStore.getState();
    // Der Wechsel in die Rückfrage zählt für den Dialog als Klick daneben
    if (isConfirmationModalOpen) return;
    if (!ungespeichert) return onClose();
    openConfirmationModal({
      title: "Ungespeicherte Änderungen verwerfen?",
      description: "Ihre Eingaben gehen verloren.",
      confirmText: "Verwerfen",
      cancelText: "Abbrechen",
      onConfirm: () => {
        closeConfirmationModal();
        onClose();
      },
      onCancel: closeConfirmationModal,
    });
  };

  return (
    <Dialog open onOpenChange={(offen) => !offen && verlassen()}>
      <DialogContent size="lg" isDirty={ungespeichert} onAttemptClose={verlassen}>
        <DialogHeader className="pr-8">
          <DialogTitle className={beschreibung ? "text-sm font-medium text-muted-foreground" : "sr-only"}>{beschreibung ?? titel}</DialogTitle>
          <DialogDescription className="sr-only">{titel}</DialogDescription>
        </DialogHeader>
        {children({ verlassen, meldeEingaben: setUngespeichert })}
      </DialogContent>
    </Dialog>
  );
}

/** Eine Buchung auf dem Kautionskonto: Einzahlung, Zinsgutschrift, Auszahlung oder Abzug. */
export function KautionBuchungDialog({
  kaution,
  art,
  vorgabe = null,
  onClose,
  onGebucht,
}: {
  kaution: { kautionId: string; mieterId: string; mieterName: string; kontostand: number };
  art: KautionBewegungsArt;
  vorgabe?: KautionBuchungVorgabe | null;
  onClose: () => void;
  onGebucht: () => void;
}) {
  const onFehler = useKautionFehler(onClose);
  return (
    <KautionFormDialog titel="Buchung erfassen" beschreibung={`Kaution von ${kaution.mieterName}`} onClose={onClose}>
      {({ verlassen, meldeEingaben }) => (
        <KautionBuchungForm
          art={art}
          tenantId={kaution.mieterId}
          kautionId={kaution.kautionId}
          kontostand={kaution.kontostand}
          darfBuchen
          vorgabe={vorgabe}
          onGebucht={onGebucht}
          onFehler={onFehler}
          onAbbrechen={verlassen}
          onDirtyChange={meldeEingaben}
          eingebettet
        />
      )}
    </KautionFormDialog>
  );
}

type AnlegenDaten = { rechte: KautionRechte; vorschlag: KautionVorschlag | null; fruehere: KautionListenEintrag[]; vorhanden: boolean };

/** Legt die Kaution eines Mieters an; nach einem Umzug lässt sich stattdessen die frühere übernehmen. */
export function KautionAnlegenDialog({ mieter, onClose }: { mieter: { id: string; name: string }; onClose: () => void }) {
  const router = useRouter();
  const [daten, setDaten] = useState<AnlegenDaten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const onFehler = useKautionFehler(onClose);

  useEffect(() => {
    let abgebrochen = false;
    getKautionDetailsAction(mieter.id)
      .then((ergebnis) => {
        if (abgebrochen) return;
        if (!ergebnis.success || !ergebnis.data) setFehler(ergebnis.error?.message ?? KAUTION_FEHLER_FALLBACK_MESSAGE);
        else {
          const { details, rechte, vorschlag, fruehere } = ergebnis.data;
          setDaten({ rechte, vorschlag, fruehere, vorhanden: details !== null });
        }
      })
      .catch(() => {
        if (!abgebrochen) setFehler(KAUTION_FEHLER_FALLBACK_MESSAGE);
      });
    return () => {
      abgebrochen = true;
    };
  }, [mieter.id]);

  const fertig = () => {
    onClose();
    router.refresh();
  };

  return (
    <KautionFormDialog titel="Kaution anlegen" beschreibung={mieter.name} onClose={onClose}>
      {({ verlassen, meldeEingaben }) =>
        fehler || daten?.vorhanden ? (
          <p role="alert" className="text-sm text-muted-foreground">
            {fehler ?? "Für diesen Mieter ist inzwischen eine Kaution angelegt. Bitte laden Sie die Seite neu."}
          </p>
        ) : daten ? (
          <div className="flex flex-col gap-6">
            <KautionFruehereListe tenantId={mieter.id} eintraege={daten.fruehere} onUebernommen={fertig} onFehler={onFehler} disabled={!daten.rechte.bearbeiten} />
            <KautionAnlegenForm
              tenantId={mieter.id}
              vorschlag={daten.vorschlag}
              darfErstellen={daten.rechte.erstellen}
              onErstellt={fertig}
              onFehler={onFehler}
              onAbbrechen={verlassen}
              onDirtyChange={meldeEingaben}
            />
          </div>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Wird geladen …
          </p>
        )
      }
    </KautionFormDialog>
  );
}
