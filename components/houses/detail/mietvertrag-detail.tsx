"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CalendarX, Euro, FileText, History, Loader2, Pencil, UserPlus, Users } from "lucide-react";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { VertragsdokumentSection } from "@/components/tenants/mietverhaeltnis/vertragsdokument-section";
import { Button } from "@/components/ui/button";
import { MIETVERHAELTNIS_FLAG_KEY } from "@/hooks/use-mietverhaeltnis-flag";
import { useKautionenSichtbar } from "@/hooks/use-kaution-flag";
import { useFeatureFlagRedirect } from "@/hooks/use-feature-flag-redirect";
import { useHydrated } from "@/hooks/use-hydrated";
import { toast } from "@/hooks/use-toast";
import type { HausKaution } from "@/lib/haus-kautionen";
import { mieterAm, vertragsVerlauf, type HausVertrag } from "@/lib/mietvertrag";
import type { BereichErgebnis } from "@/lib/server/haus-bereiche";
import type { HausDetailHaus, HausDetailMieter, HausDetailWohnung } from "@/lib/server/haus-detail";
import { cn } from "@/lib/utils";
import { datum, euro, qm } from "./format";
import { DATEN_FLAECHE_CLASS, DatenZeile, DetailKarte, KartenKnopf, ZEILEN_CLASS } from "./haus-detail-ui";
import { VerlaufKarteSkeleton } from "./haus-verlauf-bausteine";
import { KautionKarte } from "./kaution-karte";
import { mieterZuordnen } from "./mieter-zuordnen";
import { MieteAendernDialog, VertragsdatenDialog } from "./mietvertrag-dialoge";
import { MehrereVertraege } from "./mietvertrag-liste";
import { PersonZeile } from "./person-zeile";
import { hausPfad, vertragPfad, wohnungPfad } from "./pfade";
import { VertragsStandPille } from "./vertrags-stand";

/** Zeitleiste: am Handy von oben nach unten, sonst nebeneinander (lange Verläufe scrollen). Kommendes steht blasser. */
function Verlauf({ vertrag, heute }: { vertrag: HausVertrag; heute: string }) {
  const ereignisse = vertragsVerlauf(vertrag, heute);
  const jetzt = ereignisse.findIndex((e) => e.heute);
  return (
    <DetailKarte titel="Verlauf" icon={<History aria-hidden="true" />} aktion={<VertragsStandPille stand={vertrag.stand} />}>
      <ol className={cn(DATEN_FLAECHE_CLASS, "flex flex-col px-4 py-4 sm:flex-row sm:overflow-x-auto")}>
        {ereignisse.map((e, i) => (
          <li
            key={`${e.datum}-${e.titel}`}
            className={cn(
              "relative flex min-w-0 flex-col pb-5 pl-6 last:pb-0 sm:min-w-36 sm:flex-1 sm:pt-6 sm:pr-4 sm:pb-0 sm:pl-0",
              // Linie zum nächsten Punkt
              "before:absolute before:top-3 before:bottom-[-0.25rem] before:left-[5px] before:w-px before:bg-border last:before:hidden",
              "sm:before:top-[5px] sm:before:right-1 sm:before:bottom-auto sm:before:left-4 sm:before:h-px sm:before:w-auto",
              i > jetzt && "text-muted-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1 left-0 size-[11px] rounded-full sm:top-0",
                e.heute ? "bg-amber-400 ring-4 ring-amber-400/25" : i > jetzt ? "border-2 border-muted-foreground/50 bg-surface-container" : "bg-primary",
              )}
            />
            <span className="text-sm font-medium">{e.titel}</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {datum(e.datum)}
              {e.miete !== undefined && ` · ${euro(e.miete)}`}
            </span>
          </li>
        ))}
      </ol>
    </DetailKarte>
  );
}

/** Mieter des Vertrags; wer in der Wohnung lebt, aber keinen Vertrag hat, lässt sich hier zuordnen. */
function MieterKarte({ vertrag, ohneVertrag, heute, darfZuordnen }: { vertrag: HausVertrag; ohneVertrag: HausDetailMieter[]; heute: string; darfZuordnen: boolean }) {
  const router = useRouter();
  const [laeuft, setLaeuft] = useState<string | null>(null);
  // Wer noch dazugehört, steht zuerst
  const heutige = mieterAm(vertrag, heute);
  const frueher = vertrag.mieter.filter((m) => m.bis !== null && m.bis < heute);

  const zuordnen = async (mieter: HausDetailMieter) => {
    setLaeuft(mieter.id);
    const [fehler] = await mieterZuordnen(vertrag, [mieter]);
    setLaeuft(null);
    if (fehler) toast({ title: "Fehler", description: fehler, variant: "destructive" });
    else toast({ title: "Erfolg", description: `${mieter.name} gehört jetzt zum Vertrag.`, variant: "success" });
    router.refresh();
  };

  return (
    <DetailKarte titel={vertrag.mieter.length > 1 ? `Mieter (${vertrag.mieter.length})` : "Mieter"} icon={<Users aria-hidden="true" />}>
      {vertrag.mieter.length > 0 ? (
        <ul className={ZEILEN_CLASS}>
          {[...heutige, ...frueher].map((m) => (
            <PersonZeile key={m.id} name={m.name} zusatz={m.bis ? `${datum(m.seit)} bis ${datum(m.bis)}` : `seit ${datum(m.seit)}`} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Diesem Vertrag ist kein Mieter zugeordnet.</p>
      )}
      {ohneVertrag.length > 0 && vertrag.stand.art !== "beendet" && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">In der Wohnung, aber ohne Vertrag</h3>
          <ul className={ZEILEN_CLASS}>
            {ohneVertrag.map((m) => (
              <PersonZeile key={m.id} name={m.name} zusatz={m.einzug ? `seit ${datum(m.einzug)}` : "ohne Einzugsdatum"}>
                {darfZuordnen && (
                  <Button variant="outline" size="sm" className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-full" disabled={laeuft !== null} onClick={() => void zuordnen(m)}>
                    {laeuft === m.id ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <UserPlus className="size-4" aria-hidden="true" />}
                    Zuordnen
                    <span className="sr-only">: {m.name}</span>
                  </Button>
                )}
              </PersonZeile>
            ))}
          </ul>
        </div>
      )}
    </DetailKarte>
  );
}

function MieteKarte({ vertrag, wohnungsmiete, heute, onAendern }: { vertrag: HausVertrag; wohnungsmiete: number; heute: string; onAendern?: () => void }) {
  const aktuell = vertrag.mieten.find((m) => m.gueltigAb <= heute);
  return (
    <DetailKarte
      titel="Miete"
      icon={<Euro aria-hidden="true" />}
      aktion={
        onAendern && (
          <KartenKnopf icon={<Pencil aria-hidden="true" />} onClick={onAendern}>
            Miete ändern
          </KartenKnopf>
        )
      }
    >
      {vertrag.mieten.length === 0 ? (
        <p className="text-sm text-muted-foreground">Im Vertrag ist keine Miete erfasst. Es gilt die Miete der Wohnung ({euro(wohnungsmiete)}).</p>
      ) : (
        <ol className={ZEILEN_CLASS} aria-label="Mieten, neueste zuerst">
          {vertrag.mieten.map((m) => (
            <li key={m.gueltigAb} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold tabular-nums">{euro(m.betrag)}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  ab {datum(m.gueltigAb)}
                  {m.grund && ` · ${m.grund}`}
                </span>
              </span>
              {m === aktuell && (
                <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">aktuell</span>
              )}
              {m.gueltigAb > heute && <span className="shrink-0 rounded-full bg-surface-outer px-2 py-0.5 text-xs font-medium text-muted-foreground">geplant</span>}
            </li>
          ))}
        </ol>
      )}
    </DetailKarte>
  );
}

function LaufzeitKarte({ vertrag, onBearbeiten }: { vertrag: HausVertrag; onBearbeiten?: () => void }) {
  const { kuendigungEingang, kuendigungZum } = vertrag;
  return (
    <DetailKarte
      titel="Laufzeit"
      icon={<CalendarDays aria-hidden="true" />}
      aktion={
        onBearbeiten && (
          <KartenKnopf icon={<Pencil aria-hidden="true" />} onClick={onBearbeiten}>
            Bearbeiten
          </KartenKnopf>
        )
      }
    >
      <dl className={cn(ZEILEN_CLASS, "py-1")}>
        <DatenZeile label="Vertragsbeginn">{datum(vertrag.beginn)}</DatenZeile>
        <DatenZeile label="Befristet bis">{vertrag.befristetBis ? datum(vertrag.befristetBis) : "unbefristet"}</DatenZeile>
        <DatenZeile label="Kündigung">
          {kuendigungZum ? `zum ${datum(kuendigungZum)}` : kuendigungEingang ? `eingegangen am ${datum(kuendigungEingang)}` : "keine"}
        </DatenZeile>
        <DatenZeile label="Vertragsende">{vertrag.ende ? datum(vertrag.ende) : "offen"}</DatenZeile>
        {vertrag.flaeche !== null && <DatenZeile label="Vertragsfläche">{qm(vertrag.flaeche)}</DatenZeile>}
      </dl>
    </DetailKarte>
  );
}

function DokumentKarte({ vertrag, ueber, darfBearbeiten }: { vertrag: HausVertrag; ueber: string | undefined; darfBearbeiten: boolean }) {
  const router = useRouter();
  return (
    <DetailKarte titel="Dokument" icon={<FileText aria-hidden="true" />}>
      {ueber ? (
        <VertragsdokumentSection
          mieterId={ueber}
          vertragDokumentId={vertrag.dokumentId}
          onGeaendert={() => router.refresh()}
          eingebettet
          nurLesen={!darfBearbeiten}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{vertrag.dokumentId ? "Ein Dokument ist verknüpft." : "Kein Vertragsdokument verknüpft."}</p>
      )}
    </DetailKarte>
  );
}

/** Kaution des Vertrags, erst mit dem Feature-Flag der Kautionen. */
function VertragsKaution(props: React.ComponentProps<typeof KautionKarte>) {
  if (!useKautionenSichtbar(true)) return null;
  return (
    <Suspense fallback={<VerlaufKarteSkeleton className="min-h-32" />}>
      <KautionKarte {...props} />
    </Suspense>
  );
}

/** /haeuser/[id]/wohnungen/[wohnungId]/vertrag/[vertragId]: ein Mietvertrag mit Verlauf, Mietern, Miete, Laufzeit und Dokument. */
export function MietvertragDetail({
  haus,
  wohnung,
  vertrag,
  fruehere,
  heute,
  darfBearbeiten,
  kautionen,
  darfKautionAnlegen,
}: {
  haus: Pick<HausDetailHaus, "id" | "name">;
  wohnung: HausDetailWohnung;
  vertrag: HausVertrag;
  /** Andere beendete Verträge der Wohnung, neueste zuerst. */
  fruehere: HausVertrag[];
  heute: string;
  darfBearbeiten: boolean;
  /** null ohne Leserecht, dann fehlt die Karte. */
  kautionen: Promise<BereichErgebnis<HausKaution[]>> | null;
  darfKautionAnlegen: boolean;
}) {
  const [dialog, setDialog] = useState<"miete" | "vertragsdaten" | null>(null);
  // Der Einstieg ist ohne das Flag ausgeblendet, die Adresse führt dann zur Wohnung zurück
  const { isAllowed } = useFeatureFlagRedirect(MIETVERHAELTNIS_FLAG_KEY, wohnungPfad(haus.id, wohnung.id));
  const hydriert = useHydrated();
  if (!isAllowed || !hydriert) return null;

  // Alle Änderungen laufen über einen Mieter des Vertrags; sind alle in andere Verträge gewechselt, bleibt er zum Lesen
  const ueber = vertrag.mieter.find((m) => m.zugeordnet)?.id;
  const schreibbar = darfBearbeiten && ueber !== undefined;
  const gekuendigt = vertrag.stand.art === "endet" || vertrag.stand.art === "beendet";
  const schliessen = () => setDialog(null);

  return (
    <>
      <ObjektePageBar
        breadcrumbs={[
          { label: "Objekte" },
          { label: "Häuser", href: "/haeuser" },
          { label: haus.name, href: hausPfad(haus.id) },
          { label: wohnung.name, href: wohnungPfad(haus.id, wohnung.id) },
          { label: "Mietvertrag" },
        ]}
        actions={
          schreibbar &&
          !gekuendigt && (
            <Button variant="outline" size="sm" className="h-8 cursor-pointer gap-1.5 rounded-full" onClick={() => setDialog("vertragsdaten")}>
              <CalendarX className="size-4" aria-hidden="true" />
              <span className="max-sm:sr-only">Kündigung erfassen</span>
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:px-6 sm:pb-6">
        <Verlauf vertrag={vertrag} heute={heute} />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <MieterKarte vertrag={vertrag} ohneVertrag={wohnung.aktuelleMieter.filter((m) => !m.mietverhaeltnisId)} heute={heute} darfZuordnen={darfBearbeiten} />
            <DokumentKarte vertrag={vertrag} ueber={ueber} darfBearbeiten={darfBearbeiten} />
            {kautionen && <VertragsKaution hausId={haus.id} wohnung={wohnung} vertragId={vertrag.id} kautionen={kautionen} darfAnlegen={darfKautionAnlegen} />}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <MieteKarte vertrag={vertrag} wohnungsmiete={wohnung.miete} heute={heute} onAendern={schreibbar ? () => setDialog("miete") : undefined} />
            <LaufzeitKarte vertrag={vertrag} onBearbeiten={schreibbar ? () => setDialog("vertragsdaten") : undefined} />
          </div>
        </div>
        {fruehere.length > 0 && (
          <DetailKarte titel={`Frühere Verträge (${fruehere.length})`} icon={<History aria-hidden="true" />}>
            <MehrereVertraege vertraege={fruehere} pfad={(id) => vertragPfad(haus.id, wohnung.id, id)} label="Frühere Verträge der Wohnung" />
          </DetailKarte>
        )}
      </div>

      {dialog === "miete" && ueber && <MieteAendernDialog mieterId={ueber} onClose={schliessen} />}
      {dialog === "vertragsdaten" && ueber && <VertragsdatenDialog mieterId={ueber} onClose={schliessen} />}
    </>
  );
}
