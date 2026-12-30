"use client"

import Link from "next/link"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { useState } from "react"
import { DEMO_CALENDAR_URL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { IS_PREVIEW_PHASE, PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { trackCTAClicked, trackDemoRequestClicked, trackPricingViewAllClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import { Streifen, Szene, Wahl } from "../pixel-geschichte/bausteine"
import seite from "../pixel-geschichte/seite.module.css"
import { FLIESSTEXT, UEBERSCHRIFT, ZWISCHENTITEL, stelle, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf, type Knopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import { istKostenlos, preisangabe, useTarife } from "../preis-geschichte/plaene"
import { Tarifhaus } from "../preis-geschichte/tarifhaus"
import { ABRECHNUNG, AUFGABEN, EINZUG, GROESSEN, HAEUSER, MIETEN, MIETEN_SOLL, SICHER, euro } from "./daten"
import styles from "./startseiten-geschichte.module.css"

const TEXT = cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")
const DEMO: Knopf = { text: "Demo buchen", href: DEMO_CALENDAR_URL }

/** Uhrzeit des Abschnitts. `weg` ist der Stand von Sonne oder Mond, von links (0 %) nach rechts. */
function Uhr({ zeit, weg, nachts = false }: { zeit: string; weg: string; nachts?: boolean }) {
  return (
    <p className={cn(styles.uhr, nachts && styles.nachUntergang)} style={{ "--weg": weg } as Vars}>
      <time dateTime={zeit}>{zeit}</time>
    </p>
  )
}

function Verweis({ href, onClick, children }: { href: string; onClick?: () => void; children: string }) {
  return (
    <Link href={href} onClick={onClick} className={seite.verweis}>
      {children}
    </Link>
  )
}

function Werte({ titel, zeilen }: { titel: string; zeilen: readonly (readonly [string, string])[] }) {
  return (
    <div className={seite.kasten}>
      <h3 className={cn(ZWISCHENTITEL, "mb-3")}>{titel}</h3>
      <table className={seite.tabelle}>
        <tbody>
          {zeilen.map(([name, wert]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className={seite.wert}>{wert}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Zeile zum Abhaken mit Zusatz und optionalem Betrag */
function Haken({ name, zusatz, betrag, an, onKlick }: { name: string; zusatz: string; betrag?: string; an: boolean; onKlick: () => void }) {
  return (
    <button type="button" className={styles.haken} aria-pressed={an} onClick={onKlick}>
      <span className="min-w-0 flex-1">{name}</span>
      <span className="whitespace-nowrap text-[15px] font-medium text-(--zusatz)">{zusatz}</span>
      {betrag && <strong className="whitespace-nowrap">{betrag}</strong>}
    </button>
  )
}

/** Schaltet eine Stelle in einer Liste von Haken um */
function useHaken(anfang: boolean[]) {
  const [haken, setHaken] = useState(anfang)
  return [haken, (nr: number) => setHaken((alt) => alt.map((an, i) => (i === nr ? !an : an)))] as const
}

function Morgen({ gewaehlt, onWahl }: { gewaehlt: number; onWahl: (haus: number) => void }) {
  const { titel, text, link, ziel, zeilen } = HAEUSER[gewaehlt]
  return (
    <section id="features" className={cn(styles.zeit, styles.morgen, "scroll-mt-20 pb-12 pt-18")}>
      <div className={seite.breite}>
        <Uhr zeit="07:00" weg="0%" />
        <Wahl name="Haus wählen" optionen={HAEUSER.map((haus) => haus.name)} gewaehlt={gewaehlt} onWahl={onWahl} className="mb-10" />
        <div className={seite.zwei} aria-live="polite" aria-atomic="true">
          <div className="flex flex-col items-start gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em] min-h-[2.1em]")}>{titel}</h2>
            <p className={cn(TEXT, "min-h-[4.9em]")}>{text}</p>
            <Verweis href={ziel}>{link}</Verweis>
          </div>
          <div className={seite.kasten}>
            <table className={seite.tabelle}>
              <tbody>
                {zeilen.map(([name, zusatz, wert]) => (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td className="text-(--zusatz)">{zusatz}</td>
                    <td className={seite.wert}>{wert}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}

function Vormittag() {
  return (
    <section className={cn(styles.zeit, styles.vormittag)}>
      <div className={cn(seite.breite, "pt-10")}>
        <Uhr zeit="09:30" weg="18%" />
        <div className={seite.zwei}>
          <div className="flex flex-col items-start gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Vormittags zieht jemand ein</h2>
            <p className={TEXT}>Mieter anlegen, der Wohnung zuordnen, Zählerstand eintragen. Dann stimmt am Jahresende auch die Abrechnung.</p>
            <Verweis href={ROUTES.FEATURES_WOHNUNGSVERWALTUNG}>So funktioniert die Wohnungsverwaltung</Verweis>
          </div>
          <Werte titel="Wohnung 3" zeilen={EINZUG} />
        </div>
      </div>
      <Streifen bild={styles.einzug} hoehe={104} beschreibung="Umzugswagen vor dem Haus, zwei Leute tragen ein Sofa zur Tür, der Kater sitzt auf den Kisten" />
    </section>
  )
}

function Mittag() {
  const [bezahlt, umschalten] = useHaken([true, true, false, false])
  const eingegangen = MIETEN.reduce((summe, [, betrag], i) => summe + (bezahlt[i] ? betrag : 0), 0)
  return (
    <section className={cn(styles.zeit, styles.mittag, "pb-18")}>
      <div className={cn(seite.breite, "pt-10")}>
        <Uhr zeit="12:00" weg="42%" />
        <div className={seite.zwei}>
          <div className="flex flex-col items-start gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Mittags sind die Mieten da</h2>
            <p className={TEXT}>Haken Sie ab, was eingegangen ist. Was fehlt, bleibt stehen, bis es bezahlt ist.</p>
            <p aria-live="polite" aria-atomic="true" className="flex flex-col gap-2 text-[15px] text-(--schrift-leise)">
              Eingegangen
              <strong className="text-[clamp(2.125rem,4.2vw,3.75rem)] font-extrabold leading-none tracking-[-0.04em] text-(--schrift)">{euro(eingegangen)}</strong>
              von {euro(MIETEN_SOLL)}
            </p>
            <Verweis href={ROUTES.FEATURES_FINANZVERWALTUNG}>So funktioniert die Finanzverwaltung</Verweis>
          </div>
          <div className={seite.kasten}>
            {MIETEN.map(([wohnung, betrag], i) => (
              <Haken key={wohnung} name={wohnung} zusatz={bezahlt[i] ? "bezahlt" : "offen"} betrag={euro(betrag)} an={bezahlt[i]} onKlick={() => umschalten(i)} />
            ))}
            <div aria-hidden="true" className={styles.balken}>
              <span style={{ width: `${((eingegangen / MIETEN_SOLL) * 100).toFixed(1)}%` }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Nachmittag() {
  const [erledigt, umschalten] = useHaken([true, false, false, false])
  const offen = erledigt.filter((an) => !an).length
  return (
    <section className={cn(styles.zeit, styles.spaet)}>
      <div className={cn(seite.breite, "pt-10")}>
        <Uhr zeit="15:30" weg="62%" />
        <div className={seite.zwei}>
          <div className="flex flex-col items-start gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Nachmittags tropft die Dachrinne</h2>
            <p className={TEXT}>Aufgaben bekommen einen Termin und stehen im Kalender. So geht das Angebot vom Dachdecker nicht zwischen zwei Anrufen verloren.</p>
            <p aria-live="polite" className="text-lg font-bold">
              {offen === 0 ? "Alles erledigt. Der Kater auch." : offen === 1 ? "Eine Aufgabe ist noch offen." : `${offen} Aufgaben sind noch offen.`}
            </p>
          </div>
          <div className={seite.kasten}>
            {AUFGABEN.map(([aufgabe, termin], i) => (
              <Haken key={aufgabe} name={aufgabe} zusatz={termin} an={erledigt[i]} onKlick={() => umschalten(i)} />
            ))}
          </div>
        </div>
      </div>
      <Streifen bild={styles.hofarbeit} hoehe={104} beschreibung="Hinterhof mit Aufgabenbrett, jemand steht auf der Leiter an der Dachrinne" />
      <div id="nebenkosten" className="pt-24">
        <div className={seite.breite}>
          <Uhr zeit="17:30" weg="72%" />
          <div className={seite.zwei}>
            <div className="flex flex-col items-start gap-5">
              <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Vor Feierabend geht die Abrechnung raus</h2>
              <p className={TEXT}>
                Mietevo verteilt die Kosten nach Schlüssel und schreibt für jeden Mieter ein eigenes PDF. Zog jemand mitten im Jahr aus, rechnet es beide Zeiträume getrennt.
              </p>
              <Verweis href={ROUTES.FEATURES_BETRIEBSKOSTEN}>So funktioniert die Betriebskostenabrechnung</Verweis>
            </div>
            <Werte titel="Abrechnung 2025" zeilen={ABRECHNUNG} />
          </div>
        </div>
        <Streifen bild={styles.rampe} hoehe={104} beschreibung="Umschläge laufen aus der Fabrik über ein Band ins Postauto" />
      </div>
    </section>
  )
}

function Abend() {
  const mcp = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER)
  const api = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_API)
  return (
    <section id="more-features" className={cn(styles.zeit, styles.abend, seite.nachts, "pb-22")}>
      <div className={cn(seite.breite, "pt-10")}>
        <Uhr zeit="20:00" weg="78%" nachts />
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Abends brennt Licht, im kleinen Haus wie im großen</h2>
        <div className={cn(seite.reihe, "mt-12")} style={{ "--n": 3 } as Vars}>
          {GROESSEN.map((groesse) => (
            <div key={groesse.bild} className="flex flex-col items-start gap-3">
              <div aria-hidden="true" className={cn(seite.bild, styles.groesse, styles[groesse.bild])} />
              <h3 className={ZWISCHENTITEL}>{groesse.name}</h3>
              <p className={TEXT}>{groesse.text}</p>
              {"ziel" in groesse && <Verweis href={groesse.ziel}>{groesse.link}</Verweis>}
            </div>
          ))}
        </div>
        {(mcp || api) && (
          <div className={cn(seite.reihe, "mt-18")} style={{ "--n": 2 } as Vars}>
            {mcp && (
              <div className="flex flex-col items-start gap-3">
                <h3 className={ZWISCHENTITEL}>Ihr KI-Assistent fragt nach</h3>
                <p className={TEXT}>Verbinden Sie Claude, ChatGPT oder Cursor. Der Assistent sieht nur, was Sie freigeben.</p>
                <Verweis href={ROUTES.FEATURES_MCP_SERVER}>Zum MCP-Server</Verweis>
              </div>
            )}
            {api && (
              <div className="flex flex-col items-start gap-3">
                <h3 className={ZWISCHENTITEL}>Ihre Programme holen ab</h3>
                <p className={TEXT}>Die API liefert Häuser, Mieter, Buchungen und Zählerstände als JSON.</p>
                <Verweis href={ROUTES.FEATURES_API}>Zur API</Verweis>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** Vier Häuser für vier Tarife. Ohne Antwort von Stripe bleibt der Verweis auf die Preisseite. */
function Preise({ start }: { start: Knopf }) {
  const { tarife } = useTarife("Startseite")
  return (
    <section id="pricing" className={cn(styles.zeit, styles.nacht, seite.nachts)}>
      <div className={cn(seite.breite, "pt-10")}>
        <Uhr zeit="21:00" weg="80%" nachts />
        <div className={seite.zwei}>
          <div className="flex flex-col items-start gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Und was kostet der ganze Tag?</h2>
            <p className={TEXT}>{PREVIEW_PHASE_COPY.unitsNote}</p>
            <Aufrufe erster={start} zweiter={{ text: "Alle Preise ansehen", href: ROUTES.PRICING }} onKlick={(text) => (text === start.text ? trackCTAClicked("pricing", text) : trackPricingViewAllClicked())} />
          </div>
          {IS_PREVIEW_PHASE && <p className="text-[clamp(5.5rem,12vw,11rem)] font-extrabold leading-[0.9] tracking-[-0.06em] whitespace-nowrap text-[#ffdc93]">0&nbsp;€</p>}
        </div>
        {tarife.length > 0 && (
          <ul aria-label="Tarife" className="mt-16 grid grid-cols-2 gap-y-8 md:grid-cols-4">
            {tarife.map((tarif) => {
              const plan = tarif.monatlich ?? tarif.jaehrlich!
              return (
                <li key={tarif.name}>
                  <Tarifhaus wohnungen={tarif.spaeter} nachts />
                  <p className="pl-3.5 pr-2 pt-4 text-[17px] leading-snug text-(--schrift-leise)">
                    <strong className="block text-[clamp(1.25rem,2vw,1.625rem)] tracking-[-0.02em] text-white">{preisangabe(plan, tarif.status)}</strong>
                    {!istKostenlos(tarif) && (plan.interval === "year" ? "im Jahr, " : "im Monat, ")}
                    {tarif.spaeter ? `bis ${tarif.spaeter} Wohnungen` : "ohne Grenze"}
                  </p>
                </li>
              )
            })}
          </ul>
        )}
        {tarife.some((tarif) => tarif.status === "preview") && (
          <p className="mt-8 max-w-[38em] text-[17px] leading-normal text-(--schrift-leise)">
            So könnten die Tarife nach der Vorschau-Phase aussehen. Die Preise sind vorläufig und noch nicht buchbar.
          </p>
        )}
      </div>
      <div className={cn(seite.breite, "pb-18 pt-24")}>
        <Uhr zeit="22:00" weg="82%" nachts />
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Nachts bleibt alles an seinem Platz</h2>
        <div className={cn(seite.reihe, "mt-10")} style={{ "--n": 2 } as Vars}>
          {SICHER.map(([titel, text]) => (
            <div key={titel} className="flex flex-col gap-3">
              <h3 className={ZWISCHENTITEL}>{titel}</h3>
              <p className={TEXT}>{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/**
 * Startseite: ein Tag Hausverwaltung. Morgens liegt die Straße im ersten Licht, jeder Abschnitt ist ein paar Stunden später,
 * und am Ende schläft dieselbe Straße.
 */
export default function StartseitenGeschichte({ angemeldet = false }: { angemeldet?: boolean }) {
  const [haus, setHaus] = useState(0)
  const start: Knopf = angemeldet ? { text: "Zur Übersicht", href: ROUTES.HOME } : { text: PREVIEW_PHASE_COPY.ctaLabel, href: ROUTES.LOGIN }
  return (
    <div className={cn(basis.welt, seite.seite, styles.welt, "text-(--schrift) tabular-nums")}>
      <div id="hero" className="bg-(--himmel)">
        <Kopf titel="Ein Tag Hausverwaltung, ohne Zettelberg." erster={start} zweiter={{ text: "Den Tag ansehen", href: "#features" }} onKlick={(text) => trackCTAClicked("hero", text)}>
          Mietevo ist die Hausverwaltungssoftware für Vermieter: Wohnungen, Finanzen, Aufgaben und die Betriebskostenabrechnung an einem Ort.
        </Kopf>
        <Szene bild={styles.strasse} beschreibung="Straße am Morgen: Mietshaus, aufgeschnittenes Wohnhaus mit Küchentisch, Bank und Fabrik" x={HAEUSER[haus].x}>
          {HAEUSER.map(({ name, ort, stelle: ausschnitt }, i) => (
            <button key={name} type="button" className={seite.ort} style={stelle(ausschnitt)} aria-label={`${ort}: ${name}`} aria-pressed={i === haus} onClick={() => setHaus(i)} />
          ))}
        </Szene>
      </div>
      <Morgen gewaehlt={haus} onWahl={setHaus} />
      <Vormittag />
      <Mittag />
      <Nachmittag />
      <Abend />
      <Preise start={start} />
      <section id="cta" className={cn(styles.zeit, styles.mitternacht, seite.nachts)}>
        <div className={cn(seite.breite, "flex flex-col items-center gap-5 pt-16 text-center")}>
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Ihr Haus schläft. Fangen Sie morgen früh an.</h2>
          <p className={cn(TEXT, "text-balance")}>Lieber erst einmal zuschauen? In einer Demo zeigen wir Ihnen Mietevo und beantworten Ihre Fragen.</p>
          <Aufrufe
            erster={start}
            zweiter={DEMO}
            className="mt-2 justify-center"
            onKlick={(text) => (text === DEMO.text ? trackDemoRequestClicked("bottom_cta") : trackCTAClicked("bottom_cta", text))}
          />
        </div>
        <Szene bild={styles.strasseNachts} beschreibung="Dieselbe Straße bei Nacht, in der Küche brennt noch Licht" x={HAEUSER[1].x} />
      </section>
    </div>
  )
}
