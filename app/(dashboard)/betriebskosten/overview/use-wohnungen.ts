"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import type { WohnungSimple } from "./types";

/** Lädt alle Wohnungen (Haus und Fläche) für die Kostenaufteilung nach Häusern */
export function useWohnungen(): WohnungSimple[] {
  const [wohnungen, setWohnungen] = useState<WohnungSimple[]>([]);

  useEffect(() => {
    const fetchAllWohnungen = async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("Wohnungen")
        .select("id, haus_id, groesse");
      if (!error && data) {
        setWohnungen(data as WohnungSimple[]);
      }
    };
    fetchAllWohnungen();
  }, []);

  return wohnungen;
}
