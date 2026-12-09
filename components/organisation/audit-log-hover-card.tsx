"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { CalendarClock, Database, Hash, Mail, User } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

// Hover-Karte der Audit-Log-Tabelle: eine einzige, geteilte Karte pro Tabelle statt einer Radix-HoverCard je Zelle.
// Solange nichts gehovert wird, ist nichts gemountet (nur Event-Handler am <tbody>). Die Karte erscheint nur an Zellen,
// deren Text wirklich abgeschnitten ist (scrollWidth > clientWidth), per Maus/Stift nach kurzer Verzögerung und per
// Tastaturfokus auf die Zeile. Escape schließt sie (Radix). Auf Touch-Geräten gibt es keinen Hover: dort bleibt es
// beim Zeilenklick (Details). Keine Transform-/Blur-Animationen.

const OPEN_DELAY_MS = 350
const CLOSE_DELAY_MS = 120

const AKTION_LABEL: Record<string, string> = {
  INSERT: "Erstellt",
  UPDATE: "Bearbeitet",
  SOFT_DELETE: "In den Papierkorb verschoben",
  RESTORE: "Wiederhergestellt",
  DELETE: "Endgültig gelöscht",
}

const dateTimeFormatter = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

/** Der Teil eines Audit-Log-Eintrags, den die Karte braucht (die Liste kennt mehr Felder). */
export interface AuditLogHoverEntry {
  id: string
  tabellenname: string
  datensatz_id: string
  aktion: string
  geaendert_von_name: string
  geaendert_von_email: string | null
  geaendert_am: string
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

export function AuditLogHoverCardBody({ log, tableLabel }: { log: AuditLogHoverEntry; tableLabel: string }) {
  return (
    <div className="flex flex-col gap-3 p-3 text-sm" data-testid="audit-log-hover-card">
      <p className="min-w-0 break-words font-medium leading-snug">{AKTION_LABEL[log.aktion] ?? log.aktion}</p>
      <div className="flex flex-col gap-1.5">
        <InfoRow icon={Database} label="Datenbereich">{tableLabel}</InfoRow>
        <InfoRow icon={User} label="Geändert von">{log.geaendert_von_name}</InfoRow>
        {log.geaendert_von_email && <InfoRow icon={Mail} label="E-Mail">{log.geaendert_von_email}</InfoRow>}
        <InfoRow icon={CalendarClock} label="Zeitpunkt">
          <span suppressHydrationWarning>{dateTimeFormatter.format(new Date(log.geaendert_am))}</span>
        </InfoRow>
        <InfoRow icon={Hash} label="Datensatz">
          <span className="font-mono text-xs">{log.datensatz_id}</span>
        </InfoRow>
      </div>
    </div>
  )
}

const anchorOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-hover-anchor]") : null

const isTruncated = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1

interface HoverTarget {
  logId: string
  /** Verankerung: Zelle + Position, damit beim Wechsel der Zelle neu positioniert wird. */
  key: string
  rect: { left: number; top: number; width: number; height: number }
}

/**
 * Liefert die Handler für das <tbody> (Zeilen tragen data-log-id, abschneidbare Zellen data-hover-anchor) und die
 * Karte selbst (null, solange nichts gehovert wird; unterhalb der Tabelle rendern, nicht in der Zeile).
 */
export function useAuditLogHoverCard({ logs, getTableLabel }: { logs: AuditLogHoverEntry[]; getTableLabel: (tabellenname: string) => string }) {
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
    const logId = el.closest<HTMLElement>("tr[data-log-id]")?.dataset.logId
    if (!logId) return
    clearTimers()
    const open = () => {
      const r = el.getBoundingClientRect()
      setTarget({ logId, key: `${logId}:${el.dataset.hoverAnchor ?? ""}`, rect: { left: r.left, top: r.top, width: r.width, height: r.height } })
    }
    if (delay === 0) open()
    else openTimer.current = window.setTimeout(open, delay)
  }, [clearTimers])

  const hide = useCallback((delay: number) => {
    clearTimers()
    closeTimer.current = window.setTimeout(() => setTarget(null), delay)
  }, [clearTimers])

  useEffect(() => clearTimers, [clearTimers])

  // Verschwindet die Zeile (Filter, Aktualisieren), verschwindet auch die Karte
  useEffect(() => {
    setTarget((current) => (current && !logs.some((l) => l.id === current.logId) ? null : current))
  }, [logs])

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
    // Tastatur: Fokus auf die Zeile zeigt die Karte, wenn in der Zeile etwas abgeschnitten ist
    onFocus: (e: React.FocusEvent) => {
      const el = e.target as HTMLElement
      let focusVisible = false
      try { focusVisible = el.matches(":focus-visible") } catch { /* ältere Engines */ }
      if (!focusVisible) return
      const row = el.closest<HTMLElement>("tr[data-log-id]")
      const anchors = row ? Array.from(row.querySelectorAll<HTMLElement>("[data-hover-anchor]")) : []
      const first = anchors[0]
      if (first && anchors.some(isTruncated)) show(first, 0)
    },
    onBlur: () => hide(CLOSE_DELAY_MS),
  }

  const log = target ? logs.find((l) => l.id === target.logId) : undefined
  const card = target && log ? (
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
      >
        <AuditLogHoverCardBody log={log} tableLabel={getTableLabel(log.tabellenname)} />
      </HoverCardContent>
    </HoverCard>
  ) : null

  return { tbodyProps, card }
}
