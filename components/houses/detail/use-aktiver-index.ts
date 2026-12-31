"use client";

import { useState } from "react";

/** Merkt sich den Datenpunkt (Monat, Jahr) unter dem Zeiger; ohne Zeiger (null) zeigt die Karte ihre Gesamtsicht. */
export function useAktiverIndex() {
  const [aktiv, setAktiv] = useState<number | null>(null);
  return {
    aktiv,
    handlers: {
      onMouseMove: (state: { activeIndex?: number | string | null }) => {
        const index = Number(state.activeIndex);
        setAktiv(Number.isInteger(index) && index >= 0 ? index : null);
      },
      onMouseLeave: () => setAktiv(null),
    },
  };
}

export type ZeigerHandler = ReturnType<typeof useAktiverIndex>["handlers"];
