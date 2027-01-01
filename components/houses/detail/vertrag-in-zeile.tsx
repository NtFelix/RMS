"use client";

import { use, useState } from "react";
import { darfVertragAnlegen, type VertragsStaende } from "@/lib/mietvertrag";
import type { HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { datum } from "./format";
import { NeuerMietvertragDialog } from "./mietvertrag-dialoge";
import { VertragsStandPille } from "./vertrags-stand";

const PILLE_CLASS = "rounded-full bg-surface-outer px-2.5 py-1 text-xs font-medium whitespace-nowrap text-muted-foreground";

/** Vertragsstand einer vermieteten Wohnung in der Liste; fehlt der Vertrag, legt ein Klick ihn an. */
export function VertragInZeile({
  hausId,
  wohnung,
  rechte,
  vertraege,
}: {
  hausId: string;
  wohnung: HausDetailWohnung;
  rechte: HausDetailRechte;
  vertraege: Promise<VertragsStaende | null>;
}) {
  const staende = use(vertraege);
  const [dialog, setDialog] = useState(false);
  if (!staende || wohnung.aktuelleMieter.length === 0) return null;

  const ids = [...new Set(wohnung.aktuelleMieter.map((m) => m.mietverhaeltnisId))];
  const bekannte = ids.flatMap((id) => (id && staende[id] ? [staende[id]] : []));
  const ohne = wohnung.aktuelleMieter.filter((m) => !m.mietverhaeltnisId);
  const [erster] = bekannte;

  return (
    <>
      {bekannte.length === 1 &&
        (erster.stand.art === "laeuft" ? (
          <span className="px-1 text-sm tabular-nums text-muted-foreground">unbefristet seit {datum(erster.beginn)}</span>
        ) : (
          <VertragsStandPille stand={erster.stand} className={erster.stand.art === "endet" ? undefined : "bg-surface-outer"} />
        ))}
      {bekannte.length > 1 && <span className={PILLE_CLASS}>{bekannte.length} Verträge</span>}
      {ohne.length > 0 &&
        (darfVertragAnlegen(rechte) ? (
          <button
            type="button"
            onClick={() => setDialog(true)}
            // Über dem Link, der die ganze Zeile abdeckt
            className="relative z-10 min-h-8 cursor-pointer rounded-full border border-dashed border-muted-foreground/40 px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:border-primary/60 hover:bg-surface-outer hover:text-foreground max-md:min-h-10"
          >
            Mietvertrag anlegen
            <span className="sr-only"> für {wohnung.name}</span>
          </button>
        ) : (
          bekannte.length === 0 && <span className={PILLE_CLASS}>kein Vertrag erfasst</span>
        ))}
      {dialog && <NeuerMietvertragDialog hausId={hausId} wohnung={wohnung} mieter={ohne} onClose={() => setDialog(false)} />}
    </>
  );
}
