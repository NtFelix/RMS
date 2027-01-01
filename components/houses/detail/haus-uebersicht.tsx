"use client";

import { Suspense, use } from "react";
import { FileText, Gauge, Pencil, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToolbarPrimaryButton } from "@/components/dashboard/shell";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import type { BereichErgebnis, HausFinanzverlauf } from "@/lib/server/haus-bereiche";
import type { HausDetail } from "@/lib/server/haus-detail";
import type { HausVerbrauch } from "@/lib/server/haus-verbrauch";
import { cn } from "@/lib/utils";
import type { OptimizedNebenkosten } from "@/types/optimized-betriebskosten";
import { abrechnungKosten, abrechnungZeitraum } from "./abrechnung-kosten";
import { euro } from "./format";
import { bereichPfad } from "./haus-bereiche";
import { DATEN_FLAECHE_CLASS, DatenZeile, DetailKarte, type Einstieg } from "./haus-detail-ui";
import { VerlaufFinanzen } from "./haus-finanzen";
import { VerbrauchKarte } from "./haus-verbrauch-karte";
import { VerlaufHinweis, VerlaufKarteSkeleton } from "./haus-verlauf-bausteine";
import { useHausDetailAktionen } from "./use-haus-detail-aktionen";

const KARTE_CLASS = "min-h-72";

function KartenFehler({ einstieg, children }: { einstieg: Einstieg; children: React.ReactNode }) {
  return (
    <DetailKarte einstieg={einstieg} className={KARTE_CLASS}>
      <p role="alert" className="text-sm text-muted-foreground">
        {children}
      </p>
    </DetailKarte>
  );
}

function FinanzenKarte({ finanzen, einstieg }: { finanzen: Promise<BereichErgebnis<HausFinanzverlauf>>; einstieg: Einstieg }) {
  const ergebnis = use(finanzen);
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") return <KartenFehler einstieg={einstieg}>Die Finanzen konnten nicht geladen werden.</KartenFehler>;
  return <VerlaufFinanzen daten={ergebnis.daten} einstieg={einstieg} className={KARTE_CLASS} />;
}

/** Neueste Abrechnung des Hauses in Kurzform; alle stehen im Bereich. */
function AbrechnungenKarte({ abrechnungen, einstieg }: { abrechnungen: Promise<BereichErgebnis<OptimizedNebenkosten[]>>; einstieg: Einstieg }) {
  const ergebnis = use(abrechnungen);
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") return <KartenFehler einstieg={einstieg}>Die Abrechnungen konnten nicht geladen werden.</KartenFehler>;

  const neueste = ergebnis.daten[0];
  if (!neueste) {
    return (
      <DetailKarte einstieg={einstieg} className={KARTE_CLASS}>
        <VerlaufHinweis>Für dieses Haus gibt es noch keine Betriebskostenabrechnung.</VerlaufHinweis>
      </DetailKarte>
    );
  }
  const { gesamt, proQm } = abrechnungKosten(neueste);
  const wohnungen = Number(neueste.anzahl_wohnungen) || 0;
  const weitere = ergebnis.daten.length - 1;
  return (
    <DetailKarte einstieg={einstieg} className={cn(KARTE_CLASS, "gap-3")}>
      <div className="flex flex-col">
        <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{euro(gesamt)}</p>
        <p className="text-xs tabular-nums text-muted-foreground">{abrechnungZeitraum(neueste)}</p>
      </div>
      <dl className={cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle px-3.5 py-1")}>
        <DatenZeile label="Pro m²">{proQm === null ? "–" : euro(proQm)}</DatenZeile>
        <DatenZeile label="Pro Wohnung">{wohnungen > 0 ? euro(gesamt / wohnungen) : "–"}</DatenZeile>
        <DatenZeile label="Kostenarten">{neueste.nebenkostenart?.length ?? 0}</DatenZeile>
      </dl>
      {weitere > 0 && (
        <p className="mt-auto text-xs text-muted-foreground">
          {weitere} ältere {weitere === 1 ? "Abrechnung" : "Abrechnungen"}
        </p>
      )}
    </DetailKarte>
  );
}

/**
 * Inhalt von /haeuser/[id] unter dem Gebäude (Layout): je Bereich eine Karte mit dem Wichtigsten, ihr Kopf führt hinein.
 * Die Wohnungen stehen schon im Kopf am Haus. Die Daten kommen als Promise (eigene Abfragen) und streamen nach; null ohne
 * Leserecht, dann fehlt die Karte.
 */
export function HausUebersicht({
  detail,
  finanzen,
  abrechnungen,
  verbrauch,
}: {
  detail: HausDetail;
  finanzen: Promise<BereichErgebnis<HausFinanzverlauf>> | null;
  abrechnungen: Promise<BereichErgebnis<OptimizedNebenkosten[]>> | null;
  verbrauch: Promise<HausVerbrauch> | null;
}) {
  const { haus, rechte, wohnungsLimit } = detail;
  const { hausBearbeiten, wohnungHinzufuegen } = useHausDetailAktionen(detail);
  const karten = [finanzen, abrechnungen, verbrauch].filter(Boolean).length;
  const platzhalter = <VerlaufKarteSkeleton className={KARTE_CLASS} />;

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

      {karten > 0 && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4 p-4 sm:px-6 sm:pb-6",
            karten === 2 && "md:grid-cols-2",
            // Zu dritt: das Jahr der Finanzen braucht am meisten Breite
            karten === 3 && "md:grid-cols-2 md:*:first:col-span-2 xl:grid-cols-[1.35fr_1fr_1fr] xl:*:first:col-span-1",
          )}
        >
          {finanzen && (
            <Suspense fallback={platzhalter}>
              <FinanzenKarte
                finanzen={finanzen}
                einstieg={{ label: "Finanzen", href: bereichPfad(haus.id, "finanzen"), icon: <Wallet aria-hidden="true" /> }}
              />
            </Suspense>
          )}
          {abrechnungen && (
            <Suspense fallback={platzhalter}>
              <AbrechnungenKarte
                abrechnungen={abrechnungen}
                einstieg={{ label: "Abrechnungen", href: bereichPfad(haus.id, "abrechnungen"), icon: <FileText aria-hidden="true" /> }}
              />
            </Suspense>
          )}
          {verbrauch && (
            <VerbrauchKarte
              verbrauch={verbrauch}
              className={KARTE_CLASS}
              einstieg={{ label: "Zähler", href: bereichPfad(haus.id, "zaehler"), icon: <Gauge aria-hidden="true" /> }}
            />
          )}
        </div>
      )}
    </>
  );
}
