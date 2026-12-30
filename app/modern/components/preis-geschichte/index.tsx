"use client"

import { useFeatureFlagEnabled } from "posthog-js/react"
import { useSyncExternalStore, useState } from "react"
import { BRAND_NAME, INFO_EMAIL, POSTHOG_FEATURE_FLAGS, ROUTES } from "@/lib/constants"
import { IS_PREVIEW_PHASE, PREVIEW_FREE_UNIT_LIMIT, PREVIEW_PHASE_COPY } from "@/lib/constants/preview-phase"
import { trackBillingCycleChanged, trackCTAClicked, trackPricingPlanSelected } from "@/lib/posthog-landing-events"
import type { PlanStatus } from "@/lib/stripe-plan-status"
import { cn } from "@/lib/utils"
import type { Profile } from "@/types/supabase"
import { Streifen, Wahl } from "../pixel-geschichte/bausteine"
import seite from "../pixel-geschichte/seite.module.css"
import { FLIESSTEXT, UEBERSCHRIFT, ZWISCHENTITEL, type Vars } from "../pixel-geschichte/stil"
import { Aufrufe, Kopf } from "../pixel-geschichte/teile"
import basis from "../pixel-geschichte/welt.module.css"
import { WaitlistButton } from "../waitlist-button"
import { FAQ } from "./faq"
import { istKostenlos, preis, preisangabe, useTarife, type Plan, type Tarif } from "./plaene"
import styles from "./preis-geschichte.module.css"
import { Tarifhaus } from "./tarifhaus"

const TEXT = cn(FLIESSTEXT, "text-pretty text-(--schrift-leise)")
const KLEIN = "text-[15px] leading-normal text-(--zusatz)"
const GROSS = "text-[clamp(1.75rem,3vw,2.625rem)] font-extrabold leading-none tracking-[-0.04em] whitespace-nowrap"
/** So viele Wohnungen zeigt das Haus auf der Baustelle, eine mehr steht für "mehr als" */
const HAUS_VOLL = 25
const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"]
const ZAHLWORT = ["", "einen Monat", "zwei Monate", "drei Monate", "vier Monate"]

const LAEUFT = "Wird verarbeitet..."

const wohnungen = (anzahl: number) => (anzahl === 1 ? "1 Wohnung" : `${anzahl} Wohnungen`)

const NICHT_BUCHBAR: Record<Exclude<PlanStatus, "active">, string> = {
  preview: "Noch nicht buchbar",
  paused: "Neuanmeldungen pausiert",
  inactive: "Nicht verfügbar",
}

interface PreisGeschichteProps {
  onSelectPlan: (priceId: string) => void
  userProfile: Profile | null
  /** Ein Checkout läuft gerade */
  isLoading?: boolean
}

/** Beschriftung des Knopfs an einem Tarif und ob er sich drücken lässt */
function knopfZustand({ status }: Tarif, plan: Plan, profil: Profile | null, laeuft: boolean) {
  const abonniert = profil?.stripe_subscription_status === "active" || profil?.stripe_subscription_status === "trialing"
  const eigener = abonniert && plan.priceId === profil?.stripe_price_id
  // Wer den Tarif schon hat, kommt auch dann noch in die Verwaltung, wenn er nicht mehr buchbar ist
  if (status !== "active" && !eigener) return { text: NICHT_BUCHBAR[status], gesperrt: true }
  if (laeuft) return { text: LAEUFT, gesperrt: true }
  if (abonniert) return { text: eigener ? "Abonnement verwalten" : "Tarif wechseln", gesperrt: false }
  if (plan.price === 0) return { text: "Kostenlos nutzen", gesperrt: false }
  // Die kostenlose Testphase gibt es nur beim ersten Abonnement
  return { text: profil?.stripe_price_id ? "Abo auswählen" : "Kostenlos testen", gesperrt: false }
}

function Baustelle({ menge }: { menge: number }) {
  const voll = Math.min(menge, HAUS_VOLL)
  const stockwerke = Math.ceil(voll / 5)
  return (
    <div className={styles.szene}>
      <div
        role="img"
        aria-label={`Baustelle: ein Haus mit ${stockwerke} ${stockwerke === 1 ? "Stockwerk" : "Stockwerken"}, ${voll} Fenster ${voll === 1 ? "ist" : "sind"} hell`}
        className={styles.film}
        style={{ "--stockwerke": stockwerke } as Vars}
      >
        <span className={styles.seil} />
        {[0, 1, 2, 3, 4].map((e) => {
          const hell = Math.max(0, Math.min(5, voll - e * 5))
          return (
            <div key={e} className={styles.stock} data-da={e < stockwerke} style={{ "--e": e, "--hell": hell } as Vars}>
              <span data-voll={hell === 5} />
            </div>
          )
        })}
        <div className={styles.dach} />
      </div>
    </div>
  )
}

function Regler({ menge, onMenge }: { menge: number; onMenge: (menge: number) => void }) {
  const zuGross = menge > HAUS_VOLL
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <label htmlFor="menge" className="text-[17px] font-semibold">Wie viele Wohnungen verwalten Sie?</label>
        <output htmlFor="menge" className="whitespace-nowrap text-[clamp(1.5rem,2.1vw,1.875rem)] font-extrabold leading-tight tracking-[-0.03em]">
          {zuGross ? `über ${HAUS_VOLL}` : menge}
        </output>
      </div>
      <input
        id="menge"
        type="range"
        min={1}
        max={HAUS_VOLL + 1}
        value={menge}
        onChange={(e) => onMenge(Number(e.target.value))}
        aria-valuetext={zuGross ? `Mehr als ${HAUS_VOLL} Wohnungen` : wohnungen(menge)}
        className={styles.regler}
      />
      <div aria-hidden="true" className="flex justify-between text-sm text-(--zusatz)">
        <span>1</span>
        <span>mehr als {HAUS_VOLL}</span>
      </div>
    </div>
  )
}

/** Was der passende Tarif nach der Vorschau-Phase kosten soll */
function spaeterePreise(tarif: Tarif, plan: Plan) {
  if (istKostenlos(tarif)) return "Auch später voraussichtlich kostenlos"
  return `Später voraussichtlich ${preisangabe(plan, "preview")} im ${plan.interval === "year" ? "Jahr" : "Monat"}`
}

interface ErgebnisProps {
  passend: Tarif | undefined
  onStart: () => void
  /** Ein Checkout läuft gerade */
  laeuft: boolean
}

function Ergebnis({ passend, onStart, laeuft }: ErgebnisProps) {
  const plan = passend && (passend.monatlich ?? passend.jaehrlich)
  const heute = IS_PREVIEW_PHASE ? preis(0) : plan ? preis(plan.price, plan.currency) : "…"
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <p className="flex items-baseline gap-3">
          <span className={KLEIN}>{IS_PREVIEW_PHASE ? "Heute" : (passend?.name ?? "Ihr Tarif")}</span>
          <strong className="text-[2.75rem] font-extrabold leading-none tracking-[-0.04em] whitespace-nowrap">{heute}</strong>
        </p>
        <button type="button" disabled={laeuft} onClick={onStart} className={cn(styles.waehlen, "mt-0! w-auto! px-6!")}>{laeuft ? LAEUFT : PREVIEW_PHASE_COPY.ctaLabel}</button>
      </div>
      {IS_PREVIEW_PHASE && <p className={cn(KLEIN, "min-h-[1.5em]")}>{passend && plan && spaeterePreise(passend, plan)}</p>}
    </>
  )
}

function Rechner({ menge, onMenge, ...ergebnis }: ErgebnisProps & { menge: number; onMenge: (menge: number) => void }) {
  return (
    <div className={cn(seite.kasten, styles.rechner)}>
      <Regler menge={menge} onMenge={onMenge} />
      <div aria-live="polite" className="flex min-h-36 flex-col justify-center gap-2">
        {menge > HAUS_VOLL ? (
          <>
            <p className="text-lg leading-snug">
              <strong>Dafür gibt es noch keinen Tarif.</strong> Schreiben Sie uns, wie viele es sind.
            </p>
            <a href={`mailto:${INFO_EMAIL}`} className={seite.verweis}>Kontakt aufnehmen</a>
          </>
        ) : (
          <Ergebnis {...ergebnis} />
        )}
      </div>
    </div>
  )
}

interface TarifeProps extends PreisGeschichteProps {
  laden: ReturnType<typeof useTarife>
  passend: Tarif | undefined
}

function Tarife({ laden: { tarife, laedt, fehler, laden }, passend, onSelectPlan, userProfile, isLoading = false }: TarifeProps) {
  const [jaehrlich, setJaehrlich] = useState(false)

  if (laedt) {
    return (
      <div data-testid="pricing-skeleton" role="status" aria-label="Tarife werden geladen" className={styles.tarife}>
        {[2, 5, 10, 25].map((groesse) => (
          <div key={groesse} className={styles.tarif}>
            <Tarifhaus wohnungen={groesse} />
            <div className={cn(styles.zettel, "min-h-[21rem]")}>
              <span className="h-8 w-2/3 bg-(--balken)" />
              <span className="h-10 w-1/2 bg-(--balken)" />
              <span className="h-24 bg-(--balken)" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (fehler || tarife.length === 0) {
    return (
      <div role={fehler ? "alert" : undefined} className={cn(seite.kasten, "mt-14 flex flex-col items-start gap-4")}>
        <h3 className={ZWISCHENTITEL}>{fehler ? "Verbindung fehlgeschlagen" : "Keine Tarife verfügbar"}</h3>
        <p className={TEXT}>
          {fehler ? "Die Preise ließen sich gerade nicht laden. Prüfen Sie Ihre Internetverbindung oder versuchen Sie es später noch einmal." : "Im Moment ist kein Tarif verfügbar. Schauen Sie bitte später noch einmal vorbei."}
        </p>
        <button type="button" onClick={laden} className={seite.taste}>{fehler ? "Erneut versuchen" : "Aktualisieren"}</button>
      </div>
    )
  }

  const wechseln = (nr: number) => {
    const jahr = nr === 1
    if (jahr === jaehrlich) return
    trackBillingCycleChanged(jaehrlich ? "yearly" : "monthly", jahr ? "yearly" : "monthly")
    setJaehrlich(jahr)
  }

  return (
    <>
      <Wahl name="Zahlweise wählen" optionen={["Monatlich", "Jährlich"]} gewaehlt={jaehrlich ? 1 : 0} onWahl={wechseln} className="mt-8" />
      <ul aria-label="Tarife" className={styles.tarife}>
        {tarife.map((tarif) => {
          const kostenlos = istKostenlos(tarif)
          // Den kostenlosen Tarif gibt es nur einmal, er bleibt beim Umschalten stehen
          const plan = (jaehrlich ? tarif.jaehrlich : tarif.monatlich) ?? (kostenlos ? (tarif.monatlich ?? tarif.jaehrlich) : null)
          if (!plan) return null
          const { text, gesperrt } = knopfZustand(tarif, plan, userProfile, isLoading)
          const { grenze, spaeter, speicher, merkmale } = tarif
          return (
            <li key={tarif.name} data-plan-status={tarif.status} data-passt={tarif === passend} className={styles.tarif}>
              <Tarifhaus wohnungen={spaeter} />
              <div className={styles.zettel}>
                <h3 className={cn(ZWISCHENTITEL, "hyphens-none max-md:text-xl")}>{tarif.name}</h3>
                <p>
                  <strong className={GROSS}>{preisangabe(plan, tarif.status)}</strong>
                  <span className={cn(KLEIN, "mt-2 block")}>{kostenlos ? "heute und später" : plan.interval === "year" ? "im Jahr" : "im Monat"}</span>
                </p>
                <ul>
                  <li>{grenze === null ? "Beliebig viele Wohnungen" : spaeter !== null && spaeter < grenze ? `Heute bis zu ${grenze} Wohnungen, später bis zu ${spaeter}` : `Bis zu ${grenze} Wohnungen`}</li>
                  <li>{speicher ? `${speicher} für Dokumente` : "Ohne Dokumentenablage"}</li>
                  {merkmale.map((merkmal) => (
                    <li key={merkmal}>{merkmal}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={gesperrt}
                  className={styles.waehlen}
                  onClick={() => {
                    trackPricingPlanSelected(tarif.name, plan.priceId, plan.interval === "year" ? "yearly" : "monthly", plan.price / 100, plan.currency)
                    onSelectPlan(plan.priceId)
                  }}
                >
                  {text}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {(IS_PREVIEW_PHASE || !userProfile?.stripe_price_id) && <p className="mt-8 text-[17px] text-(--schrift-leise)">{PREVIEW_PHASE_COPY.pricingNote}</p>}
    </>
  )
}

/** Zwölf Monate als Fenster, die gesparten leuchten. Zeigt nur Tarife, bei denen der Jahrespreis etwas spart. */
function Jahr({ tarife }: { tarife: Tarif[] }) {
  const [gewaehlt, setGewaehlt] = useState(1)
  const mitJahr = tarife.flatMap(({ name, monatlich, jaehrlich, status }) => {
    const gespart = monatlich?.price && jaehrlich ? Math.floor(12 - jaehrlich.price / monatlich.price) : 0
    return monatlich && jaehrlich && ZAHLWORT[gespart] ? [{ name, monat: monatlich, jahr: jaehrlich, status, gespart }] : []
  })
  const tarif = mitJahr[Math.min(gewaehlt, mitJahr.length - 1)]
  if (!tarif) return null
  const { name, monat, jahr, status, gespart } = tarif
  return (
    <section className={cn(seite.abschnitt, seite.warm)}>
      <div className={cn(seite.breite, seite.zwei)}>
        <div className="flex flex-col items-start gap-5">
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Wer jährlich zahlt, spart {ZAHLWORT[gespart]}</h2>
          <p className={cn(TEXT, "min-h-[3.3em]")} aria-live="polite">
            Der Tarif {name} kostet dann {preisangabe(jahr, status)} im Jahr statt {preis(monat.price * 12, monat.currency)}.
          </p>
          <Wahl name="Tarif wählen" optionen={mitJahr.map((t) => t.name)} gewaehlt={mitJahr.indexOf(tarif)} onWahl={setGewaehlt} />
        </div>
        <ol aria-label="Zahlung je Monat" className={styles.jahr}>
          {MONATE.map((kurz, i) => {
            const frei = i >= 12 - gespart
            return (
              <li key={kurz} className={styles.monat} data-frei={frei}>
                <span>{kurz}</span>
                <strong className="whitespace-nowrap text-[17px] md:text-xl">{preis(frei ? 0 : monat.price, monat.currency)}</strong>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

const FUNKTIONEN = [
  ["Wohnungen und Mieter", "Wer wohnt wo, seit wann und zu welcher Miete."],
  ["Finanzen", "Einnahmen und Ausgaben je Wohnung, Mieten zum Abhaken."],
  ["Betriebskosten", "Kosten verteilen und für jeden Mieter ein PDF erstellen."],
  ["Zähler", "Stände eintragen und mit der letzten Ablesung vergleichen."],
  ["Aufgaben", "Mit Termin im Kalender, bis sie erledigt sind."],
  ["Export", "Häuser, Mieter, Finanzen und Zähler als CSV, Excel oder JSON."],
] as const

function Warteliste() {
  return (
    <div className={cn(basis.welt, seite.seite, "text-(--schrift)")}>
      <div className="bg-(--himmel)">
        <Kopf titel="Exklusiver Zugang" statt={<div className="mt-8 flex justify-center"><WaitlistButton /></div>}>
          Wir rollen {BRAND_NAME} schrittweise aus. Sichern Sie sich Ihren Platz auf der Warteliste, die Anmeldung ist unverbindlich.
        </Kopf>
        <Baustelle menge={12} />
      </div>
    </div>
  )
}

const ohneAbo = () => () => {}

/** Preisseite: Der Regler baut das Haus, darunter stehen die Tarife aus Stripe. */
export default function PreisGeschichte(props: PreisGeschichteProps) {
  const [menge, setMenge] = useState(12)
  const laden = useTarife("Pricing")
  // Das Flag steht erst im Browser fest: Der erste Render muss zum statischen HTML passen
  const imBrowser = useSyncExternalStore(ohneAbo, () => true, () => false)
  const warteliste = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_WAITLIST_BUTTON)
  if (imBrowser && warteliste) return <Warteliste />

  const { tarife } = laden
  const passend = menge > HAUS_VOLL ? undefined : tarife.find(({ spaeter }) => spaeter === null || menge <= spaeter)
  const starten = () => {
    trackCTAClicked("hero", PREVIEW_PHASE_COPY.ctaLabel)
    const tarif = IS_PREVIEW_PHASE ? tarife.find(istKostenlos) : passend
    const plan = tarif?.status === "active" ? (tarif.monatlich ?? tarif.jaehrlich) : null
    if (plan) props.onSelectPlan(plan.priceId)
    else window.location.assign(ROUTES.LOGIN)
  }

  return (
    <div className={cn(basis.welt, seite.seite, "text-(--schrift) tabular-nums")}>
      <div className="bg-(--himmel)">
        <Kopf titel={PREVIEW_PHASE_COPY.preisseite.titel} statt={<Rechner menge={menge} onMenge={setMenge} passend={passend} onStart={starten} laeuft={props.isLoading ?? false} />}>
          {PREVIEW_PHASE_COPY.preisseite.satz}
        </Kopf>
        <Baustelle menge={menge} />
      </div>
      <section id="pricing" className={cn(seite.abschnitt, seite.ende)}>
        <div className={seite.breite}>
          <div className="flex flex-col gap-5">
            <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>{IS_PREVIEW_PHASE ? "Später entscheidet die Größe" : "Es entscheidet die Größe"}</h2>
            <p className={TEXT}>
              Alle Tarife haben dieselben Funktionen. Sie unterscheiden sich in der Zahl der Wohnungen, im Platz für Dokumente und beim Support.
              {tarife.some(({ status }) => status === "preview") && " Die Preise sind vorläufig."}
            </p>
          </div>
          <Tarife {...props} laden={laden} passend={passend} />
        </div>
      </section>
      <Jahr tarife={tarife} />
      <section className={cn(seite.abschnitt, seite.grund1)}>
        <div className={seite.breite}>
          <h2 className={UEBERSCHRIFT}>Das ist in jedem Tarif drin</h2>
          <ul className={cn(seite.reihe, "mt-12")} style={{ "--n": 3 } as Vars}>
            {FUNKTIONEN.map(([name, text], i) => (
              <li key={name} className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-5 gap-y-1.5">
                <span aria-hidden="true" className={styles.zeichen} style={{ "--nr": i } as Vars} />
                <h3 className="text-[22px] font-bold leading-tight tracking-[-0.02em]">{name}</h3>
                <p className={TEXT}>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <FAQ />
      <section className={cn(seite.abschnitt, seite.mitStreifen, seite.ende)}>
        <div className={cn(seite.breite, "flex flex-col items-center gap-5 text-center")}>
          <h2 className={cn(UEBERSCHRIFT, "max-w-[13em]")}>Der Schlüssel liegt bereit</h2>
          <p className={cn(TEXT, "text-balance")}>Konto anlegen, erste Wohnung eintragen, umsehen. {IS_PREVIEW_PHASE && `Für bis zu ${PREVIEW_FREE_UNIT_LIMIT} Wohnungen zahlen Sie heute nichts.`}</p>
          <Aufrufe zweiter={{ text: "Erst einmal umsehen", href: ROUTES.LANDING }} className="mt-2 justify-center" onKlick={(text) => trackCTAClicked("bottom_cta", text)} />
        </div>
        <Streifen bild={styles.schluessel} hoehe={104} beschreibung="Schlüsselübergabe vor der Haustür, daneben Umzugskisten mit Kater" />
        <div className="h-18" />
      </section>
    </div>
  )
}
