"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, Gauge, Mail, Pencil, Ruler, Euro, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { TENANT_CHECK_FAILED_MESSAGE } from "@/lib/tenant-access";
import type { HausDetail, HausDetailWohnung } from "@/lib/server/haus-detail";
import { adresse, datum, euro, qm } from "./format";
import { DetailKarte, KennzahlKachel, Stammdatum } from "./haus-detail-ui";
import { WohnungStatusBadge } from "./wohnung-status-badge";
import { hausPfad, useHausDetailAktionen, wohnungPfad } from "./use-haus-detail-aktionen";

/** Inhalt von /haeuser/[id]/wohnungen/[wohnungId]: eine Wohnung mit Mieter, Kennzahlen und Mieterverlauf. */
export function WohnungDetail({ detail, wohnung }: { detail: HausDetail; wohnung: HausDetailWohnung }) {
  const { haus, wohnungen, rechte } = detail;
  const { wohnungBearbeiten, zaehlerVerwalten } = useHausDetailAktionen(detail);
  const index = wohnungen.findIndex((w) => w.id === wohnung.id);
  const vorherige = index > 0 ? wohnungen[index - 1] : undefined;
  const naechste = index >= 0 && index < wohnungen.length - 1 ? wohnungen[index + 1] : undefined;
  const mieteProQm = wohnung.groesse > 0 ? wohnung.miete / wohnung.groesse : 0;
  const mieter = wohnung.status === "vermietet" ? wohnung.mieter : undefined;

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
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <DetailKarte className="xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <WohnungStatusBadge status={wohnung.status} className="w-fit" />
                <h1 className="truncate text-2xl font-semibold tracking-tight">{wohnung.name}</h1>
                <p className="truncate text-sm text-muted-foreground">
                  {haus.name}
                  {adresse(haus) && ` · ${adresse(haus)}`}
                </p>
              </div>
              <div className="flex gap-2">
                <KennzahlKachel wert={euro(wohnung.miete)} einheit="Miete" icon={<Euro aria-hidden="true" />} />
                <KennzahlKachel wert={qm(wohnung.groesse)} einheit="Größe" icon={<Ruler aria-hidden="true" />} />
                <KennzahlKachel
                  wert={mieteProQm.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  einheit="€/m²"
                />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border-subtle pt-4 sm:grid-cols-3">
              <Stammdatum label="Kaltmiete / Monat">{euro(wohnung.miete)}</Stammdatum>
              <Stammdatum label="Kaltmiete / Jahr">{euro(wohnung.miete * 12)}</Stammdatum>
              <Stammdatum label="Anteil an der Soll-Miete">
                {detail.kennzahlen.sollMiete > 0
                  ? `${Math.round((wohnung.miete / detail.kennzahlen.sollMiete) * 100)} %`
                  : "–"}
              </Stammdatum>
            </dl>
          </DetailKarte>

          <DetailKarte titel="Aktueller Mieter">
            {!rechte.mieterAnsehen ? (
              <p className="text-sm text-muted-foreground">
                {rechte.mieterPruefungFehlgeschlagen ? TENANT_CHECK_FAILED_MESSAGE : "Keine Berechtigung, Mieter zu sehen."}
              </p>
            ) : mieter ? (
              <div className="flex flex-col gap-2 text-sm">
                <p className="flex items-center gap-2 font-medium">
                  <User className="size-4 text-muted-foreground" aria-hidden="true" />
                  {mieter.name}
                </p>
                {mieter.email && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Mail className="size-4" aria-hidden="true" />
                    <span className="truncate">{mieter.email}</span>
                  </p>
                )}
                <p className="text-muted-foreground">Eingezogen am {datum(mieter.einzug)}</p>
                {mieter.auszug && <p className="text-muted-foreground">Auszug geplant am {datum(mieter.auszug)}</p>}
                <Button variant="secondary" size="sm" className="mt-1 w-fit cursor-pointer gap-1 rounded-full" asChild>
                  <Link href="/mieter">
                    Zu den Mietern
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Die Wohnung ist derzeit nicht vermietet.</p>
            )}
          </DetailKarte>
        </div>

        {rechte.mieterAnsehen && (
          <DetailKarte titel="Mieterverlauf">
            {wohnung.mieterVerlauf.length === 0 ? (
              <p className="text-sm text-muted-foreground">Für diese Wohnung ist noch kein Mieter erfasst.</p>
            ) : (
              <ol className="flex flex-col divide-y divide-border-subtle">
                {wohnung.mieterVerlauf.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium">{m.name}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {datum(m.einzug)} – {m.auszug ? datum(m.auszug) : "heute"}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </DetailKarte>
        )}

        {(vorherige || naechste) && (
          <nav aria-label="Weitere Wohnungen im Haus" className="flex items-center justify-between gap-2">
            {vorherige ? (
              <Button variant="ghost" size="sm" className="cursor-pointer gap-1.5 rounded-full" asChild>
                <Link href={wohnungPfad(haus.id, vorherige.id)}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  {vorherige.name}
                </Link>
              </Button>
            ) : (
              <span />
            )}
            {naechste && (
              <Button variant="ghost" size="sm" className="cursor-pointer gap-1.5 rounded-full" asChild>
                <Link href={wohnungPfad(haus.id, naechste.id)}>
                  {naechste.name}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
