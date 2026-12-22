"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { CalendarDays, FileText, Home, Mail, Phone, StickyNote } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import type { BewerberStatus, Tenant } from "@/types/Tenant"

// Hover-Karte der Mieter-Tabelle: eine einzige, geteilte Karte pro Tabelle statt einer Radix-HoverCard je Zelle.
// Solange nichts gehovert wird, ist nichts gemountet (nur drei Event-Handler am <tbody>). Die Karte erscheint nur an
// Zellen, deren Text wirklich abgeschnitten ist (scrollWidth > clientWidth) bzw. die ausdrücklich mehr zeigen
// (data-hover-force), per Maus/Stift nach kurzer Verzögerung und per Tastaturfokus (Tab auf Checkbox/Aktionen einer
// Zeile). Escape schließt sie (Radix). Auf Touch-Geräten gibt es keinen Hover: dort bleibt es beim Zeilenklick.
// Keine Transform-/Blur-Animationen.

const OPEN_DELAY_MS = 350
const CLOSE_DELAY_MS = 120

const BEWERBER_STATUS_LABEL: Record<BewerberStatus, string> = {
  neu: "Neu",
  in_pruefung: "In Prüfung",
  abgesagt: "Abgesagt",
  angenommen: "Angenommen",
}

/** "2024-03-01" -> "01.03.2024"; alles andere unverändert. */
function formatTenantDate(value?: string | null): string {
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

function TenantStatusBadge({ status }: { status: BewerberStatus }) {
  return (
    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {BEWERBER_STATUS_LABEL[status] ?? status}
    </span>
  )
}

function TenantContactRows({ tenant, wohnungName }: { tenant: Tenant; wohnungName?: string }) {
  return (
    <>
      {tenant.email && <InfoRow icon={Mail} label="E-Mail">{tenant.email}</InfoRow>}
      {tenant.telefonnummer && <InfoRow icon={Phone} label="Telefon">{tenant.telefonnummer}</InfoRow>}
      {wohnungName && <InfoRow icon={Home} label="Wohnung">{wohnungName}</InfoRow>}
    </>
  )
}

function TenantModeRows({ tenant, isApplicant }: { tenant: Tenant; isApplicant: boolean }) {
  if (isApplicant) {
    return tenant.bewerbung_score !== undefined ? (
      <InfoRow icon={FileText} label="Score">{(tenant.bewerbung_score / 10).toFixed(1)} / 10</InfoRow>
    ) : null
  }
  return (
    <>
      {tenant.einzug && <InfoRow icon={CalendarDays} label="Einzug">{formatTenantDate(tenant.einzug)}</InfoRow>}
      {tenant.auszug && <InfoRow icon={CalendarDays} label="Auszug">{formatTenantDate(tenant.auszug)}</InfoRow>}
    </>
  )
}

function TenantNebenkosten({ nebenkosten }: { nebenkosten: NonNullable<Tenant["nebenkosten"]> }) {
  if (nebenkosten.length === 0) return null
  return (
    <div className="flex flex-col gap-1 border-t border-border-subtle pt-2">
      <p className="text-xs font-medium text-muted-foreground">Nebenkosten</p>
      <ul className="flex flex-col gap-0.5">
        {nebenkosten.map((n) => (
          <li key={n.id} className="flex items-baseline justify-between gap-3 tabular-nums">
            <span>{n.amount} €</span>
            {n.date && <span className="text-xs text-muted-foreground">ab {formatTenantDate(n.date)}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function TenantHoverCardBody({ tenant, wohnungName, mode }: { tenant: Tenant; wohnungName?: string; mode: "tenants" | "applicants" }) {
  const isApplicant = mode === "applicants"
  return (
    <div className="flex flex-col gap-3 p-3 text-sm" data-testid="tenant-hover-card">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words font-medium leading-snug">{tenant.name}</p>
        {isApplicant && tenant.bewerber_status && <TenantStatusBadge status={tenant.bewerber_status} />}
      </div>
      <div className="flex flex-col gap-1.5">
        <TenantContactRows tenant={tenant} wohnungName={wohnungName} />
        <TenantModeRows tenant={tenant} isApplicant={isApplicant} />
        {tenant.notiz && (
          <InfoRow icon={StickyNote} label="Notiz"><span className="line-clamp-3 whitespace-pre-line">{tenant.notiz}</span></InfoRow>
        )}
      </div>
      {!isApplicant && <TenantNebenkosten nebenkosten={tenant.nebenkosten ?? []} />}
    </div>
  )
}

const anchorOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-hover-anchor]") : null

const isTruncated = (el: HTMLElement) => el.dataset.hoverForce === "true" || el.scrollWidth > el.clientWidth + 1

interface HoverTarget {
  tenantId: string
  /** Verankerung: Zelle + Position, damit beim Wechsel der Zelle neu positioniert wird. */
  key: string
  rect: { left: number; top: number; width: number; height: number }
}

/**
 * Liefert die Handler für das <tbody> (Zeilen tragen data-tenant-id, abschneidbare Zellen data-hover-anchor) und die
 * Karte selbst (null, solange nichts gehovert wird; unterhalb der Tabelle rendern, nicht in der Zeile).
 */
export function useTenantHoverCard({ tenants, wohnungsMap, mode }: { tenants: Tenant[]; wohnungsMap: Record<string, string>; mode: "tenants" | "applicants" }) {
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
    const tenantId = el.closest<HTMLElement>("tr[data-tenant-id]")?.dataset.tenantId
    if (!tenantId) return
    clearTimers()
    const open = () => {
      const r = el.getBoundingClientRect()
      setTarget({ tenantId, key: `${tenantId}:${el.dataset.hoverAnchor ?? ""}`, rect: { left: r.left, top: r.top, width: r.width, height: r.height } })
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
  if (target && !tenants.some((t) => t.id === target.tenantId)) setTarget(null)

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
    // Tastatur: Fokus auf Checkbox/Aktionen einer Zeile zeigt die Karte, wenn in der Zeile etwas abgeschnitten ist
    onFocus: (e: React.FocusEvent) => {
      const el = e.target as HTMLElement
      let focusVisible = false
      try { focusVisible = el.matches(":focus-visible") } catch { /* ältere Engines */ }
      if (!focusVisible) return
      const row = el.closest<HTMLElement>("tr[data-tenant-id]")
      const anchors = row ? Array.from(row.querySelectorAll<HTMLElement>("[data-hover-anchor]")) : []
      const name = anchors.find((a) => a.dataset.hoverAnchor === "name")
      if (name && anchors.some(isTruncated)) show(name, 0)
    },
    onBlur: () => hide(CLOSE_DELAY_MS),
  }

  const tenant = target ? tenants.find((t) => t.id === target.tenantId) : undefined
  const card = target && tenant ? (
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
        <TenantHoverCardBody tenant={tenant} wohnungName={tenant.wohnung_id ? wohnungsMap[tenant.wohnung_id] : undefined} mode={mode} />
      </HoverCardContent>
    </HoverCard>
  ) : null

  return { tbodyProps, card }
}
