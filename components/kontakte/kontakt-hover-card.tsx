"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { Mail, MapPin, Phone, Tag, UserRound } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { ANREDE_OPTIONEN } from "@/lib/personen"
import type { KontaktZeile } from "@/app/kontakte-actions"

// Hover-Karte der Kontakte-Tabelle: eine einzige, geteilte Karte pro Tabelle statt einer Radix-HoverCard je Zelle.
// Solange nichts gehovert wird, ist nichts gemountet (nur Event-Handler am <tbody>). Die Karte erscheint nur an Zellen,
// deren Text wirklich abgeschnitten ist (scrollWidth > clientWidth), per Maus/Stift nach kurzer Verzögerung und per
// Tastaturfokus auf eine Zeile bzw. ihre Aktionen. Escape schließt sie (Radix). Auf Touch-Geräten gibt es keinen
// Hover: dort bleibt es beim Zeilenklick. Keine Transform-/Blur-Animationen.

const OPEN_DELAY_MS = 350
const CLOSE_DELAY_MS = 120

const ANREDE_LABEL = new Map(ANREDE_OPTIONEN.map((option) => [option.value, option.label]))

function InfoRow({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <span className="sr-only">{label}: </span>
        <span className="break-words text-foreground">{children}</span>
      </div>
    </div>
  )
}

/** "12345 Beispielstadt" aus PLZ und Ort; fehlt eines von beiden, steht nur das andere da. */
export function kontaktPlzOrt(kontakt: Pick<KontaktZeile, "plz" | "ort">): string {
  return [kontakt.plz?.trim(), kontakt.ort?.trim()].filter(Boolean).join(" ")
}

export function KontaktHoverCardBody({ kontakt }: { kontakt: KontaktZeile }) {
  const anrede = kontakt.anrede !== "keine_angabe" ? ANREDE_LABEL.get(kontakt.anrede) : undefined
  const plzOrt = kontaktPlzOrt(kontakt)
  const strasse = kontakt.strasse?.trim()
  const rollen = [kontakt.istMieter && "Mieter", kontakt.istBewerber && "Bewerber"].filter(Boolean).join(", ")
  return (
    <div className="flex flex-col gap-3 p-3 text-sm" data-testid="kontakt-hover-card">
      <p className="min-w-0 break-words font-medium leading-snug">{kontakt.anzeigename}</p>
      <div className="flex flex-col gap-1.5">
        {anrede && <InfoRow icon={UserRound} label="Anrede">{anrede}</InfoRow>}
        {kontakt.email && <InfoRow icon={Mail} label="E-Mail">{kontakt.email}</InfoRow>}
        {kontakt.telefon && <InfoRow icon={Phone} label="Telefon">{kontakt.telefon}</InfoRow>}
        {(strasse || plzOrt) && (
          <InfoRow icon={MapPin} label="Anschrift">
            {strasse}
            {strasse && plzOrt && <br />}
            {plzOrt}
          </InfoRow>
        )}
        {rollen && <InfoRow icon={Tag} label="Rollen">{rollen}</InfoRow>}
      </div>
    </div>
  )
}

const anchorOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-hover-anchor]") : null

const isTruncated = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1

interface HoverTarget {
  kontaktId: string
  /** Verankerung: Zelle + Position, damit beim Wechsel der Zelle neu positioniert wird. */
  key: string
  rect: { left: number; top: number; width: number; height: number }
}

/**
 * Liefert die Handler für das <tbody> (Zeilen tragen data-kontakt-id, abschneidbare Zellen data-hover-anchor) und die
 * Karte selbst (null, solange nichts gehovert wird; unterhalb der Tabelle rendern, nicht in der Zeile).
 */
export function useKontaktHoverCard({ kontakte }: { kontakte: KontaktZeile[] }) {
  const [target, setTarget] = useState<HoverTarget | null>(null)
  const openRef = useRef(false)
  const hoveredRef = useRef<HTMLElement | null>(null)
  const openTimer = useRef<number | undefined>(undefined)
  const closeTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    openRef.current = target !== null
  }, [target])

  const clearTimers = useCallback(() => {
    window.clearTimeout(openTimer.current)
    window.clearTimeout(closeTimer.current)
  }, [])

  const show = useCallback((el: HTMLElement, delay: number) => {
    const kontaktId = el.closest<HTMLElement>("tr[data-kontakt-id]")?.dataset.kontaktId
    if (!kontaktId) return
    clearTimers()
    const open = () => {
      const r = el.getBoundingClientRect()
      setTarget({ kontaktId, key: `${kontaktId}:${el.dataset.hoverAnchor ?? ""}`, rect: { left: r.left, top: r.top, width: r.width, height: r.height } })
    }
    if (delay === 0) open()
    else openTimer.current = window.setTimeout(open, delay)
  }, [clearTimers])

  const hide = useCallback((delay: number) => {
    clearTimers()
    closeTimer.current = window.setTimeout(() => setTarget(null), delay)
  }, [clearTimers])

  useEffect(() => clearTimers, [clearTimers])

  // Verschwindet die Zeile (Filter, Löschen, Suche), verschwindet auch die Karte
  useEffect(() => {
    setTarget((current) => (current && !kontakte.some((k) => k.id === current.kontaktId) ? null : current))
  }, [kontakte])

  // Die Karte hängt an einer festen Position: beim Scrollen/Größenändern schließen statt falsch stehen zu bleiben
  useEffect(() => {
    if (!target) return
    const close = () => setTarget(null)
    window.addEventListener("scroll", close, true)
    window.addEventListener("resize", close)
    return () => {
      window.removeEventListener("scroll", close, true)
      window.removeEventListener("resize", close)
    }
  }, [target])

  const tbodyProps = {
    onPointerOver: (e: React.PointerEvent) => {
      if (e.pointerType === "touch") return
      const el = anchorOf(e.target)
      if (!el || hoveredRef.current === el) return
      hoveredRef.current = el
      if (!isTruncated(el)) return hide(CLOSE_DELAY_MS)
      show(el, openRef.current ? 0 : OPEN_DELAY_MS)
    },
    onPointerOut: (e: React.PointerEvent) => {
      const el = anchorOf(e.target)
      if (!el || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return
      if (hoveredRef.current === el) hoveredRef.current = null
      hide(CLOSE_DELAY_MS)
    },
    // Tastatur: Fokus auf die Zeile oder ihre Aktionen zeigt die Karte, wenn in der Zeile etwas abgeschnitten ist
    onFocus: (e: React.FocusEvent) => {
      const el = e.target as HTMLElement
      let focusVisible = false
      try { focusVisible = el.matches(":focus-visible") } catch { /* ältere Engines */ }
      if (!focusVisible) return
      const row = el.closest<HTMLElement>("tr[data-kontakt-id]")
      const anchors = row ? Array.from(row.querySelectorAll<HTMLElement>("[data-hover-anchor]")) : []
      const name = anchors.find((a) => a.dataset.hoverAnchor === "name")
      if (name && anchors.some(isTruncated)) show(name, 0)
    },
    onBlur: () => hide(CLOSE_DELAY_MS),
  }

  const kontakt = target ? kontakte.find((k) => k.id === target.kontaktId) : undefined
  const card = target && kontakt ? (
    <HoverCard key={target.key} open onOpenChange={(open) => { if (!open) setTarget(null) }} openDelay={0} closeDelay={CLOSE_DELAY_MS}>
      {/* Unsichtbarer Anker über der Zelle (Radix 1.1 kennt kein Anchor-Teil) */}
      <HoverCardTrigger asChild>
        <span
          aria-hidden="true"
          style={{ position: "fixed", left: target.rect.left, top: target.rect.top, width: target.rect.width, height: target.rect.height, pointerEvents: "none", visibility: "hidden" }}
        />
      </HoverCardTrigger>
      <HoverCardContent
        align="start"
        className="w-80 max-w-[calc(100vw-2rem)] rounded-xl p-0"
        // Keine Ein-/Ausblend-Animation der Basis-Karte (zoom/slide = transform): sie erscheint und verschwindet direkt
        style={{ animation: "none" }}
        onPointerEnter={() => window.clearTimeout(closeTimer.current)}
        onClick={(e) => e.stopPropagation()}
      >
        <KontaktHoverCardBody kontakt={kontakt} />
      </HoverCardContent>
    </HoverCard>
  ) : null

  return { tbodyProps, card }
}
