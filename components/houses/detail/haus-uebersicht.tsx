"use client";

import Link from "next/link";
import { ArrowRight, Home, Pencil, Plus, Ruler, Euro } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import type { HausDetail } from "@/lib/server/haus-detail";
import { adresse, euro, qm, zahl } from "./format";
import { BelegungsPille, DetailKarte, KennzahlKachel, Stammdatum } from "./haus-detail-ui";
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
              <div className="flex min-w-0 flex-col gap-2">
                <BelegungsPille belegt={kennzahlen.belegt} gesamt={kennzahlen.wohnungen} />
                <p className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-3xl font-semibold tabular-nums tracking-tight">{euro(kennzahlen.sollMiete)}</span>
                  <span className="text-sm text-muted-foreground">/ Monat Soll-Miete</span>
                </p>
                <p className="truncate text-sm text-muted-foreground">{anschrift || "Keine Adresse hinterlegt"}</p>
              </div>
              <div className="flex gap-2">
                <KennzahlKachel wert={zahl(kennzahlen.wohnungen)} einheit="Whg." icon={<Home aria-hidden="true" />} />
                <KennzahlKachel wert={zahl(kennzahlen.flaeche)} einheit="m²" icon={<Ruler aria-hidden="true" />} />
                <KennzahlKachel
                  wert={kennzahlen.mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  einheit="€/m²"
                  icon={<Euro aria-hidden="true" />}
                />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border-subtle pt-4 sm:grid-cols-3">
              <Stammdatum label="Straße">{haus.strasse || "–"}</Stammdatum>
              <Stammdatum label="PLZ / Ort">{[haus.plz === null ? "" : String(haus.plz).padStart(5, "0"), haus.ort ?? ""].filter(Boolean).join(" ") || "–"}</Stammdatum>
              <Stammdatum label="Hausgröße">
                {qm(kennzahlen.flaeche)}
                {haus.groesse === null && <span className="ml-1 font-normal text-muted-foreground">(aus Wohnungen)</span>}
              </Stammdatum>
              <Stammdatum label="Wohnfläche gesamt">{qm(kennzahlen.wohnflaeche)}</Stammdatum>
              <Stammdatum label="Ist-Miete">{euro(kennzahlen.istMiete)}</Stammdatum>
              <Stammdatum label="Leerstand">{euro(kennzahlen.leerstandMiete)}</Stammdatum>
            </dl>
          </DetailKarte>

          <DetailKarte titel="Belegung">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">Vermietet</span>
                <span className="font-semibold tabular-nums">{Math.round(belegungsAnteil * 100)} %</span>
              </div>
              {/* Wie RailMeter: ein natives <meter> lässt sich nicht browserübergreifend gleich gestalten */}
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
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
            <dl className="grid grid-cols-2 gap-4">
              <Stammdatum label="Belegt">{kennzahlen.belegt}</Stammdatum>
              <Stammdatum label="Frei">{kennzahlen.frei}</Stammdatum>
            </dl>
            {kennzahlen.frei > 0 && (
              <div className="flex flex-col gap-1 border-t border-border-subtle pt-3">
                <h3 className="text-xs font-medium text-muted-foreground">Freie Wohnungen</h3>
                <ul className="flex flex-col">
                  {wohnungen
                    .filter((w) => w.status === "frei")
                    .map((w) => (
                      <li key={w.id}>
                        <Link
                          href={wohnungPfad(haus.id, w.id)}
                          className="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted/60"
                        >
                          <span className="truncate font-medium">{w.name}</span>
                          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                            {euro(w.miete)}
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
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
                  className="flex h-full min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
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
