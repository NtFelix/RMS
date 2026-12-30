"use client"

import { useFeatureFlagEnabled } from "posthog-js/react"
import { useState } from "react"
import { INFO_EMAIL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import { Streifen, Szene, Wahl } from "../pixel-geschichte/bausteine"
import seite from "../pixel-geschichte/seite.module.css"
import { FLIESSTEXT, UEBERSCHRIFT, ZWISCHENTITEL, stelle, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf, type Knopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import styles from "./api-geschichte.module.css"
import { AKTIONEN, MODULE, RECHTE, SIGNALE, VORLAGEN, WAGEN, anfrage, antwort, umgeschaltet, wagenMitte, wagenStelle } from "./daten"

const TEXT = cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")
/** Den API-Zugriff schaltet Mietevo je Organisation frei, in der App lässt er sich nicht einschalten */
const ZUGANG: Knopf = { text: "Zugang anfragen", href: `mailto:${INFO_EMAIL}?subject=${encodeURIComponent("API-Zugang freischalten")}` }

function Anfrage({ gewaehlt, onWahl }: { gewaehlt: number; onWahl: (wagen: number) => void }) {
  const [aktion, setAktion] = useState(0)
  const wagen = WAGEN[gewaehlt]
  const zurueck = antwort(wagen, aktion)
  return (
    <section id="anfrage" className={cn(seite.abschnitt, seite.grund1, "scroll-mt-16")}>
      <div className={seite.breite}>
        <Wahl name="Wagen wählen" optionen={WAGEN.map(({ name }) => name)} gewaehlt={gewaehlt} onWahl={onWahl} className="mb-11" />
        <div className={cn(seite.zwei, seite.oben)}>
          <div className="flex flex-col gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Jeder Wagen hat seine Adresse</h2>
            <h3 className={cn(ZWISCHENTITEL, "wrap-anywhere")} aria-live="polite">
              {wagen.name}: <code className="text-[0.92em]">/{wagen.pfad}</code>
            </h3>
            <p className={cn(TEXT, "min-h-[3.3em]")}>{wagen.inhalt}. Alle sieben funktionieren gleich, Sie lernen es also nur einmal.</p>
            <Wahl name="Aktion wählen" optionen={AKTIONEN} gewaehlt={aktion} onWahl={setAktion} />
          </div>
          <div className={styles.verlauf} aria-live="polite">
            <h3 className="text-[15px] font-bold">Ihre Anfrage</h3>
            <pre className={styles.code}>{anfrage(wagen, aktion)}</pre>
            {zurueck ? (
              <>
                <h3 className="text-[15px] font-bold">Antwort, gekürzt</h3>
                <pre className={cn(styles.code, styles.antwort)}>{zurueck}</pre>
              </>
            ) : (
              <p className={TEXT}>Der Eintrag verschwindet aus allen Listen. Das klappt nur, wenn der Schlüssel das Recht zum Löschen hat.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function Rechte() {
  // Nummer der gewählten Vorlage, -1 sobald ein Recht von Hand gesetzt ist
  const [vorlage, setVorlage] = useState(1)
  const [rechte, setRechte] = useState(VORLAGEN[1].rechte)
  const anzahl = rechte.flat().filter(Boolean).length
  const alle = MODULE.length * RECHTE.length

  const umschalten = (modul: number, recht: number) => {
    setVorlage(-1)
    setRechte(rechte.map((zeile, i) => (i === modul ? umgeschaltet(zeile, recht) : zeile)))
  }

  return (
    <section className={cn(seite.abschnitt, seite.mitStreifen, seite.grund3)}>
      <div className={cn(seite.breite, seite.zwei, seite.oben)}>
        <div className="flex flex-col gap-5">
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Ein Hebel für jedes Recht</h2>
          <p className={TEXT}>Jeder Schlüssel bekommt nur, was sein Programm braucht. Auf Wunsch gilt er auch nur für bestimmte Häuser.</p>
          <Wahl
            name="Vorlage wählen"
            optionen={VORLAGEN.map(({ name }) => name)}
            gewaehlt={vorlage}
            onWahl={(nr) => {
              setVorlage(nr)
              setRechte(VORLAGEN[nr].rechte)
            }}
          />
          <p aria-live="polite" className="max-w-[32em] text-lg leading-relaxed font-bold min-[901px]:min-h-[4.9em]">
            {VORLAGEN[vorlage]?.satz ??
              (anzahl === 0 ? "Dieser Schlüssel darf nichts. Jede Anfrage endet mit 403." : `Dieser Schlüssel hat ${anzahl} von ${alle} Rechten. ${anzahl < alle ? "Alles andere beantwortet die API mit 403." : ""}`)}
          </p>
        </div>
        <div className={cn(seite.kasten, styles.rechte)}>
          <table aria-label="Rechte des Schlüssels" className={seite.tabelle}>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Bereich</span></th>
                {RECHTE.map((recht) => <th key={recht} scope="col">{recht}</th>)}
              </tr>
            </thead>
            <tbody>
              {MODULE.map((modul, i) => (
                <tr key={modul}>
                  <th scope="row">{modul}</th>
                  {RECHTE.map((recht, j) => (
                    <td key={recht}>
                      <button type="button" className={styles.recht} aria-label={`${modul}: ${recht}`} aria-pressed={rechte[i][j]} onClick={() => umschalten(i, j)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Streifen bild={styles.hebel} hoehe={100} beschreibung="Stellwerk mit zwölf Hebeln, daneben zwei Leute und der Kater" />
    </section>
  )
}

const FAHRPLAN: readonly [string, React.ReactNode][] = [
  ["100 je Minute", "So viele Anfragen darf jeder Schlüssel stellen."],
  ["20 je Seite", <>Standard für Listen, mit <code>limit</code> bis zu 100. Die Gesamtzahl steht in <code>meta.total</code>.</>],
  ["401", "Der Schlüssel fehlt oder stimmt nicht."],
  ["403", "Der Schlüssel ist gültig, darf das aber nicht."],
  ["429", <>Zu schnell. <code>Retry-After</code> sagt, nach wie vielen Sekunden es weitergeht.</>],
]

/** Funktionsseite "API": ein Güterzug mit sieben Wagen, jeder Wagen ist ein Endpunkt. */
export default function ApiGeschichte() {
  const mcp = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_MCP_SERVER)
  const [wagen, setWagen] = useState(0)
  return (
    <div className={cn(basis.welt, seite.seite, "text-(--schrift) tabular-nums")}>
      <div className="bg-(--himmel)">
        <Kopf titel="Eine API, sieben Wagen voller Daten." erster={ZUGANG} zweiter={{ text: "Anfrage ansehen", href: "#anfrage" }}>
          Mit der Mietevo-API lesen und schreiben Ihre Programme Häuser, Wohnungen, Mieter, Finanzen, Aufgaben, Zähler und Ablesungen. REST, JSON, ein Schlüssel.
        </Kopf>
        <Szene bild={styles.gleis} beschreibung="Güterzug mit sieben Wagen: Häuser, Wohnzimmer, Mieter, Münzen, Werkzeug, Zähler und Papierrollen" x={wagenMitte(wagen)}>
          {WAGEN.map(({ name }, i) => (
            <button key={name} type="button" className={seite.ort} style={stelle(wagenStelle(i))} aria-label={`Wagen ${name}`} aria-pressed={i === wagen} onClick={() => setWagen(i)} />
          ))}
        </Szene>
      </div>
      <Anfrage gewaehlt={wagen} onWahl={setWagen} />
      <section className={cn(seite.abschnitt, seite.grund2)}>
        <div className={seite.breite}>
          <h2 className={UEBERSCHRIFT}>Erst das Signal, dann die Fahrt</h2>
          <p className={cn(TEXT, "mt-5")}>Den API-Zugang schalten wir auf Anfrage für Ihre Organisation frei. Danach vergeben Sie Schlüssel selbst.</p>
          <ol className={cn(seite.reihe, "mt-11")} style={{ "--n": 4 } as Vars}>
            {SIGNALE.map(({ bild, titel, text }) => (
              <li key={bild} className="flex flex-col gap-3">
                <span aria-hidden="true" className={cn(seite.bild, styles.signal, styles[bild])} />
                <h3 className={ZWISCHENTITEL}>{titel}</h3>
                <p className={TEXT}>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Rechte />
      <section className={cn(seite.abschnitt, seite.grund4)}>
        <div className={cn(seite.breite, seite.zwei, seite.oben)}>
          <div className="flex flex-col gap-5">
            <h2 className={UEBERSCHRIFT}>Der Fahrplan</h2>
            <p className={TEXT}>
              Geht etwas schief, nennt die Antwort den Grund als JSON und den passenden HTTP-Status. In den Einstellungen sehen Sie je Schlüssel, wie viele Anfragen liefen und wie viele scheiterten.
            </p>
          </div>
          <div className={cn(seite.kasten, styles.fahrplan)}>
            <table className={seite.tabelle}>
              <tbody>
                {FAHRPLAN.map(([wert, text]) => (
                  <tr key={wert}>
                    <th scope="row">{wert}</th>
                    <td>{text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      <section className={cn(seite.abschnitt, seite.ende)}>
        <div className={cn(seite.breite, "flex flex-col items-center gap-5 pb-10 text-center")}>
          <h2 className={UEBERSCHRIFT}>Bitte einsteigen</h2>
          <p className={cn(TEXT, "text-balance")}>Sie schreiben gar keine Programme? Dann verbinden Sie einfach Ihren KI-Assistenten.</p>
          <Aufrufe erster={ZUGANG} zweiter={mcp ? { text: "Zum MCP-Server", href: ROUTES.FEATURES_MCP_SERVER } : undefined} className="mt-2 justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
        </div>
      </section>
    </div>
  )
}
