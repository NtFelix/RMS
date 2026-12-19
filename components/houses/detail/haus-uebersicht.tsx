"use client";

import Link from "next/link";
import { ArrowRight, DoorOpen, Euro, Home, KeyRound, MapPin, Pencil, Plus, Ruler } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import type { HausDetail } from "@/lib/server/haus-detail";
import { adresse, euro, qm, zahl } from "./format";
import { BelegungsPille, DatenGruppe, DatenZeile, DetailKarte, KennzahlKachel } from "./haus-detail-ui";
import { WohnungKarte } from "./wohnung-karte";
import { useHausDetailAktionen, wohnungPfad } from "./use-haus-detail-aktionen";

/** Inhalt von /haeuser/[id]: Steckbrief, Kennzahlen und die Wohnungen des Hauses mit ihren Bearbeiten-Funktionen. */
export function HausUebersicht({ detail }: { detail: HausDetail }) {
  const { haus, wohnungen, kennzahlen, rechte, wohnungsLimit } = detail;
  const { hausBearbeiten, wohnungHinzufuegen, wohnungBearbeiten, zaehlerVerwalten } = useHausDetailAktionen(detail);
  const anschrift = adresse(haus);
  const belegungsAnteil = kennzahlen.wohnungen > 0 ? kennzahlen.belegt / kennzahlen.wohnungen : 0;

  return (
    <>
      <ObjektePageBar
        breadcrumbs={[{ label: "Objekte" }, { label: "Häuser", href: "/haeuser" }, { label: haus.name }]}
        actions={
          <div className="flex items-center gap-2">
            {rechte.hausBearbeiten && (
              <Button variant="outline" size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full" onClick={hausBearbeiten}>
                <Pencil className="size-4" aria-hidden="true" />
                <span className="max-sm:sr-only">Bearbeiten</span>
              </Button>
            )}
            {rechte.wohnungenAnsehen && (
              <ToolbarPrimaryButton
                icon={Plus}
                onClick={wohnungHinzufuegen}
                disabled={!!wohnungsLimit.sperrgrund}
                title={wohnungsLimit.sperrgrund || undefined}
              >
                Wohnung hinzufügen
              </ToolbarPrimaryButton>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <DetailKarte className="xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-1.5">
                <BelegungsPille belegt={kennzahlen.belegt} gesamt={kennzahlen.wohnungen} />
                <h1 className="truncate text-2xl font-semibold tracking-tight">{haus.name}</h1>
                <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{anschrift || "Keine Adresse hinterlegt"}</span>
                </p>
              </div>
              <p className="flex flex-col items-end">
                <span className="text-3xl font-semibold tabular-nums tracking-tight">{euro(kennzahlen.sollMiete)}</span>
                <span className="text-xs text-muted-foreground">Soll-Miete pro Monat</span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <KennzahlKachel wert={zahl(kennzahlen.wohnungen)} einheit="Wohnungen" icon={<Home aria-hidden="true" />} />
              <KennzahlKachel wert={qm(kennzahlen.flaeche)} einheit="Fläche" icon={<Ruler aria-hidden="true" />} />
              <KennzahlKachel
                wert={`${kennzahlen.mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`}
                einheit="Miete pro m²"
                icon={<Euro aria-hidden="true" />}
              />
              <KennzahlKachel
                wert={`${Math.round(belegungsAnteil * 100)} %`}
                einheit="Belegung"
                icon={<KeyRound aria-hidden="true" />}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <DatenGruppe titel="Lage" icon={<MapPin aria-hidden="true" />}>
                <DatenZeile label="Straße">{haus.strasse || "–"}</DatenZeile>
                <DatenZeile label="PLZ">{haus.plz === null ? "–" : String(haus.plz).padStart(5, "0")}</DatenZeile>
                <DatenZeile label="Ort">{haus.ort || "–"}</DatenZeile>
              </DatenGruppe>
              <DatenGruppe titel="Flächen" icon={<Ruler aria-hidden="true" />}>
                <DatenZeile label="Hausgröße">
                  {qm(kennzahlen.flaeche)}
                  {haus.groesse === null && <span className="ml-1 font-normal text-muted-foreground">(Whg.)</span>}
                </DatenZeile>
                <DatenZeile label="Wohnfläche">{qm(kennzahlen.wohnflaeche)}</DatenZeile>
                <DatenZeile label="Ø Wohnung">
                  {kennzahlen.wohnungen > 0 ? qm(kennzahlen.wohnflaeche / kennzahlen.wohnungen) : "–"}
                </DatenZeile>
              </DatenGruppe>
              <DatenGruppe titel="Miete" icon={<Euro aria-hidden="true" />}>
                <DatenZeile label="Soll">{euro(kennzahlen.sollMiete)}</DatenZeile>
                <DatenZeile label="Ist">{euro(kennzahlen.istMiete)}</DatenZeile>
                <DatenZeile label="Leerstand">
                  <span className={kennzahlen.leerstandMiete > 0 ? "text-amber-700 dark:text-amber-400" : undefined}>
                    {euro(kennzahlen.leerstandMiete)}
                  </span>
                </DatenZeile>
              </DatenGruppe>
            </div>
          </DetailKarte>

          <DetailKarte titel="Belegung">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">Vermietet</span>
                <span className="font-semibold tabular-nums">{Math.round(belegungsAnteil * 100)} %</span>
              </div>
              {/* Wie RailMeter: ein natives <meter> lässt sich nicht browserübergreifend gleich gestalten */}
              <div
                className="h-2 overflow-hidden rounded-full bg-surface-outer"
                // react-doctor-disable-next-line react-doctor/prefer-tag-over-role
                role="meter"
                aria-label="Belegung"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(belegungsAnteil * 100)}
              >
                <div className="h-full rounded-full bg-primary" style={{ width: `${belegungsAnteil * 100}%` }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <KennzahlKachel wert={zahl(kennzahlen.belegt)} einheit="Belegt" />
              <KennzahlKachel wert={zahl(kennzahlen.frei)} einheit="Frei" />
            </div>
            {kennzahlen.frei > 0 && (
              <DatenGruppe titel="Freie Wohnungen" icon={<DoorOpen aria-hidden="true" />} als="ul">
                {wohnungen
                  .filter((w) => w.status === "frei")
                  .map((w) => (
                    <li key={w.id} className="py-0.5">
                        <Link
                          href={wohnungPfad(haus.id, w.id)}
                          className="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-surface-container"
                        >
                          <span className="truncate font-medium">{w.name}</span>
                          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                            {euro(w.miete)}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </span>
                        </Link>
                    </li>
                  ))}
              </DatenGruppe>
            )}
          </DetailKarte>
        </div>

        {rechte.wohnungenAnsehen && (
          <DetailKarte titel={`Wohnungen (${wohnungen.length})`}>
            {wohnungen.length === 0 && (
              <p className="text-sm text-muted-foreground">In diesem Haus sind noch keine Wohnungen angelegt.</p>
            )}
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3" aria-label="Wohnungen im Haus">
              {wohnungen.map((w) => (
                <li key={w.id}>
                  <WohnungKarte
                    wohnung={w}
                    href={wohnungPfad(haus.id, w.id)}
                    rechte={rechte}
                    onBearbeiten={() => wohnungBearbeiten(w)}
                    onZaehler={() => zaehlerVerwalten(w)}
                  />
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={wohnungHinzufuegen}
                  disabled={!!wohnungsLimit.sperrgrund}
                  title={wohnungsLimit.sperrgrund || undefined}
                  className="flex h-full min-h-40 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-surface-outer/50 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  Wohnung hinzufügen
                </button>
              </li>
            </ul>
          </DetailKarte>
        )}
      </div>
    </>
  );
}
