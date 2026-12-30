"use client";

import { useEffect, useState } from "react";
import { ConfirmationAlertDialog } from "@/components/ui/confirmation-alert-dialog";
import { KONTO_LOESCHFRIST_TAGE } from "@/lib/constants";
import { createClient } from "@/utils/supabase/client";

/** Je Organisation die Mitglieds-ID des Nachfolgers oder "loeschen" (siehe `kontoloeschung_vormerken` in mietevo-db). */
export type LoeschEntscheidungen = Record<string, string>;

const MITLOESCHEN = "loeschen";

interface Option {
  organisation_id: string;
  organisation_name: string;
  mitglied_id: string;
  name: string | null;
  email: string;
}

/** Erster Schritt der Kontolöschung: Der Inhaber entscheidet über jede Organisation, in der noch jemand arbeitet. */
export function KontoLoeschenDialog({ isOpen, onOpenChange, onConfirm, isDeleting }: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (entscheidungen: LoeschEntscheidungen) => void;
  isDeleting: boolean;
}) {
  // null = noch nicht geladen; ohne die Liste lässt sich nichts bestätigen
  const [optionen, setOptionen] = useState<Option[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [entscheidungen, setEntscheidungen] = useState<LoeschEntscheidungen>({});

  useEffect(() => {
    if (!isOpen) return;
    let aktuell = true;
    const laden = async () => {
      setOptionen(null);
      setFehler(false);
      setEntscheidungen({});
      const { data, error } = await createClient().rpc("kontoloeschung_optionen");
      if (!aktuell) return;
      if (error) {
        console.error("Failed to load account deletion options:", error);
        setFehler(true);
      } else {
        setOptionen(data ?? []);
      }
    };
    laden();
    return () => {
      aktuell = false;
    };
  }, [isOpen]);

  const organisationen = [...new Map((optionen ?? []).map((o) => [o.organisation_id, o.organisation_name]))];
  const vollstaendig = optionen !== null && organisationen.every(([id]) => entscheidungen[id]);

  return (
    <ConfirmationAlertDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Konto wirklich löschen?"
      description={`Ihr Zugang wird sofort gesperrt und Ihr Abo beendet. Nach ${KONTO_LOESCHFRIST_TAGE} Tagen werden Ihr Konto und Ihre Daten endgültig gelöscht. Bis dahin können Sie sich anmelden und die Löschung zurücknehmen. Zur Bestätigung erhalten Sie einen Code per E-Mail.`}
      onConfirm={() => onConfirm(entscheidungen)}
      isDeleting={isDeleting}
      confirmDisabled={!vollstaendig}
      confirmButtonText="Löschen einleiten"
      cancelButtonText="Abbrechen"
      confirmButtonVariant="destructive"
    >
      {fehler && (
        <p role="alert" className="text-sm text-destructive">
          Ihre Organisationen konnten nicht geladen werden. Bitte schließen Sie den Dialog und versuchen Sie es noch einmal.
        </p>
      )}
      {organisationen.length > 0 && (
        <div className="max-h-[40dvh] space-y-4 overflow-y-auto">
          {organisationen.map(([id, name]) => (
            <fieldset key={id} className="space-y-2 text-sm">
              <legend className="font-medium">Was soll mit „{name}“ geschehen?</legend>
              {[
                ...(optionen ?? [])
                  .filter((o) => o.organisation_id === id)
                  .map((o) => ({ wert: o.mitglied_id, text: `Übertragen an ${o.name ? `${o.name} (${o.email})` : o.email}` })),
                { wert: MITLOESCHEN, text: "Organisation mit allen Daten löschen" },
              ].map(({ wert, text }) => (
                <label key={wert} className="flex cursor-pointer items-start gap-2 [overflow-wrap:anywhere]">
                  <input
                    type="radio"
                    name={`entscheidung-${id}`}
                    className="mt-1 shrink-0 accent-primary"
                    checked={entscheidungen[id] === wert}
                    onChange={() => setEntscheidungen((alt) => ({ ...alt, [id]: wert }))}
                  />
                  {text}
                </label>
              ))}
              <p className="text-muted-foreground">
                {!entscheidungen[id] && "Dort arbeiten noch andere Mitglieder. Ohne Ihre Wahl wird nichts gelöscht."}
                {entscheidungen[id] === MITLOESCHEN && "Alle Mitglieder verlieren sofort den Zugriff."}
                {entscheidungen[id] && entscheidungen[id] !== MITLOESCHEN &&
                  "Die Übertragung gilt sofort. Sie bleibt bestehen, auch wenn Sie die Löschung zurücknehmen."}
              </p>
            </fieldset>
          ))}
        </div>
      )}
    </ConfirmationAlertDialog>
  );
}
