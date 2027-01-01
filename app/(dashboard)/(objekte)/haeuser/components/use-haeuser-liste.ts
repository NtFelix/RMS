"use client";

import { useCallback, useMemo } from "react";
import { filterHaeuser } from "@/components/houses/filter-haeuser";
import { useHaeuserSuche, useHausVorschau } from "@/components/objekte/objekte-rahmen";
import type { House } from "@/components/tables/house-table";
import { useModalStore } from "@/hooks/use-modal-store";
import { formatPlzOrt } from "@/lib/address";
import type { HaeuserRechte } from "@/lib/server/haeuser-liste";
import { useFilterCounts } from "./use-filter-counts";

const anschriftVon = (h: House) => [h.strasse, formatPlzOrt(h.plz, h.ort)].filter(Boolean).join(", ");

/** Was Karte und Tabelle der Häuser gemeinsam haben: Suche, Filter, Anlegen, Bearbeiten und die Daten für Übergänge. */
export function useHaeuserListe(haeuser: House[], { canCreate, canDelete }: Pick<HaeuserRechte, "canCreate" | "canDelete">, nachAenderung: () => void) {
  const [suche, setSuche] = useHaeuserSuche();
  const { filter, searchQuery, cityFilter } = suche;
  const openHouseModal = useModalStore((s) => s.openHouseModal);
  const filterCounts = useFilterCounts(haeuser);

  const setFilter = useCallback((neu: string) => setSuche((bisher) => ({ ...bisher, filter: neu })), [setSuche]);

  const anlegen = useCallback(() => {
    try {
      openHouseModal(undefined, nachAenderung);
    } catch (error) {
      console.error("Error opening house modal:", error);
    }
  }, [openHouseModal, nachAenderung]);

  const bearbeiten = useCallback(
    (house: House) => {
      try {
        openHouseModal(house, nachAenderung, canDelete);
      } catch (error) {
        console.error("Error opening house modal:", error);
      }
    },
    [openHouseModal, nachAenderung, canDelete],
  );

  // Für den Übergang ins Haus: das Gebäude steht dort schon, bevor die Daten des Hauses da sind
  const vorschau = useMemo(
    () => haeuser.map((h) => ({ id: h.id, name: h.name, anschrift: anschriftVon(h), belegung: h.belegung ?? [] })),
    [haeuser],
  );
  const portfolio = useMemo(
    () =>
      filterHaeuser(haeuser, { filter, cityFilter, searchQuery }).map((h) => ({
        id: h.id,
        name: h.name,
        ort: h.ort,
        belegung: h.belegung ?? [],
        anschrift: anschriftVon(h),
        flaeche: Number(h.size) || 0,
        mieten: h.mieten,
      })),
    [haeuser, filter, cityFilter, searchQuery],
  );
  useHausVorschau(vorschau, portfolio);

  return {
    portfolio,
    bearbeiten,
    /** Für useObjekteSteuerung: Filter in der Rail */
    steuerung: { filter, setFilter, filterCounts: { ...filterCounts } },
    /** Props der HaeuserWerkzeuge in der Top-Bar */
    werkzeuge: {
      enrichedHaeuser: haeuser,
      searchQuery,
      onSearchChange: (neu: string) => setSuche((bisher) => ({ ...bisher, searchQuery: neu })),
      filter,
      onFilterChange: setFilter,
      filterCounts,
      cityFilter,
      onCityFilterChange: (neu: string[]) => setSuche((bisher) => ({ ...bisher, cityFilter: neu })),
      onAdd: anlegen,
      canCreate,
    },
  };
}
