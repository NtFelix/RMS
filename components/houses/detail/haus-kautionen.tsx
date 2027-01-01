"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleCheck } from "lucide-react";
import { KautionStatusBadge } from "@/components/kaution/kaution-status-badge";
import { Button } from "@/components/ui/button";
import { useFeatureFlagRedirect } from "@/hooks/use-feature-flag-redirect";
import { useHydrated } from "@/hooks/use-hydrated";
import { useKautionFlag } from "@/hooks/use-kaution-flag";
import { kautionenKennzahlen, kautionenZuErledigen, offenerBetrag, type HausKaution, type MieterOhneKaution } from "@/lib/haus-kautionen";
import { KAUTION_ART_LABELS, KAUTION_FRIST_STUFE_LABELS, kautionHatKonto } from "@/lib/kautionen-constants";
import { KAUTION_FLAG_KEY } from "@/lib/kautionen-flag";
import type { BereichErgebnis } from "@/lib/server/haus-bereiche";
import { cn } from "@/lib/utils";
import { datum, euro } from "./format";
import { BereichFehler, BereichSeite } from "./haus-bereich-seite";
import { DATEN_FLAECHE_CLASS, DetailKarte, ZEILEN_CLASS } from "./haus-detail-ui";
import { KautionAnlegenDialog, KautionBuchungDialog } from "./kaution-dialoge";
import { hausPfad, kautionPfad } from "./pfade";
import { PersonZeile } from "./person-zeile";

const anzahlText = (anzahl: number, zusatz = "") => `${anzahl} ${anzahl === 1 ? "Kaution" : "Kautionen"}${zusatz}`;

function Kennzahl({ titel, betrag, zusatz }: { titel: string; betrag: number; zusatz: string }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-3xl bg-surface-outer px-5 py-3.5 sm:grid-cols-1 sm:gap-y-1.5 sm:rounded-[40px] sm:p-5">
      <h2 className="text-sm font-medium text-muted-foreground">{titel}</h2>
      <p className="text-2xl font-semibold tabular-nums tracking-tight max-sm:row-span-2 max-sm:text-xl">{euro(betrag)}</p>
      <p className="text-xs text-muted-foreground">{zusatz}</p>
    </section>
  );
}

/** „2. OG rechts, ausgezogen am 30.11.2026“ und was sonst für den nächsten Schritt zählt. */
function aufgabenText(k: HausKaution, { fristen, abrechnung }: { fristen: boolean; abrechnung: boolean }): string {
  const teile = [k.wohnung?.name];
  if (k.zustand === "in_rueckzahlung") {
    teile.push(k.istAktuell ? `ausgezogen am ${datum(k.mietende)}` : `umgezogen, Mietende ${datum(k.mietende)}`);
    if (abrechnung && k.einbehaltSeit) teile.push(`einbehalten seit ${datum(k.einbehaltSeit)}`);
    else if (fristen && k.frist !== "keine") teile.push(KAUTION_FRIST_STUFE_LABELS[k.frist]);
  } else {
    teile.push(k.eingezahlt > 0 ? `${euro(k.eingezahlt)} von ${euro(k.sollBetrag)} eingegangen` : "noch nichts eingegangen");
  }
  return teile.filter(Boolean).join(", ");
}

const AKTION_CLASS = "h-8 shrink-0 cursor-pointer rounded-full";

function ZuErledigen({ hausId, kautionen, darfBuchen, onZahlung }: { hausId: string; kautionen: HausKaution[]; darfBuchen: boolean; onZahlung: (k: HausKaution) => void }) {
  const { funktionen } = useKautionFlag();
  if (kautionen.length === 0) {
    return (
      <DetailKarte titel="Zu erledigen">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          Alle erfassten Kautionen sind vollständig eingegangen, keine ist abzurechnen.
        </p>
      </DetailKarte>
    );
  }
  return (
    <DetailKarte titel={`Zu erledigen (${kautionen.length})`}>
      <ul className={ZEILEN_CLASS}>
        {kautionen.map((k) => {
          const abrechnen = k.zustand === "in_rueckzahlung";
          return (
            <PersonZeile key={k.kautionId} name={k.mieterName} zusatz={aufgabenText(k, funktionen)} umbrechen>
              <span className="flex shrink-0 items-center justify-between gap-4 max-sm:pl-11">
                <span className="font-semibold tabular-nums">{euro(abrechnen ? k.kontostand : offenerBetrag(k))}</span>
                {abrechnen ? (
                  <Button variant="outline" size="sm" className={AKTION_CLASS} asChild>
                    <Link href={kautionPfad(hausId, k.kautionId)} scroll={false}>
                      Abrechnen<span className="sr-only">: {k.mieterName}</span>
                    </Link>
                  </Button>
                ) : (
                  darfBuchen && (
                    <Button variant="outline" size="sm" className={AKTION_CLASS} onClick={() => onZahlung(k)}>
                      Zahlung buchen<span className="sr-only">: {k.mieterName}</span>
                    </Button>
                  )
                )}
              </span>
            </PersonZeile>
          );
        })}
      </ul>
    </DetailKarte>
  );
}

/** Kautionen als Zeilen, die ihre Seite öffnen. Bürgschaften und Versicherungen haben kein Konto: dort steht die Summe. */
export function KautionZeilen({ hausId, kautionen, mitWohnung = true }: { hausId: string; kautionen: HausKaution[]; mitWohnung?: boolean }) {
  return (
    <ul className={cn(DATEN_FLAECHE_CLASS, "@container flex flex-col divide-y divide-border-subtle overflow-hidden")}>
      {kautionen.map((k) => {
        const mitKonto = kautionHatKonto(k.kautionsart);
        return (
          <li key={k.kautionId}>
            <Link
              href={kautionPfad(hausId, k.kautionId)}
              scroll={false}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 px-3.5 py-2.5 text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{k.mieterName}</span>
                <span className="truncate text-xs text-muted-foreground tabular-nums">
                  {[mitWohnung && k.wohnung?.name, KAUTION_ART_LABELS[k.kautionsart], k.mietende && `Mietende ${datum(k.mietende)}`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="flex items-center gap-4">
                <KautionStatusBadge zustand={k.zustand} className="@max-lg:hidden" />
                <span className="flex flex-col text-right @lg:min-w-28">
                  <span className="font-semibold tabular-nums">{euro(mitKonto ? k.kontostand : k.sollBetrag)}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{mitKonto ? `vereinbart ${euro(k.sollBetrag)}` : "kein Konto"}</span>
                </span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              {/* In schmalen Karten und am Handy in eigener Zeile */}
              <KautionStatusBadge zustand={k.zustand} className="col-span-full w-fit @lg:hidden" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Mieter ohne erfasste Kaution; ob eine vereinbart ist, weiß die App nicht, deshalb keine Aufgabe. */
export function OhneKautionZeilen({ ohne, darfAnlegen, mitWohnung = true }: { ohne: MieterOhneKaution[]; darfAnlegen: boolean; mitWohnung?: boolean }) {
  const [anlegen, setAnlegen] = useState<MieterOhneKaution | null>(null);
  return (
    <>
      <ul className={ZEILEN_CLASS} aria-label="Mieter ohne erfasste Kaution">
        {ohne.map((o) => (
          <PersonZeile key={o.mieterId} name={o.namen.join(", ")} zusatz={mitWohnung ? o.wohnung.name : "keine Kaution erfasst"}>
            {darfAnlegen && (
              <Button variant="outline" size="sm" className={AKTION_CLASS} onClick={() => setAnlegen(o)}>
                Anlegen<span className="sr-only">: Kaution für {o.namen.join(", ")}</span>
              </Button>
            )}
          </PersonZeile>
        ))}
      </ul>
      {anlegen && <KautionAnlegenDialog mieter={{ id: anlegen.mieterId, name: anlegen.namen[0] }} onClose={() => setAnlegen(null)} />}
    </>
  );
}

function Inhalt({ hausId, kautionen, ohne, darfErstellen }: { hausId: string; kautionen: HausKaution[]; ohne: MieterOhneKaution[]; darfErstellen: boolean }) {
  const router = useRouter();
  const [zahlung, setZahlung] = useState<HausKaution | null>(null);
  const { verwahrt, offen, abzurechnen } = kautionenKennzahlen(kautionen);
  return (
    <>
      {kautionen.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-4">
            <Kennzahl titel="Verwahrt" betrag={verwahrt.betrag} zusatz={anzahlText(verwahrt.anzahl, ", ohne Bürgschaften")} />
            <Kennzahl titel="Noch offen" betrag={offen.betrag} zusatz={anzahlText(offen.anzahl)} />
            <Kennzahl titel="Nach Auszug abzurechnen" betrag={abzurechnen.betrag} zusatz={anzahlText(abzurechnen.anzahl)} />
          </div>
          <ZuErledigen hausId={hausId} kautionen={kautionenZuErledigen(kautionen)} darfBuchen={darfErstellen} onZahlung={setZahlung} />
        </>
      )}
      <DetailKarte titel={kautionen.length > 0 ? `Alle Kautionen (${kautionen.length})` : "Kautionen"}>
        {kautionen.length > 0 ? (
          <KautionZeilen hausId={hausId} kautionen={kautionen} />
        ) : (
          <p className="text-sm text-muted-foreground">In diesem Haus ist noch keine Kaution erfasst.</p>
        )}
      </DetailKarte>
      {ohne.length > 0 && (
        <DetailKarte titel={`Keine Kaution erfasst (${ohne.length})`}>
          <OhneKautionZeilen ohne={ohne} darfAnlegen={darfErstellen} />
        </DetailKarte>
      )}
      {zahlung && (
        <KautionBuchungDialog
          kaution={zahlung}
          art="einzahlung"
          onClose={() => setZahlung(null)}
          onGebucht={() => {
            setZahlung(null);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

/** /haeuser/[id]/kautionen: Kautionen aller Wohnungen des Hauses, auch ausgezogener Mieter. */
export function HausKautionenBereich({
  haus,
  ergebnis,
  ohne,
  darfErstellen,
}: {
  haus: { id: string; name: string };
  ergebnis: BereichErgebnis<HausKaution[]>;
  ohne: MieterOhneKaution[];
  darfErstellen: boolean;
}) {
  // Der Reiter ist ohne das Flag ausgeblendet, die Adresse führt dann zum Haus zurück
  const { isAllowed } = useFeatureFlagRedirect(KAUTION_FLAG_KEY, hausPfad(haus.id));
  const hydriert = useHydrated();
  if (!isAllowed || !hydriert) return null;
  return (
    <BereichSeite haus={haus} titel="Kautionen">
      {ergebnis.status === "ok" ? (
        <Inhalt hausId={haus.id} kautionen={ergebnis.daten} ohne={ohne} darfErstellen={darfErstellen} />
      ) : (
        <BereichFehler titel="Kautionen" />
      )}
    </BereichSeite>
  );
}
