"use client"

import { useEffect, useRef, useState } from "react"
import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import { mitfahren } from "../pixel-geschichte/mitfahren"
import { FLIESSTEXT, UEBERSCHRIFT, begrenzt, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import { EIGENES_HAUS, HAEUSER, WOHNUNGEN, ZAEHLER, belegung, euro, leerstand, quadratmeterpreis, wechsle, type Haus, type Umzug, type Wohnung } from "./daten"
import styles from "./wohnungs-geschichte.module.css"

/** Kabine auf Höhe des Lesers. Das macht der Browser selbst (sticky), aus mitfahren.ts kommt nur das weiche Nachhängen. */
function Aufzug() {
  const kabine = useRef<HTMLDivElement>(null)
  useEffect(() => mitfahren((_, nachlauf) => kabine.current?.style.setProperty("--nachlauf", `${nachlauf.toFixed(1)}px`)), [])
  return (
    <>
      <div aria-hidden="true" className={cn(styles.schacht, styles.schachtwand)} />
      {/* Eigene Ebene, damit die Kabine vor den Stockwerksschildern fährt und die Schilder vor dem Schacht hängen */}
      <div aria-hidden="true" className={cn(styles.schacht, styles.fahrt)}>
        <div ref={kabine} className={styles.kabine} />
      </div>
    </>
  )
}

function Stockwerk({ name }: { name: string }) {
  return (
    <div aria-hidden="true" className={styles.stockwerk}>
      <span>{name}</span>
    </div>
  )
}

function Decke() {
  return <div aria-hidden="true" className={styles.decke} />
}

/** Die Bahn auf dem Tisch fährt mit dem Scrollen einmal von links nach rechts. */
function Modellbahn() {
  const bahn = useRef<HTMLDivElement>(null)
  useEffect(
    () =>
      mitfahren((_, nachlauf) => {
        const tisch = bahn.current?.parentElement
        if (!bahn.current || !tisch) return
        const { bottom, height } = tisch.getBoundingClientRect()
        const weg = (window.innerHeight - bottom + nachlauf) / Math.max(1, window.innerHeight - height)
        bahn.current.style.setProperty("--weg", begrenzt(weg).toFixed(4))
      }),
    [],
  )
  return <div ref={bahn} aria-hidden="true" className={styles.bahn} />
}

function Dachboden({ haeuser }: { haeuser: Haus[] }) {
  const [gewaehlt, setGewaehlt] = useState(EIGENES_HAUS)
  const { wohnungen, vermietet, quote } = belegung(haeuser[gewaehlt])
  return (
    <section className={cn(styles.raum, "bg-(--raum) text-(--schrift)")}>
      <Stockwerk name="DG" />
      <div className={cn(styles.text, "items-end")}>
        <div className={styles.kopf}>
          <h2 className={UEBERSCHRIFT}>Alle Häuser auf einem Tisch</h2>
          <p className={cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")}>
            Zu jedem Haus sehen Sie den Ort, die Zahl der Wohnungen und die Belegung. Wo Licht brennt, wohnt jemand. Tippen Sie ein Haus an.
          </p>
        </div>
        <div aria-live="polite" aria-atomic="true" className={cn(styles.karte, "bg-(--karte) px-5 py-5.5 md:px-6 text-(--schiefer)")}>
          <p className="text-[21px] font-bold tracking-[-0.02em]">{haeuser[gewaehlt].name}</p>
          <p className="text-(--schiefer-hell)">{haeuser[gewaehlt].ort}</p>
          <dl className="mt-4 flex flex-wrap gap-x-4 gap-y-2 md:gap-x-6.5 [&_dd]:text-2xl [&_dd]:font-bold [&_dd]:tabular-nums [&_dd]:tracking-[-0.02em] [&_dt]:text-sm [&_dt]:text-(--schiefer-hell)">
            <div>
              <dt>Wohnungen</dt>
              <dd>{wohnungen}</dd>
            </div>
            <div>
              <dt>Vermietet</dt>
              <dd>{vermietet}</dd>
            </div>
            <div>
              <dt>Belegung</dt>
              <dd>{quote}</dd>
            </div>
          </dl>
        </div>
      </div>
      <div role="group" aria-label="Haus wählen" className={cn(styles.bild, styles.dachboden)}>
        {haeuser.map((haus, i) => (
          <button
            key={haus.name}
            type="button"
            className={cn(styles.haus, styles[`haus${i}`])}
            style={{ "--links": haus.links, "--breite": haus.breite, "--hoehe": haus.hoehe } as Vars}
            aria-label={`${haus.name}, ${haus.ort}`}
            aria-pressed={i === gewaehlt}
            onClick={() => setGewaehlt(i)}
          >
            {haus.fenster.map(([x, y], nr) => (
              <span key={nr} className={styles.fenster} data-an={!haus.leer.includes(nr)} style={{ "--x": x, "--y": y } as Vars} />
            ))}
          </button>
        ))}
        <Modellbahn />
      </div>
    </section>
  )
}

/** Möbelpacken, Tür und Figur mit Kisten. Alles läuft einmal per CSS ab, im Grundzustand steht schon das Ergebnis. */
function Umzugsszene({ umzug: { richtung, figur, einrichtung } }: { umzug: Umzug }) {
  return (
    <div className={cn(styles.umzug, styles[richtung], styles[`einrichtung${einrichtung ?? "Alt"}`])} style={{ "--figur": figur } as Vars}>
      <div className={styles.moebel} />
      <div className={styles.tuer} />
      <div className={styles.buehne}>
        <div className={styles.figur} />
      </div>
    </div>
  )
}

interface WohnungskarteProps {
  nr: number
  wohnung: Wohnung
  onWechsel: () => void
}

function Wohnungskarte({ nr, wohnung, onWechsel }: WohnungskarteProps) {
  const vermietet = !!wohnung.mieter
  return (
    <article className="flex flex-col bg-(--schild) text-(--schrift)">
      <div aria-hidden="true" className={cn(styles.zimmer, styles[`wohnung${nr}`])}>
        {wohnung.umzug && <Umzugsszene key={wohnung.umzug.nr} umzug={wohnung.umzug} />}
        <div className={styles.dunkel} data-an={!vermietet} />
      </div>
      <div className={cn(styles.schild, "flex flex-1 flex-wrap items-center justify-between gap-3")}>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3.5">
            <h3 className="text-lg font-semibold leading-tight">{wohnung.name}</h3>
            {!vermietet && (
              <span className="flex items-center gap-2.25 leading-tight">
                <span aria-hidden="true" className={styles.lampe} />
                frei
              </span>
            )}
          </div>
          <dl className="flex flex-wrap gap-x-3.5 gap-y-1 tabular-nums text-(--angabe)">
            <div>
              <dt className="sr-only">Größe</dt>
              <dd>{wohnung.groesse} m²</dd>
            </div>
            <div>
              <dt className="sr-only">Miete</dt>
              <dd>{euro(wohnung.miete)}</dd>
            </div>
            <div>
              <dt className="sr-only">Quadratmeterpreis</dt>
              <dd>{quadratmeterpreis(wohnung)}</dd>
            </div>
          </dl>
        </div>
        {/* Feste Breite: Mit beiden Beschriftungen bricht die Zeile gleich um, sonst rutscht der Knopf beim Tippen weg */}
        <button
          type="button"
          onClick={onWechsel}
          aria-label={vermietet ? `${wohnung.name} vermietet, Auszug eintragen` : `Mieter eintragen, ${wohnung.name}`}
          className={cn(
            "flex min-h-11 w-40 cursor-pointer items-center justify-center gap-2.25 rounded-[14px] text-[15px] font-semibold hover:brightness-110",
            vermietet ? "bg-(--auszug) text-(--schrift)" : "bg-(--knopf) text-(--licht-text)",
          )}
        >
          {vermietet && <span aria-hidden="true" className={styles.lampe} data-an="true" />}
          {vermietet ? "vermietet" : "Mieter eintragen"}
        </button>
      </div>
    </article>
  )
}

function Wohnungen({ wohnungen, onWechsel }: { wohnungen: Wohnung[]; onWechsel: (nr: number) => void }) {
  return (
    <section>
      <div className={cn(styles.raum, styles.hell)}>
        <div className={styles.text}>
          <div className={styles.kopf}>
            <h2 className={UEBERSCHRIFT}>Jede Tür kennt ihre Zahlen</h2>
            <p className={cn(FLIESSTEXT, "text-pretty")}>
              Größe, Miete, Quadratmeterpreis und Status, für jede Wohnung einzeln. Tippen Sie auf „vermietet“, zieht jemand aus.
            </p>
            {/* Mindesthöhe für den längsten Satz, sonst rutschen die Wohnungen darunter beim Tippen weg */}
            <p aria-live="polite" className={cn(FLIESSTEXT, "max-[560px]:min-h-[2lh] max-[345px]:min-h-[3lh]")}>{leerstand(wohnungen)}</p>
          </div>
        </div>
      </div>
      {[3, 2, 1].map((stock, reihe) => (
        <div key={stock}>
          <Decke />
          <div className={styles.raum}>
            <Stockwerk name={String(stock)} />
            <div className={styles.etage}>
              {[2 * reihe, 2 * reihe + 1].map((nr) => (
                <Wohnungskarte key={nr} nr={nr} wohnung={wohnungen[nr]} onWechsel={() => onWechsel(nr)} />
              ))}
            </div>
          </div>
        </div>
      ))}
    </section>
  )
}

function Eingang({ wohnungen }: { wohnungen: Wohnung[] }) {
  return (
    <section className={cn(styles.raum, styles.hell)}>
      <Stockwerk name="EG" />
      <div className={cn(styles.text, "items-start")}>
        <div className={styles.kopf}>
          <h2 className={UEBERSCHRIFT}>Wer wohnt wo?</h2>
          <p className={cn(FLIESSTEXT, "text-pretty")}>
            Name, E-Mail und Telefon stehen beim Mieter und sind mit der Wohnung verknüpft. Sobald jemand eingetragen ist, gilt sie als vermietet.
          </p>
          <div aria-hidden="true" className={cn(styles.bild, styles.brett)} />
        </div>
        <table className={cn(styles.klingeln, "bg-(--tafel) text-left text-(--schrift)")}>
          <caption className="sr-only">Mieter je Wohnung</caption>
          <thead className="text-sm text-(--angabe)">
            <tr>
              <th scope="col" className="w-[36%]">Wohnung</th>
              <th scope="col">Mieter</th>
            </tr>
          </thead>
          <tbody>
            {wohnungen.map(({ name, mieter }) => (
              <tr key={name} className="border-t-2 border-(--tafel-linie)">
                <th scope="row" className="whitespace-nowrap text-(--angabe)">{name}</th>
                <td className="leading-snug wrap-anywhere">
                  {mieter?.name ?? "Noch kein Mieter"}
                  <span className="block text-[15px] font-normal text-(--angabe)">{mieter?.email ?? "Wohnung ist frei"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div aria-hidden="true" className={cn(styles.bild, styles.eingang)} />
    </section>
  )
}

function Keller() {
  return (
    <section className={cn(styles.raum, "bg-(--keller) text-(--schrift)")}>
      <Stockwerk name="KG" />
      <div className={styles.text}>
        <div className={styles.kopf}>
          <h2 className={UEBERSCHRIFT}>Unten wird gezählt</h2>
          <p className={cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")}>
            Wasser, Strom, Gas und Wärme: Jeder Zähler gehört zu einer Wohnung, jede Ablesung bekommt ihr Datum. Hier die Stände aus dem 2. OG links vom 1. Dezember 2026.
          </p>
        </div>
      </div>
      <ul className={styles.zaehler}>
        {ZAEHLER.map(({ name, stand, nachkomma, einheit }) => (
          <li key={name} className={cn(styles.uhr, "flex flex-col gap-2.5 bg-(--karte) px-3.5 pb-4.5 pt-4 text-(--schiefer)")}>
            <span className="font-semibold">{name}</span>
            <span className={cn(styles.zaehlwerk, "bg-(--anzeige) px-2.5 py-2 font-bold tabular-nums text-white")}>
              {stand}
              <span className="text-(--licht)">,{nachkomma}</span>
            </span>
            <span className="text-[15px]">{einheit}</span>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className={cn(styles.bild, styles.keller)} />
    </section>
  )
}

/**
 * Funktionsseite "Wohnungsverwaltung" als aufgeschnittenes Haus: Der Aufzug fährt mit dem Leser vom Dachboden mit allen
 * Häusern über die Wohnungen und die Mieter bis zu den Zählern im Keller. Jede Wohnung lässt
 * sich vermieten und räumen, und das ganze Haus rechnet mit.
 */
export default function WohnungsGeschichte() {
  const [wohnungen, setWohnungen] = useState(WOHNUNGEN)
  const leer = wohnungen.flatMap((w, nr) => (w.mieter ? [] : [nr]))
  const haeuser = HAEUSER.map((haus, i) => (i === EIGENES_HAUS ? { ...haus, leer } : haus))

  return (
    <div className={cn(basis.welt, styles.welt)}>
      <section className="bg-(--himmel) text-(--schrift)">
        <Kopf titel="Jede Wohnung an ihrem Platz.">
          Wohnungsverwaltung für Vermieter: Häuser, Wohnungen und Mieter unter einem Dach. Der Aufzug fährt mit Ihnen bis zu den Zählern im Keller.
        </Kopf>
        <div aria-hidden="true" className={cn(styles.bild, styles.dach)} />
      </section>

      <div className={styles.querschnitt}>
        <Aufzug />
        <div className="relative">
          <div aria-hidden="true" className={cn(styles.bild, styles.gehweg)} />
          <div className={styles.saeule}>
            <Dachboden haeuser={haeuser} />
            <Decke />
            <Wohnungen wohnungen={wohnungen} onWechsel={(nr) => setWohnungen(wechsle(wohnungen, nr))} />
            <Decke />
            <Eingang wohnungen={wohnungen} />
          </div>
        </div>
        <div className={cn("relative", styles.erdreich)}>
          <div className={styles.saeule}>
            <Decke />
            <Keller />
            <Decke />
          </div>
        </div>
      </div>

      <section className={cn(styles.unterseite, "text-(--schrift)")}>
        <div className={cn(styles.abschluss, "flex flex-col gap-5")}>
          <h2 className={UEBERSCHRIFT}>Ihr Haus ist als Nächstes dran</h2>
          <p className={cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")}>{PREVIEW_PHASE_COPY.unitsNote}</p>
          <Aufrufe className="mt-2 max-[1100px]:justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
        </div>
      </section>
    </div>
  )
}
