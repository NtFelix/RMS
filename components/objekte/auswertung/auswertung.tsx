import Link from "next/link";
import { cn } from "@/lib/utils";
import { LEERSTAND_EINZELN, type Auswertung, type AuswertungHaus, type LeereWohnung } from "@/lib/objekte-auswertung";
import { BalkenListe, Saeulen } from "./balken";
import { Block, KACHEL_CLASS, Leer } from "./block";
import { BALKEN_FLAECHE, BALKEN_STRICH, LEERSTAND_TEXT, euro, proQm, prozent, qm, zahl } from "./format";
import { HaeuserVergleich } from "./haeuser-vergleich";
import { Ring, type RingTeil } from "./ring";

/**
 * Farben der Häuser, in fester Reihenfolge auf Unterscheidbarkeit geprüft (auch bei Farbfehlsichtigkeit, hell und
 * dunkel). Ohne Orange und Gelb: die Farbe steht hier für Leerstand.
 */
const HAUS_FARBEN: RingTeil["farbe"][] = [
  { strich: "stroke-[#257de0] dark:stroke-[#338ced]", flaeche: "bg-[#257de0] dark:bg-[#338ced]" },
  { strich: "stroke-[#00b894] dark:stroke-[#00a888]", flaeche: "bg-[#00b894] dark:bg-[#00a888]" },
  { strich: "stroke-[#6a4ce2] dark:stroke-[#9887ef]", flaeche: "bg-[#6a4ce2] dark:bg-[#9887ef]" },
  { strich: "stroke-[#ee7fac] dark:stroke-[#e24d8b]", flaeche: "bg-[#ee7fac] dark:bg-[#e24d8b]" },
  { strich: "stroke-[#008a17] dark:stroke-[#0aac23]", flaeche: "bg-[#008a17] dark:bg-[#0aac23]" },
];
const FARBE_REST = { strich: "stroke-slate-400 dark:stroke-slate-500", flaeche: "bg-slate-400 dark:bg-slate-500" };
const FARBE_VERMIETET = { strich: BALKEN_STRICH, flaeche: BALKEN_FLAECHE };
const FARBE_FREI = { strich: "stroke-amber-500", flaeche: "bg-amber-500" };

const HAEUSER_IM_BALKEN = 8;

/** Die fünf Häuser mit der höchsten Soll-Miete einzeln, der Rest zusammen. */
function mieteNachHaus(haeuser: AuswertungHaus[]): RingTeil[] {
  const sortiert = haeuser.filter((h) => h.soll > 0).toSorted((a, b) => b.soll - a.soll);
  // Ein sechstes Haus bekommt die graue Farbe mit eigenem Namen: "Andere" für ein einzelnes wäre nur unklarer
  const einzeln = sortiert.length === HAUS_FARBEN.length + 1 ? sortiert.length : HAUS_FARBEN.length;
  const namen = new Map<string, number>();
  const teile = sortiert.slice(0, einzeln).map((h, i) => {
    // Gleichnamige Häuser unterscheiden: der Name ist im Ring der Schlüssel
    const nummer = (namen.get(h.name) ?? 0) + 1;
    namen.set(h.name, nummer);
    return { name: nummer > 1 ? `${h.name} (${nummer})` : h.name, wert: h.soll, text: euro(h.soll), farbe: HAUS_FARBEN[i] ?? FARBE_REST };
  });
  const rest = sortiert.slice(einzeln);
  if (rest.length === 0) return teile;
  const wert = rest.reduce((s, h) => s + h.soll, 0);
  return [...teile, { name: `${rest.length} weitere`, wert, text: euro(wert), farbe: FARBE_REST }];
}

function Kennzahl({ wert, label, zusatz, className }: { wert: string; label: string; zusatz: string; className?: string }) {
  return (
    <div className={cn(KACHEL_CLASS, "min-w-0 px-4 py-3.5")}>
      <div className={cn("truncate text-xl font-semibold tabular-nums", className)}>{wert}</div>
      <div className="text-[13px] leading-snug text-muted-foreground">{label}</div>
      <div className="mt-1.5 text-xs leading-snug text-muted-foreground">{zusatz}</div>
    </div>
  );
}

function TeuersterLeerstand({ leerstand, frei, verlinkt }: { leerstand: LeereWohnung[]; frei: number; verlinkt: boolean }) {
  return (
    <Block titel="Teuerster Leerstand" hinweis={frei > LEERSTAND_EINZELN ? `${LEERSTAND_EINZELN} von ${frei} freien Wohnungen` : undefined}>
      {leerstand.length === 0 ? (
        <div className={cn(KACHEL_CLASS, "flex flex-1")}><Leer>Keine freie Wohnung.</Leer></div>
      ) : (
        <ul className={cn(KACHEL_CLASS, "flex-1 divide-y divide-border-subtle px-4 text-sm")}>
          {leerstand.map((w) => (
            <li key={w.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                {verlinkt && w.hausId ? (
                  <Link href={`/haeuser/${w.hausId}/wohnungen/${w.id}`} className="block truncate font-medium hover:underline">{w.name}</Link>
                ) : (
                  <span className="block truncate font-medium">{w.name}</span>
                )}
                <span className="block truncate text-xs text-muted-foreground">{w.hausName ?? "Ohne Haus"}</span>
              </div>
              <span className={cn("shrink-0 font-semibold tabular-nums", LEERSTAND_TEXT)}>{euro(w.miete)}</span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

export function AuswertungAnsicht({ auswertung: { gesamt, haeuser, wohnungen } }: { auswertung: Auswertung }) {
  const frei = gesamt.wohnungen - gesamt.belegt;
  const nachQm = (haeuser ?? [])
    .flatMap((h) => (h.id !== null && h.proQm !== null ? [{ id: h.id, name: h.name, wert: h.proQm, text: proQm(h.proQm) }] : []))
    .sort((a, b) => b.wert - a.wert);

  return (
    <div data-testid="objekte-auswertung" className="flex flex-col gap-4 p-4 sm:gap-5 sm:p-6">
      <section aria-label="Miete und Leerstand" className="@container rounded-3xl border border-border-subtle bg-surface-outer p-2">
        <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
          <Kennzahl wert={euro(gesamt.soll)} label="Soll-Miete im Monat" zusatz="wenn alles vermietet ist" />
          <Kennzahl
            wert={euro(gesamt.soll - gesamt.leerstand)}
            label="davon vermietet"
            zusatz={`${prozent(gesamt.soll - gesamt.leerstand, gesamt.soll)} der Soll-Miete`}
          />
          <Kennzahl
            wert={euro(gesamt.leerstand)}
            label="entgeht durch Leerstand"
            zusatz={frei === 1 ? "1 freie Wohnung" : `${zahl(frei)} freie Wohnungen`}
            className={gesamt.leerstand > 0 ? LEERSTAND_TEXT : undefined}
          />
          <Kennzahl wert={proQm(gesamt.proQm)} label="Miete pro m² Wohnfläche" zusatz={`${qm(gesamt.flaeche)} Wohnfläche`} />
        </div>
      </section>

      <div className="grid gap-4 sm:gap-5 xl:grid-cols-5">
        {haeuser && (
          <Block titel="Miete nach Haus" className="xl:col-span-3">
            <Ring
              teile={mieteNachHaus(haeuser)}
              mitte={{ wert: euro(gesamt.soll), label: "Soll-Miete" }}
              leer="Noch keine Miete hinterlegt."
            />
          </Block>
        )}
        <Block titel="Belegung" className={haeuser ? "xl:col-span-2" : "xl:col-span-5"}>
          <Ring
            teile={[
              { name: "Vermietet", wert: gesamt.belegt, text: zahl(gesamt.belegt), farbe: FARBE_VERMIETET },
              { name: "Frei", wert: frei, text: zahl(frei), farbe: FARBE_FREI },
            ]}
            mitte={{ wert: prozent(gesamt.belegt, gesamt.wohnungen), label: "belegt" }}
            leer="Noch keine Wohnungen angelegt."
          />
        </Block>
      </div>

      {haeuser && <HaeuserVergleich haeuser={haeuser} />}

      {wohnungen && (
        <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
          <Block
            titel="Wohnungen nach Größe"
            hinweis={wohnungen.ohneGroesse > 0 ? `${zahl(wohnungen.ohneGroesse)} ohne Größe` : undefined}
          >
            <Saeulen
              werte={wohnungen.groessen.map((g) => ({ id: g.name, name: g.name, wert: g.anzahl, text: zahl(g.anzahl) }))}
              leer="Keine Wohnung hat eine Größe."
            />
          </Block>
          <Block titel="Miete pro m² nach Wohnungsgröße">
            <Saeulen
              werte={wohnungen.groessen.map((g) => ({ id: g.name, name: g.name, wert: g.proQm ?? 0, text: proQm(g.proQm) }))}
              leer="Dafür fehlen Größe oder Miete der Wohnungen."
            />
          </Block>
        </div>
      )}

      <div className={cn("grid gap-4 sm:gap-5", haeuser && wohnungen && "xl:grid-cols-2")}>
        {haeuser && (
          <Block
            titel="Miete pro m² nach Haus"
            hinweis={
              <>
                {nachQm.length > HAEUSER_IM_BALKEN && `Die ${HAEUSER_IM_BALKEN} höchsten, `}
                Strich: Durchschnitt {proQm(gesamt.proQm)}
              </>
            }
          >
            <BalkenListe
              werte={nachQm.slice(0, HAEUSER_IM_BALKEN)}
              vergleich={gesamt.proQm ?? undefined}
              leer="Dafür fehlen Größe oder Miete der Wohnungen."
            />
          </Block>
        )}
        {wohnungen && <TeuersterLeerstand leerstand={wohnungen.leerstand} frei={frei} verlinkt={haeuser !== null} />}
      </div>
    </div>
  );
}
