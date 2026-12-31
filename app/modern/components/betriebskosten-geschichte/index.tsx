"use client"

import { useEffect, useRef, useState } from "react"
import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import { mitfahren } from "../pixel-geschichte/mitfahren"
import { FLIESSTEXT, UEBERSCHRIFT, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import styles from "./betriebskosten-geschichte.module.css"
import { HAEUSER, JAHRE, MUELL, STAND, STATIONEN, UMLAGEN, VERTIPPT, WOHNUNGEN, euro, prozent, zaehler } from "./daten"

/** Zeitversatz der drei Rechnungen auf dem Laufband in Sekunden */
const RECHNUNGEN = [0, -4.7, -9.3]
/** Betrag, bei dem eine Glasröhre voll ist */
const ROEHRE_VOLL = 450
const TEUERSTES_JAHR = Math.max(...HAEUSER.flatMap((haus) => haus.kosten))
const kubik = (wert: number) => `${wert.toLocaleString("de-DE")}\u00a0m³`

function Fabrik({ gewaehlt, onWahl }: { gewaehlt: number; onWahl: (station: number) => void }) {
  return (
    <div className={styles.szene}>
      <div className={styles.halle} style={{ "--x": STATIONEN[gewaehlt].x } as Vars} aria-hidden="true">
        {RECHNUNGEN.map((versatz) => (
          <span key={versatz} className={styles.rechnung} style={{ animationDelay: `${versatz}s` }} />
        ))}
        <span className={styles.brief} />
      </div>
      <div role="group" aria-label="Station der Fabrik wählen" className={styles.stationen}>
        {STATIONEN.map(({ name, x }, i) => (
          <button key={name} type="button" className={styles.station} style={{ "--x": x } as Vars} aria-pressed={i === gewaehlt} onClick={() => onWahl(i)}>
            <span>{i + 1}</span> {name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Rohr zwischen zwei Räumen. Die Rechnung darin fährt mit, solange es auf Höhe des Lesers liegt, wie die Kapsel bei den Finanzen. */
function Rohr() {
  const blatt = useRef<HTMLSpanElement>(null)
  useEffect(() => mitfahren((_, nachlauf) => blatt.current?.style.setProperty("--nachlauf", `${nachlauf.toFixed(1)}px`)), [])
  return (
    <div aria-hidden="true" className={styles.rohr}>
      <span className={styles.bahn}>
        <span ref={blatt} className={styles.blatt} />
      </span>
    </div>
  )
}

function StationImDetail({ nr }: { nr: number }) {
  const { titel, text, zeilen } = STATIONEN[nr]
  return (
    <section className={styles.raum}>
      <div className={cn(styles.innen, "grid items-center gap-x-18 gap-y-10 min-[901px]:grid-cols-[5fr_6fr]")} aria-live="polite" aria-atomic="true">
        <div className="flex flex-col gap-5">
          <h2 className={cn(UEBERSCHRIFT, "min-[901px]:min-h-[3.15em]")}>{titel}</h2>
          <p className={cn(FLIESSTEXT, "min-h-[6.5em] text-pretty text-(--schrift-leise)")}>{text}</p>
          <p className="text-[15px] text-(--schrift-leise)">Schritt {nr + 1} von {STATIONEN.length}. Die Stationen oben lassen sich anklicken.</p>
        </div>
        <ul className={cn(styles.karte, "min-w-0")}>
          {zeilen.map(({ name, zusatz, wert }) => (
            <li key={name} className="flex items-center justify-between gap-4 border-b-2 border-(--linie) py-3.5 last:border-0">
              <span className="min-w-0 font-semibold md:text-lg">
                {name}
                <span className="block text-[15px] font-medium text-(--leise)">{zusatz}</span>
              </span>
              <strong className="whitespace-nowrap tabular-nums md:text-lg">{wert}</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Schluesselwerk() {
  const [gewaehlt, setGewaehlt] = useState(0)
  const { regel, betrag, grund } = UMLAGEN[gewaehlt]
  return (
    <section className={styles.raum}>
      <div className={cn(styles.innen, "flex flex-col gap-7")}>
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Ein Hebel, und die Müllrechnung verteilt sich neu</h2>
        <p className={cn(FLIESSTEXT, "text-(--schrift-leise)")}>{euro(MUELL)} für das ganze Haus. Probieren Sie aus, was die Schlüssel aus demselben Betrag machen.</p>
        <div role="group" aria-label="Umlageschlüssel wählen" className="flex flex-wrap gap-2">
          {UMLAGEN.map(({ schluessel }, i) => (
            <button key={schluessel} type="button" className={styles.hebel} aria-pressed={i === gewaehlt} onClick={() => setGewaehlt(i)}>
              {schluessel}
            </button>
          ))}
        </div>
        <ul className={styles.roehren}>
          {WOHNUNGEN.map((w) => (
            <li key={w.name} className="flex flex-col items-center gap-2.5 text-center text-[15px] leading-snug">
              <strong className="text-base text-[#ffdc93] tabular-nums md:text-[19px]">{euro(betrag(w), 2)}</strong>
              <span aria-hidden="true" className={styles.glas}>
                <span className={styles.fuellung} style={{ height: `${((betrag(w) / ROEHRE_VOLL) * 100).toFixed(1)}%` }} />
              </span>
              <span>
                {w.name}
                <span className="block text-[#cad4dc]">{grund(w)}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className={cn(FLIESSTEXT, "text-(--schrift-leise)")} aria-live="polite">{regel}</p>
      </div>
    </section>
  )
}

function Pruefstand() {
  const [korrigiert, setKorrigiert] = useState(false)
  const ablesungen = zaehler(korrigiert)
  const { wohnung, letzter, abweichung, auffaellig } = ablesungen[VERTIPPT]
  return (
    <section className={styles.raum}>
      <div className={cn(styles.innen, "flex flex-col gap-7")}>
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Am Prüfstand bleibt hängen, was nicht stimmt</h2>
        <p className={cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")}>
          Weicht ein eingetragener Verbrauch um mehr als die Hälfte von der letzten Ablesung ab, warnt Mietevo vor dem Speichern.
        </p>
        <div className={styles.karte}>
          <table className="w-full border-collapse tabular-nums max-md:text-sm max-[359px]:text-xs [&_td]:py-3 [&_td]:pl-3 max-[359px]:[&_td]:pl-1.5 [&_th]:py-3 [&_tr]:border-b-2 [&_tr]:border-(--linie)">
            <caption className="sr-only">Verbrauch der Wasserzähler im Vergleich zur letzten Ablesung</caption>
            <thead className="text-[15px] text-(--leise) max-md:text-sm max-[359px]:text-xs [&_th]:font-semibold [&_th+th]:pl-3 max-[359px]:[&_th+th]:pl-1.5">
              <tr>
                <th scope="col" className="text-left">Wasserzähler</th>
                <th scope="col" className="text-right max-md:hidden">Letzte Ablesung</th>
                <th scope="col" className="text-right">Neu</th>
                <td className="w-[28%] max-md:hidden" />
                <th scope="col" className="text-right">Abweichung</th>
              </tr>
            </thead>
            <tbody>
              {ablesungen.map((z) => (
                <tr key={z.wohnung}>
                  <th scope="row" className="text-left font-semibold">{z.wohnung}</th>
                  <td className="whitespace-nowrap text-right max-md:hidden">{kubik(z.letzter)}</td>
                  <td className="whitespace-nowrap text-right">{kubik(z.neuer)}</td>
                  <td className="max-md:hidden" aria-hidden="true">
                    <span className={styles.balken}>
                      <span data-auffaellig={z.auffaellig} style={{ width: `${(z.neuer / 1.6).toFixed(0)}%` }} />
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <span className={cn(z.auffaellig && "bg-[#ffdc93] px-2 py-0.5 font-bold text-(--licht-text)")}>{prozent(z.abweichung)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 pt-6">
            <p className="flex-[1_1_280px] md:min-h-[3em] md:text-[17px]" aria-live="polite" aria-atomic="true">
              <strong>{wohnung}:</strong>{" "}
              {auffaellig
                ? `Stand ${kubik(STAND.vertippt)} eingetragen, der Verbrauch ist ${prozent(abweichung).slice(1)} höher als bei der letzten Ablesung (${kubik(letzter)}). Vielleicht ein Zahlendreher?`
                : `Stand ${kubik(STAND.richtig)}. Alle Zähler liegen im üblichen Rahmen.`}
            </p>
            <button type="button" className={cn(styles.hebel, styles.aufKarte)} onClick={() => setKorrigiert(!korrigiert)}>
              {korrigiert ? `Zurück auf ${kubik(STAND.vertippt)}` : `Auf ${kubik(STAND.richtig)} korrigieren`}
            </button>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className={cn(styles.bild, styles.pruefstand)}>
        <span className={styles.warnlampe} data-an={auffaellig} />
      </div>
    </section>
  )
}

function Haeuservergleich() {
  return (
    <section className={styles.raum}>
      <div className={cn(styles.innen, "flex flex-col gap-11")}>
        <div className="flex flex-col gap-5">
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Mehrere Häuser laufen über dasselbe Band</h2>
          <p className={cn(FLIESSTEXT, "text-(--schrift-leise)")}>Mietevo zeigt die Kosten je Haus und Jahr nebeneinander. So fällt auf, welches Haus teurer wird.</p>
        </div>
        <div className="grid gap-x-12 gap-y-10 min-[901px]:grid-cols-3">
          {HAEUSER.map(({ name, kosten }) => (
            <div key={name}>
              <ol aria-label={name} className={styles.saeulen}>
                {kosten.map((betrag, i) => (
                  <li key={JAHRE[i]}>
                    <span className={cn(styles.jahr, "text-(--schrift-leise)")}>{JAHRE[i]}</span>
                    <span className="font-semibold tabular-nums">{euro(betrag)}</span>
                    <span aria-hidden="true" className={styles.saeule} style={{ height: `${((betrag / TEUERSTES_JAHR) * 132).toFixed(0)}px` }} />
                  </li>
                ))}
              </ol>
              <h3 className="mt-3.5 text-[clamp(1.5rem,2.2vw,1.875rem)] font-bold leading-tight tracking-[-0.02em]">{name}</h3>
              <p className="mt-1.5 text-[15px] text-(--schrift-leise)">{prozent(kosten[2] / kosten[1] - 1, 1)} zum Vorjahr</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-(--schrift-leise)">Alle Zahlen auf dieser Seite sind Beispieldaten.</p>
      </div>
    </section>
  )
}

/**
 * Funktionsseite "Betriebskosten" als Fabrik: Rechnungen laufen über das Band durch vier Stationen und fallen darunter von
 * Raum zu Raum, bis in jedem Briefkasten des Hauses eine Abrechnung steckt.
 */
export default function BetriebskostenGeschichte() {
  const [station, setStation] = useState(0)
  return (
    <div className={cn(basis.welt, styles.welt, "text-(--schrift)")}>
      <div className="bg-(--himmel)">
        <Kopf titel="Vorne Rechnungen rein, hinten Abrechnungen raus." beispiel>
          Mietevo sammelt Ihre Nebenkosten, prüft die Zählerstände, verteilt alles nach Schlüssel und druckt für jeden Mieter eine Betriebskostenabrechnung.
        </Kopf>
        <Fabrik gewaehlt={station} onWahl={setStation} />
      </div>
      <div className={styles.untergrund}>
        <Rohr />
        <StationImDetail nr={station} />
        <Rohr />
        <Schluesselwerk />
        <Rohr />
        <Pruefstand />
        <Rohr />
        <Haeuservergleich />
        <Rohr />
        <section className={styles.raum}>
          <div className={cn(styles.innen, "flex flex-col items-center gap-5 text-center")}>
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Und am Ende steckt in jedem Fach ein Umschlag</h2>
            <p className={cn(FLIESSTEXT, "text-balance text-(--schrift-leise)")}>
              Für jeden Mieter eine fertige Betriebskostenabrechnung. Laden Sie sie einzeln als PDF oder alle zusammen als ZIP herunter. {PREVIEW_PHASE_COPY.unitsNote}
            </p>
            <Aufrufe beispiel className="mt-2 justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
          </div>
          <div aria-hidden="true" className={cn(styles.bild, styles.briefkaesten)} />
        </section>
      </div>
    </div>
  )
}
