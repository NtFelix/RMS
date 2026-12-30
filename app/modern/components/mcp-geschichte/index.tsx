"use client"

import { useFeatureFlagEnabled } from "posthog-js/react"
import { useState } from "react"
import { POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import { Streifen, Szene, Wahl } from "../pixel-geschichte/bausteine"
import seite from "../pixel-geschichte/seite.module.css"
import { FLIESSTEXT, UEBERSCHRIFT, ZWISCHENTITEL, stelle, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import { BEREICHE, FENSTER, FRAGEN, MCP_ADRESSE, SCHRITTE, STUFEN, TUEREN } from "./daten"
import styles from "./mcp-geschichte.module.css"

const TEXT = cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")

function stand(offen: number) {
  if (offen === 0) return "Alle Läden sind unten. Der Assistent sieht nichts."
  if (offen === BEREICHE.length) return "Alle vier Bereiche sind offen."
  return `${["Einer", "Zwei", "Drei"][offen - 1]} von vier Bereichen ${offen === 1 ? "ist" : "sind"} offen.`
}

interface FreigabenProps {
  /** Gewählte Stufe je Bereich */
  rechte: number[]
  onRecht: (bereich: number, stufe: number) => void
}

function Freigaben({ rechte, onRecht }: FreigabenProps) {
  return (
    <section id="freigaben" className={cn(seite.abschnitt, seite.grund1, "scroll-mt-16")}>
      <div className={cn(seite.breite, seite.zwei)}>
        <div className="flex flex-col gap-5">
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Am Anfang sind alle Läden unten</h2>
          <p className={TEXT}>
            Beim Verbinden wählen Sie je Bereich, was der Assistent darf. In diesem Beispiel sind Immobilien und Finanzen schon offen. Klicken Sie oben auf die Fenster oder stellen Sie es hier um.
          </p>
          <p aria-live="polite" className="text-lg font-bold">{stand(rechte.filter(Boolean).length)}</p>
          <p className="text-[15px] leading-normal text-(--schrift-leise)">
            Beim Verbinden stehen auch Aufgaben und Dokumente zur Wahl. Dafür hat der MCP-Server noch keine Werkzeuge.
          </p>
        </div>
        <div className={seite.kasten}>
          {BEREICHE.map(({ name, text, stufen }, i) => (
            <div key={name} className={styles.recht}>
              <p>
                <strong className="block text-[19px]">{name}</strong>
                <span className="text-[15px] text-(--zusatz)">{text}</span>
              </p>
              <Wahl name={`Zugriff auf ${name}`} optionen={STUFEN.slice(0, stufen)} gewaehlt={rechte[i]} onWahl={(stufe) => onRecht(i, stufe)} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Gespraech({ rechte, onRecht }: FreigabenProps) {
  const [gewaehlt, setGewaehlt] = useState(0)
  const auswahl = FRAGEN[gewaehlt]
  const { frage, bereich, stufe, werkzeug, antwort } = auswahl
  const darf = rechte[bereich] >= stufe
  return (
    <section className={cn(seite.abschnitt, seite.grund2)}>
      <div className={seite.breite}>
        <div className="mb-11 flex flex-col gap-5">
          <h2 className={UEBERSCHRIFT}>Fragen Sie ihn etwas</h2>
          <p className={TEXT}>Die Antworten sind Beispiele. Ob er antworten darf, hängt von den Fenstern ab, die Sie gerade geöffnet haben.</p>
        </div>
        <div className={cn(seite.zwei, seite.oben)}>
          <div role="group" aria-label="Frage wählen" className="flex flex-col gap-2.5">
            {FRAGEN.map((f, i) => (
              <button key={f.frage} type="button" className={styles.frage} aria-pressed={i === gewaehlt} onClick={() => setGewaehlt(i)}>
                {f.frage}
              </button>
            ))}
          </div>
          <div aria-live="polite" className={cn(seite.kasten, styles.gespraech)}>
            <p className={styles.ich}>{frage}</p>
            <p className={styles.er} data-nein={!darf}>
              {darf ? antwort : `Dafür fehlt mir die Freigabe. Ich brauche bei „${BEREICHE[bereich].name}“ mindestens „${STUFEN[stufe]}“.`}
            </p>
            <p className="text-[15px] text-(--zusatz)">
              {!darf ? `Mietevo hat ${werkzeug} abgelehnt` : "fragtNach" in auswahl ? `Fragt nach, bevor er ${werkzeug} benutzt` : `Benutzt das Werkzeug ${werkzeug}`}
            </p>
            {!darf && (
              <button type="button" className={cn(seite.taste, "self-start")} onClick={() => onRecht(bereich, stufe)}>
                Freigeben
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function Adresse() {
  const [kopiert, setKopiert] = useState<boolean | null>(null)
  const kopieren = async () => {
    try {
      // Ohne HTTPS und in manchen eingebetteten Browsern fehlt navigator.clipboard ganz
      await navigator.clipboard.writeText(MCP_ADRESSE)
      setKopiert(true)
    } catch {
      setKopiert(false)
    }
  }
  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-3">
        <code className={styles.adresse}>{MCP_ADRESSE}</code>
        <button type="button" onClick={kopieren} className={styles.kopieren}>{kopiert ? "Kopiert" : "Kopieren"}</button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-[15px] text-(--schrift-leise)">
        {kopiert ? "Die Adresse liegt in der Zwischenablage." : kopiert === false && "Das Kopieren hat nicht geklappt. Markieren Sie die Adresse und kopieren Sie sie von Hand."}
      </p>
    </div>
  )
}

/** Funktionsseite "MCP-Server": Der KI-Assistent klingelt am Haus, und jedes Fenster ist eine Freigabe. */
export default function McpGeschichte() {
  const api = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_API)
  const [rechte, setRechte] = useState([1, 0, 1, 0])
  const setzeRecht = (bereich: number, stufe: number) => setRechte((alt) => alt.map((bisher, i) => (i === bereich ? stufe : bisher)))
  return (
    <div className={cn(basis.welt, seite.seite, "text-(--schrift) tabular-nums")}>
      <div className="bg-(--himmel)">
        <Kopf titel={<>Ihr <span className="whitespace-nowrap">KI-Assistent</span> klingelt. <br />Sie entscheiden, was&nbsp;er&nbsp;sieht.</>} erster={{ text: "Assistent verbinden", href: "#verbinden" }} zweiter={{ text: "Freigaben ausprobieren", href: "#freigaben" }}>
          Über den MCP-Server arbeiten Claude, ChatGPT oder Cursor mit Ihren Mietevo-Daten. Jeden Bereich geben Sie einzeln frei.
        </Kopf>
        <Szene bild={styles.klingel} beschreibung="Haus mit sechs Fenstern hinter Rollläden, ein kleiner Roboter drückt die Klingel" x={320}>
          {FENSTER.map(({ name, bereich, stelle: ausschnitt }) => (
            <button
              key={name}
              type="button"
              className={cn(seite.ort, styles.fenster)}
              style={stelle(ausschnitt)}
              aria-label={`Fenster ${name}`}
              aria-pressed={rechte[bereich] > 0}
              onClick={() => setzeRecht(bereich, rechte[bereich] ? 0 : 1)}
            >
              <span />
            </button>
          ))}
        </Szene>
      </div>
      <Freigaben rechte={rechte} onRecht={setzeRecht} />
      <Gespraech rechte={rechte} onRecht={setzeRecht} />
      <section className={cn(seite.abschnitt, seite.grund3)}>
        <div className={seite.breite}>
          <h2 className={UEBERSCHRIFT}>Jeder Bereich kennt drei Stufen</h2>
          <ul className={cn(seite.reihe, "mt-11")} style={{ "--n": 3 } as Vars}>
            {TUEREN.map(({ bild, text }, i) => (
              <li key={bild} className="flex flex-col gap-3">
                <span aria-hidden="true" className={cn(seite.bild, styles.tuer, styles[bild])} />
                <h3 className={ZWISCHENTITEL}>{STUFEN[i]}</h3>
                <p className={TEXT}>{text}</p>
              </li>
            ))}
          </ul>
          <p className={cn(TEXT, "mt-11 max-w-[44em]")}>
            Mehr als Sie selbst darf er nie: Ihre Rolle in der Organisation gilt auch für den Assistenten. Verbindungen widerrufen Sie in den Einstellungen, und Administratoren schalten den Zugang für die ganze Organisation ab.
          </p>
        </div>
      </section>
      <section id="verbinden" className={cn(seite.abschnitt, seite.mitStreifen, seite.grund4, "scroll-mt-16")}>
        <div className={cn(seite.breite, "flex flex-col gap-9")}>
          <h2 className={UEBERSCHRIFT}>In drei Schritten eingesteckt</h2>
          <ol className={seite.reihe} style={{ "--n": 3 } as Vars}>
            {SCHRITTE.map(([titel, text], i) => (
              <li key={titel} className="flex flex-col gap-2.5">
                <h3 className={ZWISCHENTITEL}>{i + 1}. {titel}</h3>
                <p className={TEXT}>{text}</p>
              </li>
            ))}
          </ol>
          <Adresse />
        </div>
        <Streifen bild={styles.stecker} hoehe={92} beschreibung="Der Roboter trägt einen Stecker vom Schreibtisch zur Steckdose am Haus" />
      </section>
      <section className={cn(seite.abschnitt, seite.warm)}>
        <div className={cn(seite.breite, seite.zwei, seite.oben)}>
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Was er liest, liest auch sein Anbieter</h2>
          <div className="flex flex-col gap-5">
            <p className={TEXT}>Was Sie freigeben, geht an den Anbieter des Assistenten, also etwa an Anthropic oder OpenAI. Bei Mieterdaten ist das besonders heikel.</p>
            <p className={TEXT}>Klären Sie deshalb vorher, ob Ihr Vertrag mit dem Anbieter die Verarbeitung personenbezogener Daten abdeckt. Bis dahin lassen Sie das Fenster „Mieter“ zu.</p>
          </div>
        </div>
      </section>
      <section className={cn(seite.abschnitt, seite.ende)}>
        <div className={cn(seite.breite, "flex flex-col items-center gap-5 pb-10 text-center")}>
          <h2 className={UEBERSCHRIFT}>Er wartet schon an der Tür</h2>
          <p className={cn(TEXT, "text-balance")}>Der Zugang gehört zu Ihrem Mietevo-Konto. Eigene Programme binden Sie über die API an.</p>
          <Aufrufe zweiter={api ? { text: "Zur API", href: ROUTES.FEATURES_API } : undefined} className="mt-2 justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
        </div>
      </section>
    </div>
  )
}
