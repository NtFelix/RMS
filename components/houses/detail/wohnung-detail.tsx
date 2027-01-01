"use client";

import { Suspense, use } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Euro, Gauge, History, Pencil, Plus, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { useMietverhaeltnisSichtbar } from "@/hooks/use-mietverhaeltnis-flag";
import type { HausVertrag } from "@/lib/mietvertrag";
import type { BereichErgebnis, HausFinanzen, HausZaehler } from "@/lib/server/haus-bereiche";
import type { HausDetail, HausDetailMieter, HausDetailRechte, HausDetailWohnung } from "@/lib/server/haus-detail";
import { TENANT_CHECK_FAILED_MESSAGE } from "@/lib/tenant-access";
import { cn } from "@/lib/utils";
import { datum, euro, qm } from "./format";
import { bereichPfad } from "./haus-bereiche";
import { DATEN_FLAECHE_CLASS, DetailKarte, FussLink, KennzahlKachel } from "./haus-detail-ui";
import { BuchungZeilen, VerlaufFinanzen } from "./haus-finanzen";
import { VerlaufKarteSkeleton } from "./haus-verlauf-bausteine";
import { ZaehlerZeilen } from "./haus-zaehler";
import { MietvertragKarte } from "./mietvertrag-karte";
import { PersonZeile } from "./person-zeile";
import { hausPfad, wohnungPfad } from "./pfade";
import { useHausDetailAktionen } from "./use-haus-detail-aktionen";

const LISTE_CLASS = cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle px-3.5");

/** Gestrichelter Plus-Knopf im Kopf einer Karte, wie in den Zeilen der Wohnungsliste. */
function PlusKnopf({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground transition-colors hover:border-primary/60 hover:bg-surface-container hover:text-foreground max-md:size-10"
    >
      <Plus className="size-4" aria-hidden="true" />
    </button>
  );
}

function KartenFehler({ titel, icon, children }: { titel: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <DetailKarte titel={titel} icon={icon}>
      <p role="alert" className="text-sm text-muted-foreground">
        {children}
      </p>
    </DetailKarte>
  );
}

const zeitraum = (m: HausDetailMieter) =>
  [m.einzug ? `seit ${datum(m.einzug)}` : "ohne Einzugsdatum", m.auszug && `bis ${datum(m.auszug)}`].filter(Boolean).join(", ");

/** Wer heute in der Wohnung lebt; eine WG hat mehrere Mieter gleichzeitig. */
function MieterKarte({ mieter, rechte, onHinzufuegen }: { mieter: HausDetailMieter[]; rechte: HausDetailRechte; onHinzufuegen: () => void }) {
  return (
    <DetailKarte
      titel={mieter.length > 1 ? `Mieter (${mieter.length})` : "Mieter"}
      icon={<Users aria-hidden="true" />}
      aktion={rechte.mieterErstellen && <PlusKnopf label="Mieter hinzufügen" onClick={onHinzufuegen} />}
    >
      {!rechte.mieterAnsehen ? (
        <p className="text-sm text-muted-foreground">
          {rechte.mieterPruefungFehlgeschlagen ? TENANT_CHECK_FAILED_MESSAGE : "Keine Berechtigung, Mieter zu sehen."}
        </p>
      ) : mieter.length > 0 ? (
        <>
          <ul className={LISTE_CLASS}>
            {mieter.map((m) => (
              <PersonZeile key={m.id} name={m.name} zusatz={[zeitraum(m), m.email].filter(Boolean).join(" · ")} />
            ))}
          </ul>
          <FussLink href="/mieter">Zu den Mietern</FussLink>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Derzeit nicht vermietet.</p>
      )}
    </DetailKarte>
  );
}

function FinanzenKarte({ hausId, wohnungId, finanzen }: { hausId: string; wohnungId: string; finanzen: Promise<BereichErgebnis<HausFinanzen>> }) {
  const ergebnis = use(finanzen);
  const icon = <Wallet aria-hidden="true" />;
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") {
    return (
      <KartenFehler titel="Finanzen" icon={icon}>
        Die Finanzen konnten nicht geladen werden.
      </KartenFehler>
    );
  }
  const alle = `${bereichPfad(hausId, "finanzen")}?wohnung=${wohnungId}`;
  const { buchungen } = ergebnis.daten;
  return (
    <VerlaufFinanzen
      daten={ergebnis.daten}
      objekt="diese Wohnung"
      einstieg={{ label: "Finanzen", href: alle, icon }}
      fuss={
        buchungen.length > 0 && (
          <>
            <BuchungZeilen buchungen={buchungen} mitWohnung={false} />
            <FussLink href={alle}>Alle Buchungen dieser Wohnung</FussLink>
          </>
        )
      }
      className="min-h-72"
    />
  );
}

function ZaehlerKarte({ zaehler, onVerwalten }: { zaehler: Promise<BereichErgebnis<HausZaehler[]>>; onVerwalten: () => void }) {
  const ergebnis = use(zaehler);
  const icon = <Gauge aria-hidden="true" />;
  if (ergebnis.status === "keinZugriff") return null;
  if (ergebnis.status === "fehler") {
    return (
      <KartenFehler titel="Zähler" icon={icon}>
        Die Zähler konnten nicht geladen werden.
      </KartenFehler>
    );
  }
  const liste = ergebnis.daten;
  return (
    <DetailKarte
      titel={liste.length > 0 ? `Zähler (${liste.length})` : "Zähler"}
      icon={icon}
      aktion={<PlusKnopf label="Zähler verwalten" onClick={onVerwalten} />}
    >
      {liste.length > 0 ? (
        <ZaehlerZeilen zaehler={liste} mitWohnung={false} />
      ) : (
        <p className="text-sm text-muted-foreground">In dieser Wohnung ist noch kein Zähler angelegt.</p>
      )}
    </DetailKarte>
  );
}

function MieteUndGroesse({ wohnung, sollMiete }: { wohnung: HausDetailWohnung; sollMiete: number }) {
  return (
    <DetailKarte titel="Miete und Größe" icon={<Euro aria-hidden="true" />}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <KennzahlKachel wert={euro(wohnung.miete)} einheit="Kaltmiete der Wohnung" />
        <KennzahlKachel wert={qm(wohnung.groesse)} einheit="Größe" />
        <KennzahlKachel wert={wohnung.groesse > 0 ? euro(wohnung.miete / wohnung.groesse) : "–"} einheit="Miete pro m²" />
        <KennzahlKachel wert={sollMiete > 0 ? `${Math.round((wohnung.miete / sollMiete) * 100)} %` : "–"} einheit="Anteil an der Hausmiete" />
      </div>
    </DetailKarte>
  );
}

function FruehereMieter({ mieter }: { mieter: HausDetailMieter[] }) {
  return (
    <DetailKarte titel={`Frühere Mieter (${mieter.length})`} icon={<History aria-hidden="true" />}>
      <ol className={LISTE_CLASS}>
        {mieter.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
            <span className="font-medium">{m.name}</span>
            <span className="tabular-nums text-muted-foreground">
              {datum(m.einzug)} – {datum(m.auszug)}
            </span>
          </li>
        ))}
      </ol>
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

/**
 * Inhalt von /haeuser/[id]/wohnungen/[wohnungId] unter dem Gebäude (Layout): alles zu einer Wohnung als Karten, ohne eigene
 * Reiter. Links die Mieter oder, freigeschaltet, der Mietvertrag mit ihnen; Abrechnungen fehlen, sie gelten je Haus.
 * Die Daten kommen als Promise und streamen nach; null ohne Leserecht, dann fehlt die Karte.
 */
export function WohnungDetail({
  detail,
  wohnung,
  heute,
  vertraege,
  finanzen,
  zaehler,
}: {
  detail: HausDetail;
  wohnung: HausDetailWohnung;
  /** YYYY-MM-DD vom Server, damit Server und Browser denselben Tag zeigen. */
  heute: string;
  vertraege: Promise<BereichErgebnis<Record<string, HausVertrag>>> | null;
  finanzen: Promise<BereichErgebnis<HausFinanzen>> | null;
  zaehler: Promise<BereichErgebnis<HausZaehler[]>> | null;
}) {
  const { haus, wohnungen, rechte } = detail;
  const { wohnungBearbeiten, zaehlerVerwalten, mieterHinzufuegen } = useHausDetailAktionen(detail);
  const vertragSichtbar = useMietverhaeltnisSichtbar(rechte.mieterAnsehen);
  const frueher = wohnung.mieterVerlauf.filter((m) => !wohnung.aktuelleMieter.some((a) => a.id === m.id));
  const neuerMieter = () => mieterHinzufuegen(wohnung);
  const platzhalter = <VerlaufKarteSkeleton className="min-h-56" />;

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
          rechte.wohnungBearbeiten && (
            <Button size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full" onClick={() => wohnungBearbeiten(wohnung)}>
              <Pencil className="size-4" aria-hidden="true" />
              <span className="max-sm:sr-only">Bearbeiten</span>
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:px-6 sm:pb-6">
        <div className={cn("grid grid-cols-1 items-start gap-4", finanzen && "lg:grid-cols-2 xl:grid-cols-[1fr_1.15fr]")}>
          <div className={cn("flex min-w-0 flex-col gap-4", !finanzen && "lg:grid lg:grid-cols-2")}>
            {vertragSichtbar && vertraege ? (
              <Suspense fallback={platzhalter}>
                <MietvertragKarte
                  hausId={haus.id}
                  wohnung={wohnung}
                  rechte={rechte}
                  vertraege={vertraege}
                  heute={heute}
                  onMieterHinzufuegen={neuerMieter}
                />
              </Suspense>
            ) : (
              <MieterKarte mieter={wohnung.aktuelleMieter} rechte={rechte} onHinzufuegen={neuerMieter} />
            )}
            {zaehler && (
              <Suspense fallback={platzhalter}>
                <ZaehlerKarte zaehler={zaehler} onVerwalten={() => zaehlerVerwalten(wohnung)} />
              </Suspense>
            )}
          </div>
          {finanzen && (
            <Suspense fallback={<VerlaufKarteSkeleton className="min-h-96" />}>
              <FinanzenKarte hausId={haus.id} wohnungId={wohnung.id} finanzen={finanzen} />
            </Suspense>
          )}
        </div>

        <MieteUndGroesse wohnung={wohnung} sollMiete={detail.kennzahlen.sollMiete} />
        {frueher.length > 0 && <FruehereMieter mieter={frueher} />}

        <NachbarWohnungen hausId={haus.id} wohnungen={wohnungen} wohnungId={wohnung.id} />
      </div>
    </>
  );
}
