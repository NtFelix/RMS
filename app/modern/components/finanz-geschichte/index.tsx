"use client"

import { useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { ArrowRight } from "lucide-react"
import { CTAButton } from "@/components/ui/cta-button"
import { ROUTES } from "@/lib/constants"
import { PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { trackCTAClicked } from "@/lib/posthog-landing-events"
import { cn } from "@/lib/utils"
import {
  MONATE, WOHNUNGEN, datum, datumMitJahr, euro, euroMitVorzeichen, jahresstand, mietSchluessel, mitMietstand,
  type Ansicht, type Mietstand, type Monat,
} from "./daten"
import styles from "./finanz-geschichte.module.css"
import { mitfahren } from "./mitfahren"
import szene from "./szene.json"

type Vars = React.CSSProperties & Record<`--${string}`, string | number>

interface MonatswahlProps {
  monate: Monat[]
  gewaehlt: number
  onWahl: (monat: number) => void
}

/** Vorzeichen der Beträge an der Straße, sie ersetzen dort die Legende. Bleibt nichts übrig, steht dort nur das Minus. */
const ZEICHEN: Record<Ansicht, string> = { einnahmen: "+", ausgaben: "−", rest: "=" }

const SZENE_MASSE: Vars = { "--breite": szene.breite, "--hoehe": szene.hoehe, "--grund": szene.grund }
const ROHR_MITTE = szene.breite / 2
/** Kunstpixel, die die Kapsel vom Knick unter der Insel bis in den Schornstein der Steuerberatung zurücklegt */
const WEG_INS_BUERO = 180
/** Überschuss, bei dem ein Glas im Maschinenraum voll ist */
const GLAS_VOLL = 4100

const UEBERSCHRIFT = "text-[clamp(2rem,3.8vw,3.375rem)] font-bold leading-[1.05] tracking-[-0.035em] text-balance"
const FLIESSTEXT = "max-w-[32em] text-lg leading-relaxed"

const begrenzt = (wert: number) => Math.min(1, Math.max(0, wert))

/**
 * Die Straße rechnet beim Scrollen vor: erst die Einnahmen über den Dächern, dann die Ausgaben unter den Kellern, dann
 * was übrig bleibt. Maßgeblich ist, wie hoch der Gehweg gerade im Fenster steht.
 */
function useStrasseBeimScrollen(buehne: RefObject<HTMLElement | null>, gehweg: RefObject<HTMLElement | null>) {
  const [ansicht, setAnsicht] = useState<Ansicht>("einnahmen")
  useEffect(
    () =>
      mitfahren((fokus, nachlauf) => {
        if (!buehne.current || !gehweg.current) return
        const y = gehweg.current.getBoundingClientRect().top
        const fenster = window.innerHeight
        // Auf hohen Bildschirmen steht der Gehweg von Anfang an weit oben: Auch dort beginnt es mit den Einnahmen
        const keller = Math.min(fenster * 0.66, y + window.scrollY - 80)
        const ergebnis = Math.min(fenster * 0.42, keller - 160)
        setAnsicht(y > keller ? "einnahmen" : y > ergebnis ? "ausgaben" : "rest")
        // Mit dem Ergebnis läuft das Geld los und ist unten, wenn die Tafel auf Höhe der Kapsel steht
        const unten = Math.min(fokus - nachlauf - gehweg.current.offsetHeight, ergebnis - 160)
        buehne.current.style.setProperty("--lauf", begrenzt((ergebnis - y + nachlauf) / (ergebnis - unten)).toFixed(4))
      }),
    [buehne, gehweg],
  )
  return ansicht
}

function Aufrufe({ onKlick, className }: { onKlick?: (text: string) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2.5 md:gap-3", className)}>
      <CTAButton
        size="default"
        text={PREVIEW_PHASE_COPY.ctaLabel}
        href={ROUTES.LOGIN}
        icon={ArrowRight}
        onClick={() => onKlick?.(PREVIEW_PHASE_COPY.ctaLabel)}
        className="h-12 bg-(--knopf) px-3.5 text-base text-(--licht-text) hover:bg-(--knopf-hover) md:h-13 md:px-7 md:text-lg"
      />
      <CTAButton
        size="default"
        variant="secondary"
        text="Preise ansehen"
        href={ROUTES.PRICING}
        onClick={() => onKlick?.("Preise ansehen")}
        className="h-12 border-transparent bg-(--zweitknopf) px-3.5 text-base text-(--schrift) hover:scale-100 hover:bg-(--zweitknopf-hover) hover:text-(--schrift) dark:border-transparent md:h-13 md:px-7 md:text-lg"
      />
    </div>
  )
}

function Zahl({ name, wert, betont = false, klein = false }: { name: string; wert: number; betont?: boolean; klein?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[15px] text-(--schrift-leise)">{name}</dt>
      <dd
        className={cn(
          "font-bold tracking-[-0.02em] tabular-nums",
          klein ? "text-[clamp(1.375rem,2.2vw,1.875rem)]" : "text-[clamp(1.375rem,2.6vw,2.375rem)]",
          betont && "text-(--schrift-wahl) not-dark:-ml-2 not-dark:self-start not-dark:bg-[#ffdc93] not-dark:px-2",
        )}
      >
        {euro(wert)}
      </dd>
    </div>
  )
}

/**
 * Stück Rohr, in dem die Kapsel mitfährt, solange es auf Höhe des Lesers liegt. Das macht der Browser selbst (sticky),
 * aus mitfahren.ts kommt nur das weiche Nachhängen.
 */
function Rohr({ className, ref }: { className?: string; ref?: RefObject<HTMLSpanElement | null> }) {
  const kapsel = useRef<HTMLSpanElement>(null)
  useEffect(() => mitfahren((_, nachlauf) => kapsel.current?.style.setProperty("--nachlauf", `${nachlauf.toFixed(1)}px`)), [])
  return (
    <span ref={ref} aria-hidden="true" className={cn(styles.rohr, className)}>
      <span className={styles.bahn}>
        <span ref={kapsel} className={styles.kapsel} />
      </span>
    </span>
  )
}

/** Stück Erdreich zwischen zwei Räumen */
function Schacht({ nr }: { nr: 0 | 1 | 2 | 3 }) {
  return (
    <div aria-hidden="true" className={cn(styles.schacht, styles[`schacht${nr}`])}>
      <Rohr />
    </div>
  )
}

/** Letztes Stück der Rohrpost: um die Ecke ins Büro der Steuerberatung, wo mit der Ankunft das Licht angeht. */
function WegInsBuero() {
  const ende = useRef<HTMLSpanElement>(null)
  const quer = useRef<HTMLSpanElement>(null)
  const licht = useRef<HTMLSpanElement>(null)
  useEffect(
    () =>
      mitfahren((fokus) => {
        if (!ende.current || !quer.current || !licht.current) return
        const { bottom, width } = ende.current.getBoundingClientRect()
        const gefahren = fokus - bottom
        const bisSeitenende = document.documentElement.scrollHeight - window.innerHeight - window.scrollY
        // Auf schmalen Bildschirmen gibt es keinen Knick, dort endet das Rohr direkt im Schornstein.
        // Sonst fährt die Kapsel doppelt so schnell wie die Seite, damit das Büro bei der Ankunft noch im Bild ist.
        const strecke = quer.current.offsetWidth ? (WEG_INS_BUERO * (width / 7)) / 2 : 1
        const weg = bisSeitenende < 2 ? 1 : begrenzt(gefahren / Math.min(strecke, Math.max(1, (gefahren + bisSeitenende) * 0.8)))
        quer.current.parentElement?.style.setProperty("--weg", (weg * WEG_INS_BUERO).toFixed(1))
        licht.current.dataset.an = String(weg === 1)
      }),
    [],
  )
  return (
    <span aria-hidden="true" className={styles.weg}>
      <Rohr className={styles.wegInsel} />
      <Rohr ref={ende} className={styles.wegEnde} />
      <span ref={quer} className={styles.wegQuer}>
        <span className={styles.kapsel} />
      </span>
      <span className={styles.wegKamin}>
        <span className={styles.kapsel} />
      </span>
      <span ref={licht} className={styles.buerolicht} data-an="false" />
    </span>
  )
}

function Strasse({ monate, gewaehlt, onWahl }: MonatswahlProps) {
  const gehweg = useRef<HTMLDivElement>(null)
  const buehne = useRef<HTMLDivElement>(null)
  const ansicht = useStrasseBeimScrollen(buehne, gehweg)
  const { rohr, rohrOben } = MONATE[gewaehlt].bild
  const { sammelrohr, hoehe } = szene
  // Leuchtende Leitung vom Keller zur Tafel. Jedes Stück füllt sich erst, wenn das vorige voll ist.
  const leitung = [
    { x: rohr, y: rohrOben, b: 3, h: sammelrohr - rohrOben, laenge: sammelrohr - rohrOben, richtung: "unten" },
    { x: Math.min(rohr, ROHR_MITTE - 3), y: sammelrohr - 2, b: Math.abs(rohr - ROHR_MITTE) + 3, h: 5, laenge: Math.abs(rohr - ROHR_MITTE), richtung: rohr < ROHR_MITTE ? "rechts" : "links" },
    { x: ROHR_MITTE - 3, y: sammelrohr + 9, b: 7, h: hoehe - sammelrohr - 9, laenge: hoehe - sammelrohr - 9, richtung: "unten" },
  ]
  const gesamt = leitung.reduce((summe, l) => summe + l.laenge, 0)
  return (
    <div className={styles.szene} style={SZENE_MASSE} role="group" aria-label="Monat wählen">
      <div className={cn(styles.abgedunkelt, styles.himmel)} data-an={ansicht === "ausgaben"} />
      <div ref={gehweg} className={cn(styles.abgedunkelt, styles.erdreich)} data-an={ansicht === "einnahmen"} />
      <div ref={buehne} className={styles.buehne}>
        {leitung.map(({ x, y, b, h, laenge, richtung }, i) => {
          const davor = leitung.slice(0, i).reduce((summe, l) => summe + l.laenge, 0)
          return (
            <div
              key={i}
              className={styles.glut}
              data-richtung={richtung}
              style={{ "--x": x, "--y": y, "--b": b, "--h": h, "--von": davor / gesamt, "--anteil": laenge / gesamt } as Vars}
            />
          )
        })}
        {monate.map((m, i) => (
          <button
            key={m.monat}
            type="button"
            className={styles.monat}
            style={{ "--x": m.bild.links } as Vars}
            aria-label={`${m.monat}: Einnahmen ${euro(m.einnahmen)}, Ausgaben ${euro(m.ausgaben)}, bleibt übrig ${euro(m.rest)}`}
            aria-pressed={i === gewaehlt}
            onClick={() => onWahl(i)}
          >
            <span
              className={styles.schild}
              data-ansicht={ansicht}
              style={{ "--y": ansicht === "einnahmen" ? m.bild.schildOben : m.bild.schildUnten } as Vars}
            >
              {m[ansicht] >= 0 && ZEICHEN[ansicht]}{euro(m[ansicht])}
            </span>
            {m.kurz}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Lampe einer Wohnung, abgehakt leuchtet sie. Der Haken liegt auf demselben Raster wie die Bilder. */
function Lampe({ an }: { an: boolean }) {
  return (
    <span aria-hidden="true" className={styles.lampe} data-an={an}>
      {an && (
        <svg viewBox="0 0 7 7" shapeRendering="crispEdges">
          <path d="M1 3h1v1h1v1h1v-1h1v-1h1v-1h1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1z" fill="currentColor" />
        </svg>
      )}
    </span>
  )
}

interface HausflurProps {
  gewaehlt: number
  mietstand: Mietstand
  onAbhaken: (wohnung: string, bezahlt: boolean) => void
}

function Hausflur({ gewaehlt, mietstand, onAbhaken }: HausflurProps) {
  const monat = MONATE[gewaehlt]
  const mieten = WOHNUNGEN.map((wohnung) => {
    const miete = monat.buchungen.find((b) => b.wohnung === wohnung && b.betrag > 0)
    const stand = mietstand[mietSchluessel(gewaehlt, wohnung)]
    const bezahltAm = !miete || stand === "offen" ? null : stand ? datum(stand.tag, stand.monat) : datum(miete.tag, gewaehlt)
    return { wohnung, betrag: miete?.betrag ?? 0, bezahltAm }
  })
  const eingegangen = mieten.reduce((summe, m) => summe + (m.bezahltAm ? m.betrag : 0), 0)
  return (
    <div className={cn(styles.raum, styles.hell, "bg-(--flurwand)")}>
      <div className={cn(styles.innen, "pb-11!")}>
        <div className="flex flex-[1_1_340px] flex-col gap-5">
          <h2 className={UEBERSCHRIFT}>Zuerst kommen die Mieten</h2>
          <p className={FLIESSTEXT}>Haken Sie ab, wer bezahlt hat. Was fehlt, sehen Sie sofort, für jeden Mieter und jeden Monat.</p>
        </div>
        <div className="min-w-0 max-w-[min(520px,100%)] flex-[1_1_400px] self-start bg-(--zettel) px-4 pb-3 pt-4.5 text-(--schrift) md:px-6 md:pb-5 md:pt-5.5">
          <div className="flex justify-between gap-4 pb-3.5 text-lg font-semibold">
            <span>{monat.titel}</span>
            <span className="tabular-nums">
              {euro(eingegangen)}
              {eingegangen < monat.einnahmen && <span className="font-normal text-(--schrift-leise) max-[429px]:sr-only"> von {euro(monat.einnahmen)}</span>}
            </span>
          </div>
          <ul>
            {mieten.map(({ wohnung, betrag, bezahltAm }) => {
              const zeile = (
                <>
                  <Lampe an={!!bezahltAm} />
                  <span className="flex-1 font-semibold">{wohnung}</span>
                  <span className="whitespace-nowrap text-(--schrift-leise)">
                    {/* Auf schmalen Handys reicht das Datum, die Lampe zeigt den Rest */}
                    {bezahltAm ? <><span className="sr-only min-[430px]:not-sr-only">bezahlt </span>{bezahltAm}</> : betrag ? "offen" : "steht leer"}
                  </span>
                  <span className="min-w-11 text-right md:min-w-[62px] tabular-nums">{betrag > 0 && euro(betrag)}</span>
                </>
              )
              const klasse = "flex items-center gap-2.5 py-3 text-sm max-[350px]:text-xs md:gap-3.5 md:text-base"
              return (
                <li key={wohnung} className="border-t border-(--zettel-linie)">
                  {betrag ? (
                    <label className={cn(klasse, styles.miete)}>
                      <input type="checkbox" className="sr-only" checked={!!bezahltAm} onChange={(e) => onAbhaken(wohnung, e.target.checked)} />
                      {zeile}
                    </label>
                  ) : (
                    <div className={klasse}>{zeile}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <div aria-hidden="true" className={cn(styles.bild, styles.flur)}>
        {mieten.map(({ wohnung, bezahltAm }, i) => !bezahltAm && <div key={wohnung} className={styles.leerfach} style={{ "--fach": i } as Vars} />)}
        <Rohr className={styles.flurRohr} />
      </div>
    </div>
  )
}

function Posteingang({ gewaehlt }: { gewaehlt: number }) {
  const { rechnung, notiz } = MONATE[gewaehlt]
  return (
    <div className={cn(styles.raum, styles.hell, "bg-(--wand)")}>
      <div className={cn(styles.innen, styles.bild, styles.posteingang)}>
        <Rohr className={styles.posteingangRohr} />
        <Rohr className={styles.posteingangFenster} />
        <div className={cn(styles.posteingangText, "flex flex-col gap-5")}>
          <h2 className={cn(UEBERSCHRIFT, "max-w-[9em]")}>Dann kommt die Rechnung</h2>
          <p className={FLIESSTEXT}>Laden Sie die PDF-Datei oder ein Foto hoch. Der Beleg hängt danach direkt an der Buchung, Ihre Notiz auch.</p>
        </div>
        <div className="flex max-w-full flex-col items-end gap-3.5">
          <div className={styles.beleg}>
            <div className="flex justify-between gap-3 text-[15px] text-(--leise)">
              <span>Rechnung</span>
              <span className="tabular-nums">{datumMitJahr(rechnung.tag, gewaehlt)}</span>
            </div>
            <div className="mt-5 text-2xl font-bold leading-tight tracking-[-0.02em]">{rechnung.name}</div>
            <div className="mt-1.5 text-(--leise)">{rechnung.wohnung === "Haus" ? "Ganzes Haus" : rechnung.wohnung}</div>
            <div className="mt-5.5 flex items-baseline justify-between gap-3 border-t-2 border-dashed border-(--stein) pt-3.5">
              <span>Betrag</span>
              <strong className="whitespace-nowrap text-[28px] tracking-[-0.02em] tabular-nums">{euro(-rechnung.betrag)}</strong>
            </div>
          </div>
          <div className="w-[270px] max-w-full bg-(--notiz) px-4.5 py-3.5 leading-snug text-(--schrift)">
            <span className="block text-sm text-(--schrift-leise)">Notiz</span>
            {notiz}
          </div>
        </div>
      </div>
    </div>
  )
}

function Archiv({ monate, gewaehlt, onWahl }: MonatswahlProps) {
  const monat = monate[gewaehlt]
  return (
    <div className={cn(styles.raum, styles.hell, "bg-(--archivwand)")}>
      <div className={styles.innen}>
        <h2 className={cn(UEBERSCHRIFT, "max-w-[13em] flex-[1_1_380px]")}>Jede Buchung findet ihr Fach</h2>
        <p className={cn(FLIESSTEXT, "flex-[1_1_340px] self-end")}>In Mietevo suchen und filtern Sie nach Typ, Jahr, Wohnung und Tags. Die Summe rechnet mit.</p>
        <div role="group" aria-label="Monat im Archiv wählen" className={styles.regal}>
          {MONATE.map((m, i) => (
            <button key={m.monat} type="button" className={styles.ordner} aria-label={m.monat} aria-pressed={i === gewaehlt} onClick={() => onWahl(i)}>
              <span className={styles.ruecken}>
                <span className={styles.etikett}>{m.kurz}</span>
                <span className={styles.griffloch} />
              </span>
            </button>
          ))}
        </div>
        <div className="min-w-0 max-w-full flex-[1_1_500px]">
          <table className="w-full border-collapse">
            <caption className="pb-4.5 text-left text-xl font-semibold">
              Alle Buchungen im {monat.monat}
            </caption>
            <thead className="text-left text-sm text-(--leise) [&_th]:pb-3 [&_th]:pr-3 [&_th]:font-medium [&_th:last-child]:pr-0">
              <tr>
                <th scope="col">Datum</th>
                <th scope="col">Buchung</th>
                <th scope="col" className="hidden md:table-cell">Wohnung</th>
                <th scope="col" className="text-right">Betrag</th>
              </tr>
            </thead>
            <tbody className="[&_td]:py-3 [&_td]:pr-3 [&_td:last-child]:pr-0">
              {monat.buchungen.map((b) => (
                <tr key={`${b.name}-${b.wohnung}`} className="border-t border-(--linie)">
                  <td className="tabular-nums">{datum(b.tag, b.bezahltIm ?? gewaehlt)}</td>
                  <td className="font-semibold">{b.name}</td>
                  <td className="hidden text-(--leise) md:table-cell">{b.wohnung}</td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums">{euroMitVorzeichen(b.betrag)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-3 border-(--schiefer) font-bold [&>*]:py-3.5">
                <th scope="row" colSpan={2} className="text-left">Summe</th>
                <td className="hidden md:table-cell" />
                <td className="whitespace-nowrap text-right tabular-nums">{euroMitVorzeichen(monat.rest)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="mt-2.5 text-sm text-(--leise)">Alle Zahlen sind Beispieldaten.</p>
        </div>
        <div aria-hidden="true" className={cn(styles.bild, styles.archiv)} />
      </div>
    </div>
  )
}

function Maschinenraum({ monate, gewaehlt, onWahl }: MonatswahlProps) {
  const { bisher, durchschnitt, prognose } = jahresstand(monate, gewaehlt)
  return (
    <div className={cn(styles.raum, "bg-(--maschinenwand) text-(--schrift)")}>
      <div className={cn(styles.innen, "pb-10!")}>
        <div className="flex flex-[1_1_330px] flex-col gap-5">
          <h2 className={cn(UEBERSCHRIFT, "max-w-[10em]")}>Unten kommt eine Zahl heraus</h2>
          <p className={cn(FLIESSTEXT, "text-(--schrift-leise)")}>Aus den Buchungen werden Diagramme, ein Durchschnitt je Monat und eine Schätzung für das ganze Jahr.</p>
        </div>
        <div role="group" aria-label="Was je Monat übrig bleibt" className={cn(styles.tanks, "min-w-0 max-w-full flex-[1.35_1_440px]")}>
          {monate.map((m, i) => {
            const geschaetzt = i > gewaehlt
            const wert = geschaetzt ? durchschnitt : m.rest
            return (
              <button
                key={m.monat}
                type="button"
                className={styles.tank}
                aria-label={`${m.monat}: ${geschaetzt ? "geschätzt" : "bleibt übrig"} ${euro(wert)}`}
                aria-pressed={i === gewaehlt}
                onClick={() => onWahl(i)}
              >
                <span className={styles.glas}>
                  <span className={styles.fuellung} data-geschaetzt={geschaetzt} style={{ "--stand": `${(begrenzt(wert / GLAS_VOLL) * 100).toFixed(1)}%` } as Vars} />
                </span>
                {m.kurz}
              </button>
            )
          })}
        </div>
        <dl className="flex flex-[1_1_100%] flex-wrap justify-between gap-x-10 gap-y-5 border-t-2 border-(--trenner) pt-6">
          <Zahl klein name={gewaehlt ? `Januar bis ${MONATE[gewaehlt].monat}` : "Januar"} wert={bisher} />
          <Zahl klein name="Durchschnitt je Monat" wert={durchschnitt} />
          <Zahl klein betont name="Voraussichtlich im Jahr" wert={prognose} />
        </dl>
      </div>
      <div aria-hidden="true" className={cn(styles.bild, styles.maschinenraum)} />
    </div>
  )
}

/**
 * Funktionsseite "Finanzverwaltung" als Geschichte: Die Buchungen eines Monats fallen per Rohrpost von der Straße durch
 * Hausflur, Posteingang, Archiv und Maschinenraum bis zur Steuerberatung. Alle Räume zeigen den gewählten Monat.
 */
export default function FinanzGeschichte() {
  const [gewaehlt, setGewaehlt] = useState(2)
  const [mietstand, setMietstand] = useState<Mietstand>({})
  const monate = useMemo(() => mitMietstand(mietstand), [mietstand])
  const monat = monate[gewaehlt]
  const abhaken = (wohnung: string, bezahlt: boolean) => {
    const heute = new Date()
    setMietstand((bisher) => ({
      ...bisher,
      [mietSchluessel(gewaehlt, wohnung)]: bezahlt ? { tag: heute.getDate(), monat: heute.getMonth() } : "offen",
    }))
  }

  return (
    <div className={styles.welt}>
      <section className="bg-(--himmel) text-(--schrift)">
        <div className="mx-auto max-w-[1360px] px-5 pb-6 pt-36 text-center md:px-10 md:pt-44">
          <h1 className="mx-auto max-w-[13em] text-[clamp(2.5rem,4.9vw,4.375rem)] font-extrabold leading-[1.02] tracking-[-0.045em] text-balance">
            Sehen Sie, was jeden Monat übrig bleibt.
          </h1>
          <p className="mx-auto mt-5 max-w-[34em] text-lg leading-relaxed text-balance text-(--schrift-leise) md:text-xl">
            Finanzverwaltung für Vermieter: Mieten, Rechnungen und Belege an einem Ort, ausgewertet nach Monat und Jahr.
          </p>
          <Aufrufe className="mt-8 justify-center" />
        </div>
        <Strasse monate={monate} gewaehlt={gewaehlt} onWahl={setGewaehlt} />
      </section>

      <section className={cn(styles.erde, styles.schicht0)}>
        <div className={cn(styles.raum, "bg-(--tafel) text-(--schrift)")}>
          <div aria-live="polite" aria-atomic="true" className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 px-[clamp(20px,4.6vw,60px)] pt-9">
            <strong className="flex-[1_1_240px] text-[clamp(1.75rem,3vw,2.75rem)] leading-[1.1] tracking-[-0.03em]">{monat.titel}</strong>
            <dl className="flex flex-wrap gap-x-6 gap-y-5 md:gap-x-13">
              <Zahl name="Einnahmen" wert={monat.einnahmen} />
              <Zahl name="Ausgaben" wert={monat.ausgaben} />
              <Zahl name="Bleibt übrig" wert={monat.rest} betont />
            </dl>
          </div>
          <p className="max-w-[44em] px-[clamp(20px,4.6vw,60px)] pb-10 pt-7 text-lg leading-relaxed text-(--schrift-leise)">
            Über der Erde steht, was reinkommt. Im Keller liegt, was rausgeht. Folgen Sie der Rohrpost nach unten, dann sehen Sie, was dazwischen passiert.
          </p>
        </div>
      </section>
      <Schacht nr={0} />
      <section className={cn(styles.erde, styles.schicht1)}>
        <Hausflur gewaehlt={gewaehlt} mietstand={mietstand} onAbhaken={abhaken} />
      </section>
      <Schacht nr={1} />
      <section className={cn(styles.erde, styles.schicht2)}>
        <Posteingang gewaehlt={gewaehlt} />
      </section>
      <Schacht nr={2} />
      <section className={cn(styles.erde, styles.schicht3)}>
        <Archiv monate={monate} gewaehlt={gewaehlt} onWahl={setGewaehlt} />
      </section>
      <Schacht nr={3} />
      <section className={cn(styles.erde, styles.schicht4)}>
        <Maschinenraum monate={monate} gewaehlt={gewaehlt} onWahl={setGewaehlt} />
      </section>

      <section className={cn(styles.unterseite, "text-(--schrift)")}>
        <WegInsBuero />
        <div className={cn(styles.abschluss, "flex flex-col gap-5")}>
          <h2 className={UEBERSCHRIFT}>Und einmal im Jahr geht alles raus</h2>
          <p className={cn(FLIESSTEXT, "text-(--schrift-leise)")}>
            Buchungen auswählen, als CSV exportieren und an die Steuerberatung geben. Fangen Sie am besten mit diesem Monat an.
          </p>
          <Aufrufe className="mt-2 max-[1100px]:justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
          <p className="text-sm text-(--schrift-leise)">{PREVIEW_PHASE_COPY.pricingNote}</p>
        </div>
      </section>
    </div>
  )
}
