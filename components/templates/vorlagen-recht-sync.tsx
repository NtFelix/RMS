"use client";

import { useEffect } from "react";
import { KEINE_VORLAGEN_RECHTE, useModalStore } from "@/hooks/use-modal-store";
import type { VorlagenRechte } from "@/types/template";

/**
 * Hält die Rechte im Modul `vorlagen` im Modal-Store aktuell: Das Vorlagen-Fenster und seine Menüpunkte sind global
 * gemountet und haben keinen Prop-Pfad von der Seite. Bei Nutzerwechsel oder Abmeldung fallen sie auf "keine" zurück
 * (gleiches Muster wie KautionenRechtSync). Nur UX, Server und Datenbank prüfen erneut.
 */
export function VorlagenRechtSync({ rechte, userId }: { rechte: VorlagenRechte; userId: string | null }) {
  const { ansehen, erstellen, bearbeiten, loeschen } = rechte;
  useEffect(() => {
    void userId;
    useModalStore.getState().setVorlagenRechte({ ansehen, erstellen, bearbeiten, loeschen });
    return () => {
      useModalStore.getState().setVorlagenRechte(KEINE_VORLAGEN_RECHTE);
    };
  }, [ansehen, erstellen, bearbeiten, loeschen, userId]);

  return null;
}
