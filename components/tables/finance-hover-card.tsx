"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { CalendarDays, Euro, Home, Paperclip, StickyNote, Tag } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { formatCurrency } from "@/utils/format"

// Hover-Karte der Transaktionen-Tabelle: eine einzige, geteilte Karte pro Tabelle statt einer Radix-HoverCard je Zelle.
// Solange nichts gehovert wird, ist nichts gemountet (nur drei Event-Handler am <tbody>). Die Karte erscheint nur an
// Zellen, deren Text wirklich abgeschnitten ist (scrollWidth > clientWidth), per Maus/Stift nach kurzer Verzögerung und
// per Tastaturfokus auf einer Zeile (Zeile, Checkbox oder Aktionen), wenn in ihr etwas abgeschnitten ist. Escape schließt
// sie (Radix). Auf Touch-Geräten gibt es keinen Hover: dort bleibt es beim Zeilenklick.
// Keine Transform-/Blur-Animationen.

const OPEN_DELAY_MS = 350
const CLOSE_DELAY_MS = 120

/** Die Felder einer Transaktion, die die Karte zeigt. */
export interface FinanceHoverData {
  id: string
  name: string
  datum?: string
  betrag: number
  ist_einnahmen: boolean
  notiz?: string
  tags?: string[] | null
  dokument_id?: string | null
  Wohnungen?: { name: string }
}

/** "2024-03-01" -> "01.03.2024"; alles andere unverändert. */
export function formatFinanceDate(value?: string | null): string {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value ?? ""
}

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

export function FinanceHoverCardBody({ finance }: { finance: FinanceHoverData }) {
  const tags = finance.tags ?? []
  return (
    <div className="flex flex-col gap-3 p-3 text-sm" data-testid="finance-hover-card">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words font-medium leading-snug">{finance.name}</p>
        <span
          className={
            finance.ist_einnahmen
              ? "shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400"
              : "shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-900/30 dark:text-red-400"
          }
        >
          {finance.ist_einnahmen ? "Einnahme" : "Ausgabe"}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {finance.Wohnungen?.name && <InfoRow icon={Home} label="Wohnung">{finance.Wohnungen.name}</InfoRow>}
        {finance.datum && <InfoRow icon={CalendarDays} label="Datum">{formatFinanceDate(finance.datum)}</InfoRow>}
        <InfoRow icon={Euro} label="Betrag"><span className="tabular-nums">{formatCurrency(finance.betrag)}</span></InfoRow>
        {tags.length > 0 && <InfoRow icon={Tag} label="Tags">{tags.join(", ")}</InfoRow>}
        {finance.dokument_id && <InfoRow icon={Paperclip} label="Dokument">angehängt</InfoRow>}
        {finance.notiz && (
          <InfoRow icon={StickyNote} label="Notiz"><span className="line-clamp-3 whitespace-pre-line">{finance.notiz}</span></InfoRow>
        )}
      </div>
    </div>
  )
}

const anchorOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-hover-anchor]") : null

const isTruncated = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1

interface HoverTarget {
  financeId: string
  /** Verankerung: Zelle + Position, damit beim Wechsel der Zelle neu positioniert wird. */
  key: string
  rect: { left: number; top: number; width: number; height: number }
}

/**
 * Liefert die Handler für das <tbody> (Zeilen tragen data-finance-id, abschneidbare Zellen data-hover-anchor) und die
 * Karte selbst (null, solange nichts gehovert wird; unterhalb der Tabelle rendern, nicht in der Zeile).
 */
export function useFinanceHoverCard({ finances }: { finances: FinanceHoverData[] }) {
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
    const financeId = el.closest<HTMLElement>("tr[data-finance-id]")?.dataset.financeId
    if (!financeId) return
    clearTimers()
    const open = () => {
      const r = el.getBoundingClientRect()
      setTarget({ financeId, key: `${financeId}:${el.dataset.hoverAnchor ?? ""}`, rect: { left: r.left, top: r.top, width: r.width, height: r.height } })
    }
    if (delay === 0) open()
    else openTimer.current = window.setTimeout(open, delay)
  }, [clearTimers])

  const hide = useCallback((delay: number) => {
    clearTimers()
    closeTimer.current = window.setTimeout(() => setTarget(null), delay)
  }, [clearTimers])

  useEffect(() => clearTimers, [clearTimers])

  // Verschwindet die Zeile (Filter, Löschen), verschwindet auch die Karte
  useEffect(() => {
    setTarget((current) => (current && !finances.some((f) => f.id === current.financeId) ? null : current))
  }, [finances])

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
    // Tastatur: Fokus auf Zeile/Checkbox/Aktionen zeigt die Karte, wenn in der Zeile etwas abgeschnitten ist
    onFocus: (e: React.FocusEvent) => {
      const el = e.target as HTMLElement
      let focusVisible = false
      try { focusVisible = el.matches(":focus-visible") } catch { /* ältere Engines */ }
      if (!focusVisible) return
      const row = el.closest<HTMLElement>("tr[data-finance-id]")
      const anchors = row ? Array.from(row.querySelectorAll<HTMLElement>("[data-hover-anchor]")) : []
      const name = anchors.find((a) => a.dataset.hoverAnchor === "name")
      if (name && anchors.some(isTruncated)) show(name, 0)
    },
    onBlur: () => hide(CLOSE_DELAY_MS),
  }

  const finance = target ? finances.find((f) => f.id === target.financeId) : undefined
  const card = target && finance ? (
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
        <FinanceHoverCardBody finance={finance} />
      </HoverCardContent>
    </HoverCard>
  ) : null

  return { tbodyProps, card }
}
