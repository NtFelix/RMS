"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Building2, DoorOpen, Euro, Gauge, Home, MapPin, Pencil, PieChart, Ruler, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { TENANT_CHECK_FAILED_MESSAGE } from "@/lib/tenant-access";
import type { HausDetail, HausDetailWohnung } from "@/lib/server/haus-detail";
import { cn } from "@/lib/utils";
import { datum, euro, qm } from "./format";
import { DATEN_FLAECHE_CLASS, DatenGruppe, DatenZeile, DetailKarte, DetailKopf, KennzahlKachel } from "./haus-detail-ui";
import { WohnungStatusBadge } from "./wohnung-status-badge";
import { hausPfad, useHausDetailAktionen, wohnungPfad } from "./use-haus-detail-aktionen";

function AktuellerMieterKarte({ mieter, rechte }: { mieter: HausDetailWohnung["mieter"]; rechte: HausDetail["rechte"] }) {
  return (
    <DetailKarte titel="Aktueller Mieter">
      {!rechte.mieterAnsehen ? (
        <p className="text-sm text-muted-foreground">
          {rechte.mieterPruefungFehlgeschlagen ? TENANT_CHECK_FAILED_MESSAGE : "Keine Berechtigung, Mieter zu sehen."}
        </p>
      ) : mieter ? (
        <>
          <DatenGruppe titel="Mieter" icon={<User aria-hidden="true" />}>
            <DatenZeile label="Name">{mieter.name}</DatenZeile>
            {mieter.email && (
              <DatenZeile label="E-Mail">
                <span className="font-normal" title={mieter.email}>
                  {mieter.email}
                </span>
              </DatenZeile>
            )}
            <DatenZeile label="Eingezogen">{datum(mieter.einzug)}</DatenZeile>
            <DatenZeile label="Auszug">{mieter.auszug ? datum(mieter.auszug) : "–"}</DatenZeile>
          </DatenGruppe>
          <Button variant="secondary" size="sm" className="mb-1 ml-3 w-fit cursor-pointer gap-1 rounded-full" asChild>
            <Link href="/mieter">
              Zu den Mietern
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </>
      ) : (
        <div className={cn(DATEN_FLAECHE_CLASS, "flex flex-col items-center gap-1.5 px-4 py-6 text-center")}>
          <DoorOpen className="size-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium">Derzeit nicht vermietet</p>
        </div>
      )}
    </DetailKarte>
  );
}

function MieterverlaufKarte({ verlauf, aktuellerMieterId }: { verlauf: HausDetailWohnung["mieterVerlauf"]; aktuellerMieterId?: string }) {
  return (
    <DetailKarte titel="Mieterverlauf">
      {verlauf.length === 0 ? (
        <p className="text-sm text-muted-foreground">Für diese Wohnung ist noch kein Mieter erfasst.</p>
      ) : (
        <ol className={cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle px-3.5")}>
          {verlauf.map((m) => {
            const aktuell = aktuellerMieterId === m.id;
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="flex items-center gap-2 font-medium">
                  {m.name}
                  {aktuell && (
                    <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
                      aktuell
                    </span>
                  )}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {datum(m.einzug)} – {m.auszug ? datum(m.auszug) : "heute"}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </DetailKarte>
  );
}

/** Vorherige und nächste Wohnung in der Reihenfolge des Hauses. */
function NachbarWohnungen({ hausId, wohnungen, wohnungId }: { hausId: string; wohnungen: HausDetailWohnung[]; wohnungId: string }) {
  const index = wohnungen.findIndex((w) => w.id === wohnungId);
  const vorherige = index > 0 ? wohnungen[index - 1] : undefined;
  const naechste = index >= 0 ? wohnungen[index + 1] : undefined;
  if (!vorherige && !naechste) return null;

  return (
    <nav aria-label="Weitere Wohnungen im Haus" className="flex items-center justify-between gap-2">
      {vorherige ? (
        <Button variant="ghost" size="sm" className="cursor-pointer gap-1.5 rounded-full" asChild>
          <Link href={wohnungPfad(hausId, vorherige.id)}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {vorherige.name}
          </Link>
        </Button>
      ) : (
        <span />
      )}
      {naechste && (
        <Button variant="ghost" size="sm" className="cursor-pointer gap-1.5 rounded-full" asChild>
          <Link href={wohnungPfad(hausId, naechste.id)}>
            {naechste.name}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      )}
    </nav>
  );
}

/** Inhalt von /haeuser/[id]/wohnungen/[wohnungId]: eine Wohnung mit Mieter, Kennzahlen und Mieterverlauf. */
export function WohnungDetail({ detail, wohnung }: { detail: HausDetail; wohnung: HausDetailWohnung }) {
  const { haus, wohnungen, rechte } = detail;
  const { wohnungBearbeiten, zaehlerVerwalten } = useHausDetailAktionen(detail);
  const mieteProQm = wohnung.groesse > 0 ? wohnung.miete / wohnung.groesse : 0;
  const mieter = wohnung.status === "vermietet" ? wohnung.mieter : undefined;
  const sollMiete = detail.kennzahlen.sollMiete;
  const anteilSoll = sollMiete > 0 ? `${Math.round((wohnung.miete / sollMiete) * 100)} %` : "–";
  const ortZeile = [haus.plz === null ? "" : String(haus.plz).padStart(5, "0"), haus.ort ?? ""].filter(Boolean).join(" ");

  return (
    <>
      <ObjektePageBar
        breadcrumbs={[
          { label: "Objekte" },
          { label: "Häuser", href: "/haeuser" },
          { label: haus.name, href: hausPfad(haus.id) },
          { label: wohnung.name },
        ]}
        actions={
          <div className="flex items-center gap-2">
            {rechte.zaehlerAnsehen && (
              <Button variant="outline" size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full" onClick={() => zaehlerVerwalten(wohnung)}>
                <Gauge className="size-4" aria-hidden="true" />
                <span className="max-sm:sr-only">Zähler</span>
              </Button>
            )}
            {rechte.wohnungBearbeiten && (
              <Button size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full" onClick={() => wohnungBearbeiten(wohnung)}>
                <Pencil className="size-4" aria-hidden="true" />
                <span className="max-sm:sr-only">Bearbeiten</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <DetailKopf
          icon={<Home />}
          titel={wohnung.name}
          untertitel={
            <>
              <Building2 className="size-4 shrink-0" aria-hidden="true" />
              <Link href={hausPfad(haus.id)} className="truncate hover:text-foreground hover:underline">
                {haus.name}
              </Link>
              <WohnungStatusBadge status={wohnung.status} className="ml-1" />
            </>
          }
        />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <DetailKarte className="xl:col-span-2">
            <div className="flex min-w-0 flex-col">
              <h2 className="text-sm font-medium text-muted-foreground">Kaltmiete pro Monat</h2>
              <p className="text-3xl font-semibold tabular-nums tracking-tight">{euro(wohnung.miete)}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <KennzahlKachel wert={qm(wohnung.groesse)} einheit="Größe" icon={<Ruler aria-hidden="true" />} />
              <KennzahlKachel
                wert={mieteProQm > 0 ? `${mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : "–"}
                einheit="Miete pro m²"
                icon={<Euro aria-hidden="true" />}
              />
              <KennzahlKachel wert={anteilSoll} einheit="Anteil am Haus" icon={<PieChart aria-hidden="true" />} />
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <DatenGruppe titel="Miete" icon={<Euro aria-hidden="true" />}>
                <DatenZeile label="Kaltmiete / Monat">{euro(wohnung.miete)}</DatenZeile>
                <DatenZeile label="Kaltmiete / Jahr">{euro(wohnung.miete * 12)}</DatenZeile>
                <DatenZeile label="Haus-Durchschnitt / m²">
                  {detail.kennzahlen.mieteProQm > 0
                    ? `${detail.kennzahlen.mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
                    : "–"}
                </DatenZeile>
              </DatenGruppe>
              <DatenGruppe titel="Lage" icon={<MapPin aria-hidden="true" />}>
                <DatenZeile label="Haus">{haus.name}</DatenZeile>
                <DatenZeile label="Straße">{haus.strasse || "–"}</DatenZeile>
                <DatenZeile label="PLZ / Ort">{ortZeile || "–"}</DatenZeile>
              </DatenGruppe>
            </div>
          </DetailKarte>

          <AktuellerMieterKarte mieter={mieter} rechte={rechte} />
        </div>

        {rechte.mieterAnsehen && <MieterverlaufKarte verlauf={wohnung.mieterVerlauf} aktuellerMieterId={mieter?.id} />}

        <NachbarWohnungen hausId={haus.id} wohnungen={wohnungen} wohnungId={wohnung.id} />
      </div>
    </>
  );
}
