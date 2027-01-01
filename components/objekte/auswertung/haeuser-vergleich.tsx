"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AuswertungHaus } from "@/lib/objekte-auswertung";
import { Block, KACHEL_CLASS, Leer } from "./block";
import { BALKEN_FLAECHE, LEERSTAND_TEXT, euro, proQm, qm } from "./format";

type Spalte = "name" | "belegung" | "soll" | "leerstand" | "proQm" | "flaeche";

/** Wo der Platz fehlt, fallen erst Fläche und Miete pro m² weg, dann der Balken (die Zahl steht dann unter dem Namen). */
const AB_MITTEL = "hidden @2xl:table-cell";
const AB_BREIT = "hidden @3xl:table-cell";

const SPALTEN: { id: Spalte; label: string; className?: string }[] = [
  { id: "name", label: "Haus" },
  { id: "belegung", label: "Belegung", className: AB_MITTEL },
  { id: "soll", label: "Soll-Miete", className: "text-right" },
  { id: "leerstand", label: "Leerstand", className: "text-right pr-2 @3xl:pr-0" },
  { id: "proQm", label: "pro m²", className: cn("text-right", AB_BREIT) },
  { id: "flaeche", label: "Fläche", className: cn("text-right pr-2", AB_BREIT) },
];

/** Abstand der letzten sichtbaren Spalte zum Rand: Leerstand, solange Fläche und Miete pro m² fehlen, sonst Fläche. */
const RAND_LEERSTAND = "pl-2 pr-4 @2xl:pl-3 @2xl:pr-5 @3xl:pr-3";
const RAND_FLAECHE = "pl-3 pr-5";

const ZUERST = 10;

const wertVon = (h: AuswertungHaus, spalte: Exclude<Spalte, "name">) =>
  spalte === "belegung" ? (h.wohnungen > 0 ? h.belegt / h.wohnungen : null) : h[spalte];

function sortiere(haeuser: AuswertungHaus[], spalte: Spalte, absteigend: boolean) {
  const richtung = absteigend ? -1 : 1;
  return haeuser.toSorted((a, b) => {
    // "Ohne Haus" ist kein Haus und bleibt am Ende, ebenso Häuser ohne Wert in der Spalte
    if ((a.id === null) !== (b.id === null)) return a.id === null ? 1 : -1;
    const nachName = a.name.localeCompare(b.name, "de-DE", { numeric: true });
    if (spalte === "name") return nachName * richtung;
    const wa = wertVon(a, spalte);
    const wb = wertVon(b, spalte);
    if (wa === null || wb === null) return wa === wb ? nachName : wa === null ? 1 : -1;
    return (wa - wb) * richtung || nachName;
  });
}

function Leerstand({ wert }: { wert: number }) {
  return wert > 0 ? <span className={cn("font-semibold", LEERSTAND_TEXT)}>{euro(wert)}</span> : <span className="text-muted-foreground">–</span>;
}

function Einheiten({ haus }: { haus: AuswertungHaus }) {
  return haus.einheiten.map((w) => (
    <tr key={w.id} className="bg-muted/40 text-[13px]">
      <td />
      <td className="max-w-0 py-1.5 pr-3">
        {haus.id ? (
          <Link href={`/haeuser/${haus.id}/wohnungen/${w.id}`} className="block wrap-break-word hyphens-auto hover:underline @2xl:truncate">{w.name}</Link>
        ) : (
          <span className="block wrap-break-word hyphens-auto @2xl:truncate">{w.name}</span>
        )}
        <span className={cn("text-xs @2xl:hidden", w.belegt ? "text-muted-foreground" : LEERSTAND_TEXT)}>{w.belegt ? "vermietet" : "frei"}</span>
      </td>
      <td className={cn("px-3", AB_MITTEL, w.belegt ? "text-muted-foreground" : LEERSTAND_TEXT)}>{w.belegt ? "vermietet" : "frei"}</td>
      <td className="px-2 text-right @2xl:px-3">{euro(w.miete)}</td>
      <td className={cn("text-right", RAND_LEERSTAND, LEERSTAND_TEXT)}>{w.belegt ? "" : euro(w.miete)}</td>
      <td className={cn("px-3 text-right", AB_BREIT)}>{proQm(w.groesse > 0 ? w.miete / w.groesse : null)}</td>
      <td className={cn("text-right text-muted-foreground", RAND_FLAECHE, AB_BREIT)}>{qm(w.groesse)}</td>
    </tr>
  ));
}

/** Alle Häuser mit ihren Zahlen, sortierbar; ein Haus klappt zu seinen Wohnungen auf. */
export function HaeuserVergleich({ haeuser }: { haeuser: AuswertungHaus[] }) {
  const [sortierung, setSortierung] = useState<{ spalte: Spalte; absteigend: boolean }>({ spalte: "leerstand", absteigend: true });
  const [offen, setOffen] = useState<ReadonlySet<string>>(new Set());
  const [alle, setAlle] = useState(false);

  if (haeuser.length === 0) {
    return <Block titel="Häuser im Vergleich"><div className={cn(KACHEL_CLASS, "flex")}><Leer>Noch keine Häuser angelegt.</Leer></div></Block>;
  }

  const sortiert = sortiere(haeuser, sortierung.spalte, sortierung.absteigend);
  const gezeigt = alle ? sortiert : sortiert.slice(0, ZUERST);
  // Ohne Leserecht für Wohnungen gibt es nichts aufzuklappen, dann entfällt die Spalte mit den Pfeilen
  const mitPfeil = haeuser.some((h) => h.einheiten.length > 0);
  const klappe = (schluessel: string) =>
    setOffen((bisher) => {
      const neu = new Set(bisher);
      if (!neu.delete(schluessel)) neu.add(schluessel);
      return neu;
    });

  return (
    <Block titel="Häuser im Vergleich">
      <div className={cn(KACHEL_CLASS, "@container overflow-hidden")}>
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-border-subtle text-xs text-muted-foreground">
              {mitPfeil && <th className="w-11 min-w-11"><span className="sr-only">Wohnungen anzeigen</span></th>}
              {SPALTEN.map(({ id, label, className }) => {
                const aktiv = sortierung.spalte === id;
                const Pfeil = sortierung.absteigend ? ArrowDown : ArrowUp;
                return (
                  <th
                    key={id}
                    scope="col"
                    aria-sort={aktiv ? (sortierung.absteigend ? "descending" : "ascending") : undefined}
                    className={cn("font-normal", id === "name" ? cn("w-full text-left @2xl:w-[32%]", !mitPfeil && "pl-3") : "text-left", className)}
                  >
                    <button
                      type="button"
                      // Zahlen zuerst absteigend, Namen zuerst von A bis Z
                      onClick={() => setSortierung({ spalte: id, absteigend: aktiv ? !sortierung.absteigend : id !== "name" })}
                      className={cn("inline-flex items-center gap-1 whitespace-nowrap py-2.5 hover:text-foreground", id === "name" ? "pr-2" : "px-2 @2xl:px-3")}
                    >
                      {label}
                      {aktiv && <Pfeil aria-hidden="true" className="size-3" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {gezeigt.map((h) => {
              const schluessel = h.id ?? "ohne-haus";
              const istOffen = offen.has(schluessel);
              const klappbar = h.einheiten.length > 0;
              return (
                <Fragment key={schluessel}>
                  <tr className="border-t border-border-subtle first:border-t-0">
                    {mitPfeil && (
                      <td className="w-11 min-w-11">
                        {klappbar && (
                          <button
                            type="button"
                            aria-expanded={istOffen}
                            aria-label={`Wohnungen von ${h.name}`}
                            onClick={() => klappe(schluessel)}
                            className="flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
                          >
                            <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", istOffen && "rotate-90")} />
                          </button>
                        )}
                      </td>
                    )}
                    <td className={cn("max-w-0 py-2.5 pr-3", !mitPfeil && "pl-3")}>
                      {h.id ? (
                        <Link href={`/haeuser/${h.id}`} className="block font-semibold wrap-break-word hyphens-auto @max-md:text-[13px] hover:underline @2xl:truncate">{h.name}</Link>
                      ) : (
                        <span className="block font-semibold wrap-break-word hyphens-auto @max-md:text-[13px] @2xl:truncate">{h.name}</span>
                      )}
                      <span className="block text-xs text-muted-foreground @2xl:truncate">
                        {h.ort}
                        <span className="block @2xl:hidden">{h.belegt}/{h.wohnungen} belegt</span>
                      </span>
                    </td>
                    <td className={cn("px-3", AB_MITTEL)}>
                      <div className="flex items-center gap-2.5 whitespace-nowrap text-[13px] text-muted-foreground">
                        <div aria-hidden="true" className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className={cn("h-full rounded-full", BALKEN_FLAECHE)} style={{ width: `${h.wohnungen > 0 ? (h.belegt / h.wohnungen) * 100 : 0}%` }} />
                        </div>
                        <span className="min-w-8 text-right">{h.belegt}/{h.wohnungen}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-2 text-right @2xl:px-3">{euro(h.soll)}</td>
                    <td className={cn("whitespace-nowrap text-right", RAND_LEERSTAND)}><Leerstand wert={h.leerstand} /></td>
                    <td className={cn("whitespace-nowrap px-3 text-right", AB_BREIT)}>{proQm(h.proQm)}</td>
                    <td className={cn("whitespace-nowrap text-right text-muted-foreground", RAND_FLAECHE, AB_BREIT)}>{qm(h.flaeche)}</td>
                  </tr>
                  {istOffen && <Einheiten haus={h} />}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {sortiert.length > ZUERST && (
          <button
            type="button"
            onClick={() => setAlle(!alle)}
            className="w-full border-t border-border-subtle py-3 text-sm text-muted-foreground hover:text-foreground"
          >
            {alle ? "Weniger anzeigen" : `Alle ${sortiert.length} anzeigen`}
          </button>
        )}
      </div>
    </Block>
  );
}
