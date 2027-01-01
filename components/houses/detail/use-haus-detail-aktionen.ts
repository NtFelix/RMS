"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useModalStore } from "@/hooks/use-modal-store";
import type { HausDetail, HausDetailWohnung } from "@/lib/server/haus-detail";
import { hausPfad, wohnungPfad } from "./pfade";

export type HausDetailAktionenDaten = Pick<HausDetail, "haus" | "wohnungen" | "haeuserAuswahl" | "wohnungsLimit" | "rechte">;

/**
 * Bearbeiten-Funktionen der Haus-Detailansicht (Rail, Übersicht, Wohnungsansicht): öffnen die bestehenden Modals und
 * laden danach die Serverdaten neu. Wird das gerade offene Haus oder die offene Wohnung gelöscht, geht es eine Ebene
 * zurück, statt auf einer leeren Seite zu bleiben.
 */
export function useHausDetailAktionen({ haus, wohnungen, haeuserAuswahl, wohnungsLimit, rechte }: HausDetailAktionenDaten) {
  const router = useRouter();
  const pathname = usePathname();
  const openHouseModal = useModalStore((s) => s.openHouseModal);
  const openWohnungModal = useModalStore((s) => s.openWohnungModal);
  const openZaehlerModal = useModalStore((s) => s.openZaehlerModal);
  const openTenantModal = useModalStore((s) => s.openTenantModal);

  const hausBearbeiten = useCallback(() => {
    openHouseModal(
      haus,
      (ergebnis?: { deleted?: boolean }) => {
        if (ergebnis?.deleted) {
          router.push("/haeuser");
          return;
        }
        router.refresh();
      },
      rechte.hausLoeschen,
    );
  }, [openHouseModal, haus, rechte.hausLoeschen, router]);

  const nachWohnungsAenderung = useCallback(
    (ergebnis?: { deleted?: boolean; id?: string }) => {
      if (ergebnis?.deleted && ergebnis.id && pathname === wohnungPfad(haus.id, ergebnis.id)) {
        router.push(hausPfad(haus.id));
        return;
      }
      router.refresh();
    },
    [router, pathname, haus.id],
  );

  const wohnungHinzufuegen = useCallback(() => {
    // Ohne id legt das Modal eine neue Wohnung an; das Haus ist schon gewählt
    openWohnungModal(
      { haus_id: haus.id },
      haeuserAuswahl,
      nachWohnungsAenderung,
      wohnungsLimit.anzahl,
      wohnungsLimit.limit,
      wohnungsLimit.berechtigt,
    );
  }, [openWohnungModal, haus.id, haeuserAuswahl, nachWohnungsAenderung, wohnungsLimit]);

  const wohnungBearbeiten = useCallback(
    (wohnung: HausDetailWohnung) => {
      openWohnungModal(
        { ...wohnung, Haeuser: { name: haus.name } },
        haeuserAuswahl,
        nachWohnungsAenderung,
        wohnungsLimit.anzahl,
        wohnungsLimit.limit,
        wohnungsLimit.berechtigt,
      );
    },
    [openWohnungModal, haus.name, haeuserAuswahl, nachWohnungsAenderung, wohnungsLimit],
  );

  const zaehlerVerwalten = useCallback(
    (wohnung: Pick<HausDetailWohnung, "id" | "name">) => openZaehlerModal(wohnung.id, wohnung.name),
    [openZaehlerModal],
  );

  // Ohne id legt das Modal an; es lädt die Seite nach dem Speichern selbst neu
  const mieterHinzufuegen = useCallback(
    (wohnung: Pick<HausDetailWohnung, "id">) => openTenantModal({ status: "mieter", wohnung_id: wohnung.id }, wohnungen),
    [openTenantModal, wohnungen],
  );

  return { hausBearbeiten, wohnungHinzufuegen, wohnungBearbeiten, zaehlerVerwalten, mieterHinzufuegen };
}
