"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Home, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BereichErgebnis, HausBuchung, HausFinanzen, HausFinanzverlauf } from "@/lib/server/haus-bereiche";
import { cn } from "@/lib/utils";
import { datum, euro, monatKurz, monatLang } from "./format";
import { BereichFehler, BereichSeite } from "./haus-bereich-seite";
import { bereichPfad } from "./haus-bereiche";
import { DATEN_FLAECHE_CLASS, DetailKarte, type Einstieg } from "./haus-detail-ui";
import { VerlaufHinweis, VerlaufKarte } from "./haus-verlauf-bausteine";
import { FinanzenDiagramm } from "./haus-verlauf-diagramme-lazy";
import { useAktiverIndex } from "./use-aktiver-index";
import { AUSGABEN_FARBE, EINNAHMEN_FARBE, PUNKT_CLASS, punktStil } from "./verbrauch-farben";

const SCHRITT = 25;
const summe = (werte: number[]) => werte.reduce((gesamt, wert) => gesamt + wert, 0);

/** Wirkung auf den Überschuss: eine negative Ausgabe (z. B. eine Erstattung) erhöht ihn, wie in der Summe. */
const geldfluss = (b: HausBuchung) => (b.einnahme ? b.betrag : -b.betrag);

/** Einnahmen und Ausgaben je Monat mit dem Überschuss im Kopf; auf der Übersicht mit `einstieg`. */
export function VerlaufFinanzen({
  daten,
  einstieg,
  fuss,
  objekt = "dieses Haus",
  className = "min-h-80",
}: {
  daten: HausFinanzverlauf;
  einstieg?: Einstieg;
  fuss?: React.ReactNode;
  /** Wofür gebucht wird, im Hinweis ohne Buchungen. */
  objekt?: "dieses Haus" | "diese Wohnung";
  className?: string;
}) {
  const { aktiv, handlers } = useAktiverIndex();
  const { monate, einnahmen, ausgaben } = daten;
  const ein = aktiv === null ? summe(einnahmen) : einnahmen[aktiv];
  const aus = aktiv === null ? summe(ausgaben) : ausgaben[aktiv];

  return (
    <VerlaufKarte
      titel={aktiv === null ? "Überschuss der letzten 12 Monate" : `Überschuss im ${monatLang(monate[aktiv])}`}
      wert={euro(ein - aus)}
      zusatz={null}
      auswahl={
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {[
            { label: "Einnahmen", wert: ein, farbe: EINNAHMEN_FARBE },
            { label: "Ausgaben", wert: aus, farbe: AUSGABEN_FARBE },
          ].map((e) => (
            <li key={e.label} className="flex items-center gap-1.5">
              <span className={PUNKT_CLASS} style={punktStil(e.farbe)} aria-hidden="true" />
              <span className="text-muted-foreground">{e.label}</span>
              <span className="font-semibold tabular-nums">{euro(e.wert)}</span>
            </li>
          ))}
        </ul>
      }
      chart={
        daten.hatBuchungen ? (
          <FinanzenDiagramm
            punkte={monate.map((m, i) => ({ monat: monatKurz(m), einnahmen: einnahmen[i], ausgaben: ausgaben[i] }))}
            handlers={handlers}
          />
        ) : (
          <VerlaufHinweis>In den letzten 12 Monaten ist für {objekt} nichts gebucht.</VerlaufHinweis>
        )
      }
      tabellenTitel="Einnahmen und Ausgaben je Monat"
      tabelle={
        <>
          <thead>
            <tr>
              <th scope="col">Monat</th>
              <th scope="col">Einnahmen</th>
              <th scope="col">Ausgaben</th>
            </tr>
          </thead>
          <tbody>
            {monate.map((m, i) => (
              <tr key={m.schluessel}>
                <th scope="row">{monatLang(m)}</th>
                <td>{euro(einnahmen[i])}</td>
                <td>{euro(ausgaben[i])}</td>
              </tr>
            ))}
          </tbody>
        </>
      }
      einstieg={einstieg}
      fuss={fuss}
      className={className}
    />
  );
}

/** Buchungen als Zeilen: Wirkung auf den Überschuss links als Pfeil, rechts als Betrag. */
export function BuchungZeilen({ buchungen, mitWohnung = true }: { buchungen: HausBuchung[]; mitWohnung?: boolean }) {
  return (
    <ul className={cn(DATEN_FLAECHE_CLASS, "flex flex-col divide-y divide-border-subtle px-3.5")}>
      {buchungen.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-3">
            {geldfluss(b) >= 0 ? (
              <ArrowDownLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            ) : (
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{b.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {[datum(b.datum), mitWohnung && b.wohnung].filter(Boolean).join(" · ")}
              </span>
            </span>
          </span>
          <span className="shrink-0 font-semibold tabular-nums">
            <span className="sr-only">{b.einnahme ? "Einnahme" : "Ausgabe"}</span> {geldfluss(b) >= 0 ? "+" : "−"}
            {euro(Math.abs(b.betrag))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Buchungen({ buchungen, gefiltert }: { buchungen: HausBuchung[]; gefiltert: boolean }) {
  const [anzahl, setAnzahl] = useState(SCHRITT);
  const rest = buchungen.length - anzahl;
  return (
    <DetailKarte titel={`Buchungen (${buchungen.length})`}>
      {buchungen.length > 0 && <BuchungZeilen buchungen={buchungen.slice(0, anzahl)} mitWohnung={!gefiltert} />}
      {rest > 0 && (
        <Button variant="ghost" size="sm" className="cursor-pointer self-center rounded-full" onClick={() => setAnzahl((n) => n + SCHRITT)}>
          Weitere {Math.min(rest, SCHRITT)} anzeigen
        </Button>
      )}
      {!gefiltert && (
      <p className="text-xs text-muted-foreground">
        Es zählen nur Buchungen, die einer Wohnung dieses Hauses zugeordnet sind. Buchungen ohne Wohnung stehen unter Finanzen.
      </p>
      )}
    </DetailKarte>
  );
}

/** /haeuser/[id]/finanzen: Einnahmen und Ausgaben der Wohnungen des Hauses, letzte 12 Monate; mit ?wohnung= nur die einer Wohnung. */
export function HausFinanzenBereich({
  haus,
  wohnung,
  ergebnis,
}: {
  haus: { id: string; name: string };
  /** Gesetzt, wenn der Bereich auf eine Wohnung gefiltert ist. */
  wohnung?: { id: string; name: string };
  ergebnis: BereichErgebnis<HausFinanzen>;
}) {
  return (
    <BereichSeite haus={haus} titel="Finanzen" modul={{ href: "/finanzen", label: "Alle Finanzen" }}>
      {wohnung && (
        <Link
          href={bereichPfad(haus.id, "finanzen")}
          scroll={false}
          className="flex min-h-9 max-w-full items-center gap-2 self-start rounded-full bg-surface-outer px-3.5 text-sm font-medium transition-colors hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
        >
          <Home aria-hidden="true" />
          <span className="truncate">Nur {wohnung.name}</span>
          <X aria-hidden="true" />
          <span className="sr-only">Filter entfernen</span>
        </Link>
      )}
      {ergebnis.status === "ok" ? (
        <>
          <VerlaufFinanzen daten={ergebnis.daten} objekt={wohnung ? "diese Wohnung" : "dieses Haus"} />
          <Buchungen key={wohnung?.id} buchungen={ergebnis.daten.buchungen} gefiltert={!!wohnung} />
        </>
      ) : (
        <BereichFehler titel="Finanzen" />
      )}
    </BereichSeite>
  );
}
