"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useModalStore } from "@/hooks/use-modal-store";
import type { HausDetail, HausDetailWohnung } from "@/lib/server/haus-detail";

export type HausDetailAktionenDaten = Pick<HausDetail, "haus" | "haeuserAuswahl" | "wohnungsLimit" | "rechte">;

/** Pfad der Haus-Übersicht und einer Wohnung im Haus. */
export const hausPfad = (hausId: string) => `/haeuser/${hausId}`;
export const wohnungPfad = (hausId: string, wohnungId: string) => `/haeuser/${hausId}/wohnungen/${wohnungId}`;

/** Wohnung aus dem Pfad /haeuser/[id]/wohnungen/[wohnungId]; auf der Hausseite null. */
export function wohnungAusPfad(pathname: string | null): string | null {
  const teile = (pathname ?? "").split("/");
  return teile[3] === "wohnungen" ? (teile[4] ?? null) : null;
}

/**
 * Bearbeiten-Funktionen der Haus-Detailansicht (Rail, Übersicht, Wohnungsansicht): öffnen die bestehenden Modals und
 * laden danach die Serverdaten neu. Wird das gerade offene Haus oder die offene Wohnung gelöscht, geht es eine Ebene
 * zurück, statt auf einer leeren Seite zu bleiben.
 */
export function useHausDetailAktionen({ haus, haeuserAuswahl, wohnungsLimit, rechte }: HausDetailAktionenDaten) {
  const router = useRouter();
  const pathname = usePathname();
  const openHouseModal = useModalStore((s) => s.openHouseModal);
  const openWohnungModal = useModalStore((s) => s.openWohnungModal);
  const openZaehlerModal = useModalStore((s) => s.openZaehlerModal);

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

  return { hausBearbeiten, wohnungHinzufuegen, wohnungBearbeiten, zaehlerVerwalten };
}
