"use client";

import { useState, useEffect, useTransition, useMemo, useRef, Fragment } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageTopBar,
  SelectionPill,
  SelectionPillAction,
  ToolbarFilterMenu,
  ToolbarIconButton,
  ToolbarSearch,
} from "@/components/dashboard/shell";

import { getAuditLogsAction, getAuditLogDetailsAction } from "@/app/organisation-actions";
import { 
  Clock, 
  User, 
  Eye, 
  Copy,
  RefreshCw, 
  Download,
  Info,
  Calculator,
  Key,
  AlertCircle,
  Building2,
  Database,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { AuditLogDetailSkeleton } from "./organisation-loading-skeletons";
import { AUDIT_LOG_TABLE_COLUMNS, AUDIT_LOG_TABLE_MIN_WIDTH, AUDIT_LOG_TABLE_USER_MIN } from "./audit-log-table-columns";
import { useAuditLogHoverCard } from "./audit-log-hover-card";
import { MODULE_CONFIG, ACTION_CONFIG, getTableIcon } from "@/lib/organisation/permission-utils";
import { AUDIT_MASKED_PLACEHOLDER, isMaskedAuditValue } from "@/lib/organisation/audit-masking";
import { AUDIT_PAYLOAD_RETENTION_DAYS, AUDIT_ROW_RETENTION_DAYS, isAuditPayloadPurged } from "@/lib/organisation/audit-retention";

interface AuditLogSummary {
  id: string;
  organisation_id: string;
  tabellenname: string;
  datensatz_id: string;
  aktion: 'INSERT' | 'UPDATE' | 'DELETE' | 'SOFT_DELETE' | 'RESTORE';
  geaendert_von: string | null;
  geaendert_von_name: string;
  geaendert_von_email: string | null;
  geaendert_am: string;
}

interface AuditLogDetail extends AuditLogSummary {
  alte_daten: any;
  neue_daten: any;
}

// Map database table names to human-readable names
const TABLE_NAME_MAP: Record<string, string> = {
  Haeuser: "Häuser",
  Wohnungen: "Wohnungen",
  Mieter: "Mieter",
  Personen: "Personen",
  Bewerber: "Bewerber",
  Finanzen: "Finanzen",
  Dokumente_Metadaten: "Dokumente",
  Aufgaben: "Aufgaben",
  Nebenkosten: "Nebenkosten",
  Zaehler: "Zähler",
  Zaehler_Ablesungen: "Ablesungen",
  Rechnungen: "Rechnungen",
  Vorlagen: "Vorlagen",
  Organisation: "Organisation",
  Organisation_Mitglieder: "Mitarbeiter",
  Organisation_Policies: "Richtlinien",
  Organisation_Mitglieder_Policies: "Mitarbeiter-Richtlinien",
  Organisation_Mitglieder_Overrides: "Mitarbeiter-Abweichungen",
  Organisation_Einladungen: "Einladungen",
  Kautionen: "Kautionen",
  Kautionen_Raten: "Kautionsraten",
  Kautionen_Zinsstaffel: "Kautions-Zinsstaffel",
  Kautionen_Bewegungen: "Kautionsbuchungen",
  Mieter_Mietverhaeltnisse: "Mietverhältnisse",
  Mieter_Mietverhaeltnisse_Mieten: "Miethistorie",
};

const FRIENDLY_COLUMN_MAP: Record<string, string> = {
  id: "ID",
  name: "Name",
  beschreibung: "Beschreibung",
  strasse: "Straße",
  hausnummer: "Hausnummer",
  plz: "PLZ",
  ort: "Ort",
  land: "Land",
  groesse: "Größe (m²)",
  kaltmiete: "Kaltmiete",
  warmmiete: "Warmmiete",
  nebenkosten: "Nebenkosten",
  telefon: "Telefonnummer",
  email: "E-Mail-Adresse",
  anrede: "Anrede",
  vorname: "Vorname",
  nachname: "Nachname",
  person_id: "Person",
  bewerbung_score: "Bewerbungsscore",
  bewerbung_mail_id: "Bewerbungs-E-Mail",
  rolle: "Rolle",
  status: "Status",
  erstellt_am: "Erstellt am",
  geaendert_am: "Geändert am",
  erklaert_am: "Erklärt am",
  einstellungen: "Einstellungen",
  einheiten: "Einheiten",
  zaehlernummer: "Zählernummer",
  stand: "Zählerstand",
  ablesedatum: "Ablesedatum",
  betrag: "Betrag",
  faellig_am: "Fällig am",
  bezahlt: "Bezahlt",
  kaution: "Kaution",
  amount: "Betrag",
  paymentDate: "Zahlungsdatum",
  createdAt: "Erstellt am",
  updatedAt: "Aktualisiert am",
  zaehlerkosten: "Zählerkosten",
  zaehlerverbrauch: "Zählerverbrauch",
  bewerbung_metadaten: "Bewerbungsdaten",
  berechtigungen: "Berechtigungen",
  module: "Module",
  objekte: "Objektzugriff",
  policy_id: "Richtlinie",
  // Kautionsmanagement (Kautionen, Kautionen_Bewegungen, Kautionen_Raten, Kautionen_Zinsstaffel)
  mieter_id: "Mieter",
  kaution_id: "Kaution",
  kautionsart: "Kautionsart",
  soll_betrag: "Soll-Betrag",
  miete_bei_vertragsschluss: "Miete bei Vertragsschluss",
  interne_notiz: "Interne Notiz",
  quelle: "Quelle",
  bewegungsart: "Bewegungsart",
  wertstellung: "Wertstellung",
  kategorie: "Kategorie",
  grund: "Grund",
  empfaenger: "Empfänger",
  idempotenz_schluessel: "Idempotenzschlüssel",
  storniert_am: "Storniert am",
  storniert_von: "Storniert von",
  storno_grund: "Storno-Grund",
  rate_id: "Rate",
  dokument_id: "Beleg",
  rate_nr: "Rate Nr.",
  faelligkeitsdatum: "Fälligkeit",
  gueltig_ab: "Gültig ab",
  zinssatz_prozent: "Zinssatz (% p. a.)",
  zinsmethode: "Zinsmethode",
  zinszeitraum_von: "Zinszeitraum von",
  zinszeitraum_bis: "Zinszeitraum bis",
  berechnungsgrundlage: "Berechnungsgrundlage",
  kontoinhaber: "Kontoinhaber",
  iban: "IBAN",
  bic: "BIC",
  bank: "Bank",
  getrennt_angelegt: "Getrennt angelegt",
  buerge: "Bürge / Versicherer",
  buerge_versicherer: "Bürge / Versicherer",
  urkundennummer: "Urkundennummer",
  einbehalt_grund: "Einbehalt (Grund)",
  einbehalt_seit: "Einbehalt seit",
  // Mietverhältnis und Miethistorie (GH-17)
  vertragsbeginn: "Vertragsbeginn",
  vertragsende: "Vertragsende",
  befristet_bis: "Befristet bis",
  kuendigung_eingang_am: "Kündigung eingegangen am",
  kuendigung_zum: "Kündigung zum",
  kuendigung_durch: "Kündigung durch",
  abrechnungsmodus: "Abrechnungsmodus",
  vertrag_dokument_id: "Vertragsdokument",
  mietverhaeltnis_id: "Mietverhältnis",
  aenderungsart: "Änderungsart",
};



// Action color classes
function getActionBadgeColor(action: AuditLogSummary['aktion']) {
  switch (action) {
    case 'INSERT':
      return 'bg-emerald-500/10 text-emerald-700 border-emerald-200/60 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-900/40';
    case 'UPDATE':
      return 'bg-blue-500/10 text-blue-700 border-blue-200/60 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-900/40';
    case 'SOFT_DELETE':
      return 'bg-amber-500/10 text-amber-700 border-amber-200/60 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-900/40';
    case 'RESTORE':
      return 'bg-teal-500/10 text-teal-700 border-teal-200/60 dark:bg-teal-500/20 dark:text-teal-400 dark:border-teal-900/40';
    case 'DELETE':
      return 'bg-rose-500/10 text-rose-700 border-rose-200/60 dark:bg-rose-500/20 dark:text-rose-500 dark:border-rose-900/40';
    default:
      return 'bg-zinc-500/10 text-zinc-700 border-zinc-200/60 dark:bg-zinc-500/20 dark:text-zinc-400 dark:border-zinc-800/40';
  }
}



const ZAEHLER_LABEL_MAP: Record<string, string> = {
  kaltwasser: "Kaltwasserzähler",
  warmwasser: "Warmwasserzähler",
  waermemenge: "Wärmemengenzähler",
  heizkostenverteiler: "Heizkostenverteiler",
  strom: "Stromzähler",
  gas: "Gaszähler",
};

// Simple diff view
function SimpleDiff({ aktion, alteDaten, neueDaten }: { aktion: string; alteDaten: any; neueDaten: any }) {
  const oldObj = alteDaten || {};
  const newObj = neueDaten || {};

  const isDelete = aktion === "DELETE" || aktion === "SOFT_DELETE";

  function getChangedKeys(objA: any, objB: any): string[] {
    const all = new Set([...Object.keys(objA || {}), ...Object.keys(objB || {})]);
    return Array.from(all).filter((k) => JSON.stringify(objA?.[k]) !== JSON.stringify(objB?.[k]));
  }

  function renderPermissionActions(oldActions: string[] | undefined, newActions: string[] | undefined) {
    const oldSet = new Set(oldActions || []);
    const newSet = new Set(newActions || []);
    const added = Array.from(newSet).filter((a) => !oldSet.has(a));
    const removed = Array.from(oldSet).filter((a) => !newSet.has(a));

    return (
      <div className="flex items-center gap-3 flex-wrap text-sm">
        {removed.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-rose-500/70 uppercase tracking-wider">Entzogen:</span>
            {removed.map((a) => {
              const cfg = ACTION_CONFIG[a];
              const Icon = cfg?.icon;
              return (
                <span key={a} className="inline-flex items-center gap-1 text-rose-500/70 line-through text-xs">
                  {Icon && <Icon className="size-3.5" />}
                  {cfg?.label || a}
                </span>
              );
            })}
          </div>
        )}
        {added.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-emerald-600/70 uppercase tracking-wider">Erteilt:</span>
            {added.map((a) => {
              const cfg = ACTION_CONFIG[a];
              const Icon = cfg?.icon;
              return (
                <span key={a} className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                  {Icon && <Icon className="size-3.5" />}
                  {cfg?.label || a}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  function renderModuleDiff(oldModules: any, newModules: any): React.ReactNode {
    const oldMod = oldModules || {};
    const newMod = newModules || {};
    const allModKeys = Array.from(new Set([...Object.keys(oldMod), ...Object.keys(newMod)]));
    const changedModKeys = allModKeys.filter((k) => JSON.stringify(oldMod[k]) !== JSON.stringify(newMod[k]));

    if (changedModKeys.length === 0) return null;

    return (
      <div className="space-y-3.5">
        {changedModKeys.map((modKey) => {
          const cfg = MODULE_CONFIG[modKey];
          const Icon = cfg?.icon;
          const oldActs: string[] = oldMod[modKey] || [];
          const newActs: string[] = newMod[modKey] || [];

          return (
            <div key={modKey} className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-1 sm:space-y-0">
              <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                {Icon && <Icon className="size-4 text-zinc-500" />}
                {cfg?.label || modKey}
              </span>
              {renderPermissionActions(oldActs, newActs)}
            </div>
          );
        })}
      </div>
    );
  }

  function renderObjekteDiff(oldObjekte: any, newObjekte: any): React.ReactNode {
    const oldH = oldObjekte?.haeuser;
    const newH = newObjekte?.haeuser;
    if (JSON.stringify(oldH) === JSON.stringify(newH)) return null;

    const renderHouseVal = (val: any) => {
      if (val === null) return { label: "Alle Häuser (uneingeschränkt)", className: "font-medium" };
      if (Array.isArray(val) && val.length === 0) return { label: "Keine Häuser", className: "text-muted-foreground" };
      if (Array.isArray(val)) return { label: `${val.length} Häuser (spezifisch)`, className: "text-muted-foreground" };
      return { label: String(val), className: "" };
    };

    const oldR = renderHouseVal(oldH);
    const newR = renderHouseVal(newH);

    return (
      <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-0.5 sm:space-y-0">
        <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
          <Building2 className="size-4 text-zinc-500" />
          Häuserzugriff
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-sm text-rose-500/70 line-through ${oldR.className}`}>{oldR.label}</span>
          <span className="text-muted-foreground/30 text-xs shrink-0">→</span>
          <span className={`text-sm font-medium text-emerald-600 dark:text-emerald-400 ${newR.className}`}>{newR.label}</span>
        </div>
      </div>
    );
  }

  function renderNebenkostenDiff(oldVal: any, newVal: any): React.ReactNode {
    const oldArr: { amount?: string | number; date?: string }[] = Array.isArray(oldVal) ? oldVal : [];
    const newArr: { amount?: string | number; date?: string }[] = Array.isArray(newVal) ? newVal : [];

    if (JSON.stringify(oldArr) === JSON.stringify(newArr)) return null;

    return (
      <div className="border-2 border-zinc-200/50 dark:border-zinc-800/50 rounded-2xl p-4 space-y-3 bg-zinc-50/10 dark:bg-zinc-950/10">
        <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground/50 uppercase tracking-widest">
          <Calculator className="size-4 text-zinc-500" />
          Nebenkosten-Vorauszahlungen
        </div>
        <div className="space-y-2">
          {newArr.map((entry, i) => {
            const oldEntry = oldArr.find((o) => o.date === entry.date);
            const isNew = !oldEntry;
            const amountChanged = oldEntry && String(oldEntry.amount) !== String(entry.amount);
            const dateStr = entry.date ? new Date(entry.date + "T00:00:00").toLocaleDateString("de-DE") : "—";
            return (
              <div key={entry.date || i} className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground min-w-[80px]">{dateStr}:</span>
                {isNew ? (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">{entry.amount} €</span>
                ) : amountChanged ? (
                  <>
                    <span className="text-rose-500/70 line-through">{oldEntry.amount} €</span>
                    <span className="text-muted-foreground/30 text-xs">→</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">{entry.amount} €</span>
                  </>
                ) : (
                  <span className="font-medium">{entry.amount} €</span>
                )}
              </div>
            );
          })}
          {oldArr
            .filter((o) => !newArr.some((n) => n.date === o.date))
            .map((removed, i) => (
              <div key={`removed-${removed.date || i}`} className="text-sm text-rose-500/70 line-through">
                {removed.date ? new Date(removed.date + "T00:00:00").toLocaleDateString("de-DE") : "—"}: {removed.amount} €
              </div>
            ))}
        </div>
      </div>
    );
  }

  function renderKautionDiff(oldVal: any, newVal: any): React.ReactNode {
    const fields: { key: string; label: string }[] = [
      { key: "amount", label: "Betrag" },
      { key: "paymentDate", label: "Zahlungsdatum" },
      { key: "status", label: "Status" },
    ];

    const changedFields = fields.filter((f) => JSON.stringify(oldVal?.[f.key]) !== JSON.stringify(newVal?.[f.key]));
    if (changedFields.length === 0) return null;

    return (
      <div className="sm:grid sm:gap-3 space-y-2 sm:space-y-0">
        {changedFields.map((f) => {
          const oldV = f.key === "paymentDate" && oldVal?.[f.key]
            ? new Date(oldVal[f.key] + "T00:00:00").toLocaleDateString("de-DE")
            : f.key === "amount" ? `${oldVal?.[f.key]} €` : String(oldVal?.[f.key] ?? "—");
          const newV = f.key === "paymentDate" && newVal?.[f.key]
            ? new Date(newVal[f.key] + "T00:00:00").toLocaleDateString("de-DE")
            : f.key === "amount" ? `${newVal?.[f.key]} €` : String(newVal?.[f.key] ?? "—");

          return (
            <div key={f.key} className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-0.5 sm:space-y-0">
              <span className="text-sm text-muted-foreground/70">{f.label}</span>
              <div className="flex items-center gap-2 flex-wrap text-sm">
                <span className="text-rose-500/70 line-through">{oldV}</span>
                <span className="text-muted-foreground/30 text-xs">→</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">{newV}</span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderZaehlerMapDiff(oldVal: any, newVal: any): React.ReactNode {
    const allKeys = Array.from(new Set([...Object.keys(oldVal || {}), ...Object.keys(newVal || {})]));
    const changed = allKeys.filter((k) => (oldVal?.[k] ?? 0) !== (newVal?.[k] ?? 0));
    if (changed.length === 0) return null;

    return (
      <div className="sm:grid sm:gap-3 space-y-2 sm:space-y-0">
        {changed.map((k) => {
          const label = ZAEHLER_LABEL_MAP[k] || k;
          const oldV = oldVal?.[k] ?? 0;
          const newV = newVal?.[k] ?? 0;
          return (
            <div key={k} className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-0.5 sm:space-y-0">
              <span className="text-sm text-muted-foreground/70">{label}</span>
              <div className="flex items-center gap-2 flex-wrap text-sm">
                {oldVal ? (
                  <>
                    <span className="text-rose-500/70 line-through">{oldV}</span>
                    <span className="text-muted-foreground/30 text-xs">→</span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">{newV}</span>
                  </>
                ) : (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">{newV}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderField(key: string, oldVal: any, newVal: any, depth: number): React.ReactNode {
    const label = FRIENDLY_COLUMN_MAP[key] || key;

    // Permission-specific rendering
    if (key === "module") return <Fragment key={key}>{renderModuleDiff(oldVal, newVal)}</Fragment>;
    if (key === "objekte") return <Fragment key={key}>{renderObjekteDiff(oldVal, newVal)}</Fragment>;
    // JSONB-specific rendering
    if (key === "nebenkosten") return <Fragment key={key}>{renderNebenkostenDiff(oldVal, newVal)}</Fragment>;
    if (key === "kaution") return <Fragment key={key}>{renderKautionDiff(oldVal, newVal)}</Fragment>;
    if (key === "zaehlerkosten" || key === "zaehlerverbrauch") return <Fragment key={key}>{renderZaehlerMapDiff(oldVal, newVal)}</Fragment>;

    const bothObjects =
      typeof oldVal === "object" && oldVal !== null && !Array.isArray(oldVal) &&
      typeof newVal === "object" && newVal !== null && !Array.isArray(newVal);

    if (bothObjects) {
      const subKeys = getChangedKeys(oldVal, newVal);
      if (subKeys.length === 0) return null;

      return (
        <div key={key} className="space-y-3">
          {depth === 0 ? (
            <span className="text-xs font-semibold text-muted-foreground/50 uppercase tracking-widest block">{label}</span>
          ) : (
            <span className="text-sm font-medium text-muted-foreground/70 block" style={{ paddingLeft: depth * 12 }}>{label}</span>
          )}
          <div style={{ paddingLeft: (depth + 1) * 12 }}>
            {subKeys.map((subKey) => renderField(subKey, oldVal[subKey], newVal[subKey], depth + 1))}
          </div>
        </div>
      );
    }

    const isJson = typeof oldVal === "object" && oldVal !== null ||
                  typeof newVal === "object" && newVal !== null;

    if (isJson) {
      return (
        <div key={key} className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-1 sm:space-y-0" style={{ paddingLeft: depth * 12 }}>
          <span className="text-sm text-muted-foreground/70">{label}</span>
          <div className="grid grid-cols-2 gap-2">
            {isDelete || aktion === "UPDATE" || aktion === "RESTORE" ? (
              <pre className="text-xs bg-rose-500/[0.03] border border-rose-500/10 rounded-xl p-2.5 text-rose-600/80 dark:text-rose-400/80 overflow-auto max-h-[160px] leading-relaxed">
                {JSON.stringify(oldVal, null, 2)}
              </pre>
            ) : (
              <div />
            )}
            {isDelete ? (
              <div />
            ) : (
              <pre className="text-xs bg-emerald-500/[0.03] border border-emerald-500/10 rounded-xl p-2.5 text-emerald-700 dark:text-emerald-400 overflow-auto max-h-[160px] leading-relaxed">
                {JSON.stringify(newVal, null, 2)}
              </pre>
            )}
          </div>
        </div>
      );
    }

    // Primitive value
    const displayVal = (val: any): React.ReactNode => {
      if (val === null || val === undefined) return "NULL";
      if (typeof val === "boolean") return val ? "Ja" : "Nein";
      // Von der Datenbank maskierte Werte (z. B. IBAN, Kontoinhaber) als solche kennzeichnen.
      if (isMaskedAuditValue(key, val)) {
        return (
          <span title="Aus Datenschutzgründen maskiert">
            {val !== AUDIT_MASKED_PLACEHOLDER && <span className="mr-1.5">{val}</span>}
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              maskiert
            </span>
          </span>
        );
      }
      return String(val);
    };

    return (
      <div key={key} className="sm:grid sm:grid-cols-[140px_1fr] sm:items-start sm:gap-4 space-y-0.5 sm:space-y-0" style={{ paddingLeft: depth * 12 }}>
        <span className="text-sm text-muted-foreground/70">{label}</span>
        <div className="flex items-center gap-2 flex-wrap">
          {isDelete ? (
            <span className="text-sm text-rose-500/70 line-through break-all">{displayVal(oldVal)}</span>
          ) : aktion === "INSERT" ? (
            <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 break-all">{displayVal(newVal)}</span>
          ) : (
            <>
              <span className="text-sm text-rose-500/70 line-through break-all">{displayVal(oldVal)}</span>
              <span className="text-muted-foreground/30 text-xs shrink-0">→</span>
              <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 break-all">{displayVal(newVal)}</span>
            </>
          )}
        </div>
      </div>
    );
  }

  if (isDelete) {
    const all = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
    return (
      <div className="sm:grid sm:gap-5 space-y-3 sm:space-y-0">
        {all.map((key) => renderField(key, oldObj[key], newObj[key], 0))}
      </div>
    );
  }

  if (aktion === "INSERT") {
    const all = Object.keys(newObj);
    return (
      <div className="sm:grid sm:gap-5 space-y-3 sm:space-y-0">
        {all.map((key) => renderField(key, undefined, newObj[key], 0))}
      </div>
    );
  }

  // UPDATE / RESTORE
  const changedKeys = getChangedKeys(oldObj, newObj);
  if (changedKeys.length === 0) {
    return (
      <div className="flex items-center gap-2 p-4 rounded-2xl border border-zinc-200/50 dark:border-zinc-800/50 text-sm text-muted-foreground/70 justify-center">
        <Info className="size-4 shrink-0 text-muted-foreground/40" />
        <span>Keine Feldänderungen vorhanden.</span>
      </div>
    );
  }

  return (
    <div className="sm:grid sm:gap-5 space-y-3 sm:space-y-0">
      {changedKeys.map((key) => renderField(key, oldObj[key], newObj[key], 0))}
    </div>
  );
}

const logDateFormatter = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const DEFAULT_TIMEFRAME = "last-7-days";

const TIMEFRAME_OPTIONS = [
  { value: "all", label: "Alle Zeiten" },
  { value: "today", label: "Heute" },
  { value: "last-7-days", label: "Letzte 7 Tage" },
  { value: "last-30-days", label: "Letzte 30 Tage" },
  { value: "custom", label: "Benutzerdefiniert…" },
];

const TABLE_OPTIONS = Object.entries(TABLE_NAME_MAP).map(([value, label]) => ({ value, label }));

const ACTION_OPTIONS = [
  { value: "INSERT", label: "Erstellen (INSERT)" },
  { value: "UPDATE", label: "Bearbeiten (UPDATE)" },
  { value: "SOFT_DELETE", label: "In Papierkorb (SOFT_DELETE)" },
  { value: "RESTORE", label: "Wiederherstellen (RESTORE)" },
  { value: "DELETE", label: "Endgültig löschen (DELETE)" },
];

export function OrganisationAuditLogTab() {
  const [logs, setLogs] = useState<AuditLogSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  // false bis die erste Antwort da ist: bis dahin zeigt die Tabelle Platzhalterzeilen (nicht kurz "Keine Logs gefunden")
  const [hasLoaded, setHasLoaded] = useState(false);

  // Tracking checkbox selected log IDs
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());

  // Clientside search filter
  const [searchQuery, setSearchQuery] = useState("");

  // Infinite Scroll Pagination State
  const [page, setPage] = useState(1);
  const limit = 20;
  const [hasMore, setHasMore] = useState(true);

  // Filter States
  const [filterTable, setFilterTable] = useState<string>("all");
  const [filterAction, setFilterAction] = useState<string>("all");
  const [filterUser, setFilterUser] = useState<string>("all");
  const [filterTimeframe, setFilterTimeframe] = useState<string>(DEFAULT_TIMEFRAME);
  const [customDateFrom, setCustomDateFrom] = useState<string>("");
  const [customDateTo, setCustomDateTo] = useState<string>("");

  // Detailed view sheet states
  const [detailedLog, setDetailedLog] = useState<AuditLogDetail | null>(null);
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // loading state transitions
  const [isPending, startTransition] = useTransition();

  const sentinelRef = useRef<HTMLDivElement>(null);
  const refreshRef = useRef(false);

  // Load data based on filters and page
  useEffect(() => {
    let active = true;
    
    const load = async () => {
      setError(null);
      const offset = (page - 1) * limit;
      
      const res = await getAuditLogsAction(
        limit + 1,
        offset,
        filterTable === "all" ? undefined : filterTable,
        filterAction === "all" ? undefined : filterAction
      );

      if (!active) return;
      setHasLoaded(true);

      if (res.success && res.data) {
        const hasNext = res.data.length > limit;
        const pageData = hasNext ? res.data.slice(0, limit) : res.data;
        
        setLogs(prev => {
          if (page === 1) {
            return pageData as AuditLogSummary[];
          } else {
            const existingIds = new Set(prev.map(l => l.id));
            const newItems = (pageData as AuditLogSummary[]).filter(l => !existingIds.has(l.id));
            return [...prev, ...newItems];
          }
        });
        setHasMore(hasNext);
      } else {
        setError(res.error?.message || "Fehler beim Laden des Audit-Logs.");
      }

      if (refreshRef.current && page === 1) {
        refreshRef.current = false;
        toast({
          title: "Aktualisiert",
          description: "Audit-Logs wurden neu geladen."
        });
      }
    };

    startTransition(() => {
      load();
    });

    return () => {
      active = false;
    };
  // Filter and search changes reset to page 1 so the latest matching entries load from the server.
  // customDateFrom/customDateTo excluded — the server doesn't filter by date, only client-side.
  }, [page, filterTable, filterAction, filterUser, filterTimeframe, searchQuery]);

  const handleFilterTableChange = (val: string) => {
    setFilterTable(val);
    setPage(1);
  };

  const handleFilterActionChange = (val: string) => {
    setFilterAction(val);
    setPage(1);
  };

  const handleFilterUserChange = (val: string) => {
    setFilterUser(val);
    setPage(1);
  };

  const handleFilterTimeframeChange = (val: string) => {
    setFilterTimeframe(val);
    setPage(1);
  };

  const handleSearchQueryChange = (val: string) => {
    setSearchQuery(val);
    setPage(1);
  };

  const handleRefresh = () => {
    refreshRef.current = true;
    setPage(1);
  };

  // Load the next page when the user scrolls the end of the table into view. The first report of a fresh observer
  // is skipped: it only states where the sentinel is right now, so a short (client-side filtered) list does not
  // pull in every remaining page on its own.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isPending || typeof IntersectionObserver === "undefined") return;

    let isInitialReport = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (isInitialReport) {
          isInitialReport = false;
          return;
        }
        if (entry.isIntersecting) setPage(p => p + 1);
      },
      { rootMargin: "0px 0px 80px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isPending, logs.length]);

  const handleSelectLog = (logId: string) => {
    setIsDetailsLoading(true);
    setIsSheetOpen(true);
    setDetailedLog(null);

    startTransition(async () => {
      const res = await getAuditLogDetailsAction(logId);
      if (res.success && res.data) {
        setDetailedLog(res.data as AuditLogDetail);
      } else {
        setError(res.error?.message || "Fehler beim Laden der Details.");
        setIsSheetOpen(false);
      }
      setIsDetailsLoading(false);
    });
  };

  // Reset selected logs when filter changes
  useEffect(() => {
    setSelectedLogIds(new Set());
  }, [filterTable, filterAction, filterUser, filterTimeframe, searchQuery, customDateFrom, customDateTo]);

  // Prune stale selections — IDs that no longer exist in logs (e.g. after pagination refresh)
  useEffect(() => {
    setSelectedLogIds(prev => {
      const validIds = new Set(logs.map(l => l.id));
      let changed = false;
      for (const id of prev) {
        if (!validIds.has(id)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;
      const pruned = new Set(prev);
      for (const id of prev) {
        if (!validIds.has(id)) pruned.delete(id);
      }
      return pruned;
    });
  }, [logs]);

  const handleToggleAll = () => {
    const allSelected = filteredLogs.length > 0 && filteredLogs.every(log => selectedLogIds.has(log.id));
    setSelectedLogIds(prev => {
      const next = new Set(prev);
      if (allSelected) {
        filteredLogs.forEach(log => next.delete(log.id));
      } else {
        filteredLogs.forEach(log => next.add(log.id));
      }
      return next;
    });
  };

  const escapeCsvValue = (value: string | null | undefined): string => {
    if (!value) return '';
    const s = String(value);
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const selectedLogsData = useMemo(() =>
    logs.filter(l => selectedLogIds.has(l.id)),
    [logs, selectedLogIds]
  );

  const handleBulkExport = async (format: 'csv' | 'xlsx') => {
    const data = selectedLogsData;
    const rows = data.map(l => ({
      ID: l.id,
      Tabelle: TABLE_NAME_MAP[l.tabellenname] || l.tabellenname,
      Aktion: l.aktion,
      'Geändert von': l.geaendert_von_name,
      'E-Mail': l.geaendert_von_email || '',
      Zeitpunkt: new Date(l.geaendert_am).toLocaleString('de-DE'),
    }));

    if (format === 'csv') {
      const headers = Object.keys(rows[0] || {});
      const csvHeader = headers.map(h => escapeCsvValue(h)).join(',');
      const csvRows = rows.map(r => headers.map(h => escapeCsvValue(String((r as any)[h] ?? ''))).join(','));
      const content = [csvHeader, ...csvRows].join('\n');
      const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `audit-log_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast({ title: "Export erfolgreich", description: `${data.length} Logs als CSV exportiert.`, variant: "success" });
    } else {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Audit-Log');
      XLSX.writeFile(wb, `audit-log_${new Date().toISOString().split('T')[0]}.xlsx`);
      toast({ title: "Export erfolgreich", description: `${data.length} Logs als Excel exportiert.`, variant: "success" });
    }
  };

  const handleBulkCopy = async (format: 'json' | 'md') => {
    const data = selectedLogsData;
    const text = format === 'json'
      ? JSON.stringify(data, null, 2)
      : ['| ID | Tabelle | Aktion | Geändert von | E-Mail | Zeitpunkt |',
         '|---|---|---|---|---|---|',
         ...data.map(l => `| ${l.id} | ${TABLE_NAME_MAP[l.tabellenname] || l.tabellenname} | ${l.aktion} | ${l.geaendert_von_name} | ${l.geaendert_von_email || ''} | ${new Date(l.geaendert_am).toLocaleString('de-DE')} |`)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Kopiert", description: `${data.length} Logs als ${format.toUpperCase()} in die Zwischenablage kopiert.`, variant: "success" });
    } catch {
      toast({ title: "Fehler", description: "Konnte nicht in die Zwischenablage kopiert werden.", variant: "destructive" });
    }
  };

  // Extract unique users dynamically from the loaded logs to fill user filter
  const uniqueUsers = useMemo(() => {
    const users = new Set<string>();
    logs.forEach(log => {
      if (log.geaendert_von_name) {
        users.add(log.geaendert_von_name);
      }
    });
    return Array.from(users).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  // Clientside filters combining text search, timeframe, user selectors
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // 1. Text Search Filter
      const query = searchQuery.toLowerCase().trim();
      if (query) {
        const nameMatch = log.geaendert_von_name?.toLowerCase().includes(query);
        const emailMatch = log.geaendert_von_email?.toLowerCase().includes(query);
        const tableMatch = (TABLE_NAME_MAP[log.tabellenname] || log.tabellenname).toLowerCase().includes(query);
        const actionMatch = log.aktion?.toLowerCase().includes(query);
        const idMatch = log.datensatz_id?.toLowerCase().includes(query);
        if (!nameMatch && !emailMatch && !tableMatch && !actionMatch && !idMatch) {
          return false;
        }
      }

      // 2. User Filter
      if (filterUser !== "all" && log.geaendert_von_name !== filterUser) {
        return false;
      }

      // 3. Time period filter
      if (filterTimeframe !== "all") {
        const logDate = new Date(log.geaendert_am);
        const now = new Date();
        
        if (filterTimeframe === "today") {
          const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          if (logDate < startOfToday) return false;
        } else if (filterTimeframe === "last-7-days") {
          const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
          if (logDate < sevenDaysAgo) return false;
        } else if (filterTimeframe === "last-30-days") {
          const thirtyDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
          if (logDate < thirtyDaysAgo) return false;
        } else if (filterTimeframe === "custom") {
          if (customDateFrom) {
            const fromDate = new Date(customDateFrom);
            fromDate.setHours(0, 0, 0, 0);
            if (logDate < fromDate) return false;
          }
          if (customDateTo) {
            const toDate = new Date(customDateTo);
            toDate.setHours(23, 59, 59, 999);
            if (logDate > toDate) return false;
          }
        }
      }

      return true;
    });
  }, [logs, searchQuery, filterUser, filterTimeframe, customDateFrom, customDateTo]);

  const { tbodyProps, card: hoverCard } = useAuditLogHoverCard({
    logs: filteredLogs,
    getTableLabel: (name) => TABLE_NAME_MAP[name] || name,
  });

  const allFilteredSelected = filteredLogs.length > 0 && filteredLogs.every(log => selectedLogIds.has(log.id));
  const someSelected = selectedLogIds.size > 0;

  const resetFilters = () => {
    setFilterTimeframe(DEFAULT_TIMEFRAME);
    setFilterTable("all");
    setFilterAction("all");
    setFilterUser("all");
    setPage(1);
  };

  return (
    <>
      <PageTopBar
        breadcrumbs={[{ label: "Organisation" }, { label: "Audit-Log" }]}
        tools={
          <>
            <ToolbarFilterMenu
              groups={[
                {
                  id: "zeitraum",
                  label: "Zeitraum",
                  options: TIMEFRAME_OPTIONS,
                  selected: [filterTimeframe],
                  defaultSelected: [DEFAULT_TIMEFRAME],
                  onChange: (selected) => handleFilterTimeframeChange(selected[0] ?? DEFAULT_TIMEFRAME),
                },
                {
                  id: "tabelle",
                  label: "Datenbereich",
                  options: TABLE_OPTIONS,
                  selected: filterTable === "all" ? [] : [filterTable],
                  onChange: (selected) => handleFilterTableChange(selected[0] ?? "all"),
                },
                {
                  id: "aktion",
                  label: "Aktion",
                  options: ACTION_OPTIONS,
                  selected: filterAction === "all" ? [] : [filterAction],
                  onChange: (selected) => handleFilterActionChange(selected[0] ?? "all"),
                },
                {
                  id: "mitarbeiter",
                  label: "Geändert von",
                  options: uniqueUsers.map(name => ({ value: name, label: name })),
                  selected: filterUser === "all" ? [] : [filterUser],
                  onChange: (selected) => handleFilterUserChange(selected[0] ?? "all"),
                },
              ]}
              onReset={resetFilters}
            />
            <ToolbarIconButton
              icon={RefreshCw}
              label="Aktualisieren"
              onClick={handleRefresh}
              disabled={isPending}
              className={cn(isPending && "[&_svg]:animate-spin")}
            />
            <ToolbarSearch
              placeholder="Audit-Logs durchsuchen…"
              value={searchQuery}
              onChange={handleSearchQueryChange}
            />
          </>
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        {/* Custom date range fields when selected */}
        {filterTimeframe === "custom" && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Zeitraum von
              <input
                type="date"
                aria-label="Startdatum für benutzerdefinierten Zeitraum"
                value={customDateFrom}
                onChange={(e) => setCustomDateFrom(e.target.value)}
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              bis
              <input
                type="date"
                aria-label="Enddatum für benutzerdefinierten Zeitraum"
                value={customDateTo}
                onChange={(e) => setCustomDateTo(e.target.value)}
                className="h-8 rounded-md border border-input bg-transparent px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-500">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="overflow-x-auto -mx-4 sm:mx-0" aria-live="polite">
          <div className="min-w-full align-middle">
            {/* table-fixed mit festem Spaltenraster (<colgroup>): bei jeder Breite und mit jedem Inhalt gleich, nur
                "Geändert von" bekommt den Rest. Lange Texte werden mit Ellipsis gekürzt (Hover-Karte zeigt sie ganz). */}
            <Table className="table-fixed" style={{ minWidth: AUDIT_LOG_TABLE_MIN_WIDTH }}>
              <colgroup>
                <col style={{ width: AUDIT_LOG_TABLE_COLUMNS.select }} />
                <col style={{ width: AUDIT_LOG_TABLE_COLUMNS.zeitpunkt }} />
                <col style={{ width: AUDIT_LOG_TABLE_COLUMNS.datenbereich }} />
                <col style={{ width: AUDIT_LOG_TABLE_COLUMNS.aktion }} />
                <col style={{ minWidth: AUDIT_LOG_TABLE_USER_MIN }} />
                <col style={{ width: AUDIT_LOG_TABLE_COLUMNS.aktionen }} />
              </colgroup>
              <TableHeader>
                {/* Kopfzeile ohne Hintergrund: fette Beschriftung und eine kräftigere Linie trennen sie von den Daten */}
                <TableRow className="border-b border-foreground/15 hover:bg-transparent dark:hover:bg-transparent">
                  <TableHead className="h-10 pl-4 pr-0 sm:pl-0 md:pl-4 hover:bg-transparent dark:hover:bg-transparent">
                    <div className="flex items-center">
                      <Checkbox
                        checked={allFilteredSelected ? true : someSelected ? "indeterminate" : false}
                        onCheckedChange={handleToggleAll}
                        aria-label="Alle Einträge auswählen"
                      />
                    </div>
                  </TableHead>
                  <TableHead className="h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent">Zeitpunkt</TableHead>
                  <TableHead className="h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent">Datenbereich</TableHead>
                  <TableHead className="h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent">Aktion</TableHead>
                  <TableHead className="h-10 whitespace-nowrap px-3 md:px-3 text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent">Geändert von</TableHead>
                  <TableHead className="h-10 whitespace-nowrap pl-0 pr-4 text-right text-[13px] font-semibold text-foreground hover:bg-transparent dark:hover:bg-transparent sm:pr-2 md:pl-0 md:pr-2">
                    <span className="sr-only">Aktionen</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody {...tbodyProps}>
                {!hasLoaded || (logs.length === 0 && isPending) ? (
                  Array.from({ length: 12 }).map((_, i) => (
                    <TableRow key={i} className="h-12 hover:bg-transparent">
                      <TableCell className="py-0 pl-4 pr-0 sm:pl-0 md:py-0 md:pl-4 md:pr-0"><Skeleton className="size-4 rounded" /></TableCell>
                      <TableCell className="px-3 py-0 md:px-3 md:py-0"><Skeleton className="h-3.5 w-28" /></TableCell>
                      <TableCell className="px-3 py-0 md:px-3 md:py-0"><Skeleton className="h-3.5 w-20" /></TableCell>
                      <TableCell className="px-3 py-0 md:px-3 md:py-0"><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell className="px-3 py-0 md:px-3 md:py-0"><Skeleton className="h-3.5 w-36" /></TableCell>
                      <TableCell className="px-0 py-0 md:px-0 md:py-0" />
                    </TableRow>
                  ))
                ) : filteredLogs.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="h-36 text-center text-sm text-muted-foreground">
                      <Info className="mx-auto mb-1.5 size-6 stroke-1 text-muted-foreground/60" />
                      Keine Logs gefunden.
                      <span className="mt-1 block text-xs text-muted-foreground/70">
                        Einträge werden nach {AUDIT_ROW_RETENTION_DAYS} Tagen gelöscht.
                      </span>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLogs.map(log => {
                    const TableIcon = getTableIcon(log.tabellenname);
                    const isSelected = selectedLogIds.has(log.id);
                    const tableLabel = TABLE_NAME_MAP[log.tabellenname] || log.tabellenname;
                    return (
                      <TableRow
                        key={log.id}
                        data-log-id={log.id}
                        tabIndex={0}
                        data-state={isSelected ? "selected" : undefined}
                        onClick={() => handleSelectLog(log.id)}
                        onKeyDown={(e) => {
                          // Nur Tastendruck auf der Zeile selbst: Checkbox und Aktionsmenü behalten ihre eigene Bedienung
                          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            handleSelectLog(log.id);
                          }
                        }}
                        className={cn(
                          "group h-12 cursor-pointer outline-none transition-colors focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                          isSelected ? "bg-primary/10 dark:bg-primary/20" : "hover:bg-gray-50 dark:hover:bg-gray-800/50",
                        )}
                      >
                        <TableCell className="py-0 pl-4 pr-0 sm:pl-0 md:py-0 md:pl-4 md:pr-0" onClick={(e) => e.stopPropagation()}>
                          {/* Flex statt inline-block: sonst sitzt die Checkbox auf der Textgrundlinie, ein paar Pixel über der Zeilenmitte */}
                          <div className="flex items-center">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => {
                                setSelectedLogIds(prev => {
                                  const next = new Set(prev);
                                  if (next.has(log.id)) {
                                    next.delete(log.id);
                                  } else {
                                    next.add(log.id);
                                  }
                                  return next;
                                });
                              }}
                              aria-label={TABLE_NAME_MAP[log.tabellenname] ? `Zeile auswählen: ${TABLE_NAME_MAP[log.tabellenname]}` : "Zeile auswählen"}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-0 text-sm tabular-nums text-muted-foreground md:px-3 md:py-0" suppressHydrationWarning>
                          {logDateFormatter.format(new Date(log.geaendert_am))}
                        </TableCell>
                        <TableCell className="px-3 py-0 md:px-3 md:py-0">
                          <span className="flex items-center gap-1.5 text-sm font-medium">
                            <TableIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 truncate" data-hover-anchor="bereich">{tableLabel}</span>
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-0 md:px-3 md:py-0">
                          <Badge variant="outline" className={cn("whitespace-nowrap rounded-md px-1.5 py-0 text-[10px] font-bold uppercase shadow-none", getActionBadgeColor(log.aktion))}>
                            {log.aktion === 'SOFT_DELETE' ? 'Papierkorb' : log.aktion}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3 py-0 md:px-3 md:py-0">
                          <div className="flex items-center gap-1.5 text-sm">
                            <User className="size-3.5 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 truncate font-medium" data-hover-anchor="user">{log.geaendert_von_name}</span>
                            {log.geaendert_von_email && (
                              <span className="hidden min-w-0 truncate text-xs font-normal text-muted-foreground lg:inline" data-hover-anchor="user">({log.geaendert_von_email})</span>
                            )}
                          </div>
                        </TableCell>
                        {/* md:-Varianten nötig: TableCell setzt ab md `md:p-4`, das pl-0/pr-2 und py-0 sonst überstimmt */}
                        <TableCell className="py-0 pl-0 pr-4 text-right sm:pr-2 md:py-0 md:pl-0 md:pr-2">
                          <ActionMenu
                            actions={[
                              { id: `open-${log.id}`, icon: Eye, label: "Details anzeigen", onClick: (e) => { e?.stopPropagation(); handleSelectLog(log.id); } },
                              { id: `copy-${log.id}`, icon: Copy, label: "Als JSON kopieren", onClick: async (e) => {
                                e?.stopPropagation();
                                try {
                                  await navigator.clipboard.writeText(JSON.stringify(log, null, 2));
                                  toast({ title: "Kopiert", description: "Log als JSON in die Zwischenablage kopiert.", variant: "success" });
                                } catch {
                                  toast({ title: "Fehler", description: "Konnte nicht in die Zwischenablage kopiert werden.", variant: "destructive" });
                                }
                              } },
                            ]}
                            shape="pill"
                            visibility="hover"
                            className="inline-flex"
                            stopPropagation
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}

                {/* Infinite scroll loading spinner */}
                {isPending && page > 1 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="py-8 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <svg className="animate-spin h-7 w-7 text-primary" style={{ animationDuration: "600ms" }} viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span className="text-sm font-medium text-muted-foreground">Weitere Einträge werden geladen...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
        {/* Reaching it loads the next page */}
        <div ref={sentinelRef} aria-hidden="true" className="h-px" />
      </div>
      {hoverCard}

      <SelectionPill count={selectedLogIds.size} noun={["Eintrag", "Einträge"]} onClear={() => setSelectedLogIds(new Set())}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectionPillAction icon={Download}>Export</SelectionPillAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="min-w-[110px]">
            <DropdownMenuItem onClick={() => handleBulkExport('csv')}>Als CSV</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleBulkExport('xlsx')}>Als XLSX</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SelectionPillAction icon={Copy}>Kopieren</SelectionPillAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="min-w-[110px]">
            <DropdownMenuItem onClick={() => handleBulkCopy('json')}>Als JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleBulkCopy('md')}>Als Markdown</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SelectionPill>

      {/* Slide-over details sheet */}
      <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
        <SheetContent
          className="w-full sm:max-w-[600px] flex flex-col h-full p-0 gap-0"
        >
          <div className="flex flex-col flex-1 min-h-0">
            <ScrollArea className="flex-1">
              <div className="max-w-[90%] mx-auto pt-10 sm:pt-14 pb-6 px-4 sm:px-8 space-y-4 sm:space-y-8">
                <div className="space-y-2 sm:space-y-3">
                  <div className="text-primary/80">
                    {detailedLog ? (() => {
                      const TableIcon = getTableIcon(detailedLog.tabellenname);
                      return <TableIcon className="h-8 w-8 sm:h-10 sm:w-10" />;
                    })() : <Clock className="h-8 w-8 sm:h-10 sm:w-10" />}
                  </div>
                  <div className="space-y-1">
                    <SheetTitle className="text-2xl sm:text-4xl font-bold tracking-tight">
                      Änderungsdetails
                    </SheetTitle>
                    <SheetDescription className="text-sm sm:text-base text-muted-foreground/80">
                      Detaillierter Verlauf des Systemereignisses und Feldunterschiede.
                    </SheetDescription>
                  </div>
                </div>

                {isDetailsLoading ? (
                  <AuditLogDetailSkeleton />
                ) : detailedLog ? (
                  <div className="space-y-8 sm:space-y-10">
                    {/* Ereignis section */}
                    <div className="sm:space-y-5 sm:pt-4 sm:border-t sm:border-border/40">
                      <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-muted-foreground/50 uppercase tracking-widest">
                        Ereignis
                      </div>
                      <div className="sm:grid sm:gap-5 space-y-3 sm:space-y-0">
                        <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-0.5 sm:space-y-0">
                          <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                            <Database className="size-3.5 text-zinc-500" />
                            Tabelle
                          </span>
                          <span className="text-sm font-medium flex items-center gap-1.5">
                            {(() => {
                              const Icon = getTableIcon(detailedLog.tabellenname);
                              return <Icon className="size-4 text-zinc-500" />;
                            })()}
                            {TABLE_NAME_MAP[detailedLog.tabellenname] || detailedLog.tabellenname}
                          </span>
                        </div>
                        <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-0.5 sm:space-y-0">
                          <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                            <Eye className="size-3.5 text-zinc-500" />
                            Aktion
                          </span>
                          <Badge variant="outline" className={cn("w-fit px-2.5 py-0.5 uppercase font-bold text-[10px] rounded-full", getActionBadgeColor(detailedLog.aktion))}>
                            {detailedLog.aktion === "SOFT_DELETE" ? "Papierkorb" : detailedLog.aktion}
                          </Badge>
                        </div>
                        <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-0.5 sm:space-y-0">
                          <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                            <Clock className="size-3.5 text-zinc-500" />
                            Zeitpunkt
                          </span>
                          <span className="text-sm font-medium" suppressHydrationWarning>
                            {logDateFormatter.format(new Date(detailedLog.geaendert_am))}
                          </span>
                        </div>
                        <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-0.5 sm:space-y-0">
                          <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                            <User className="size-3.5 text-zinc-500" />
                            Geändert von
                          </span>
                          <span className="text-sm font-medium">{detailedLog.geaendert_von_name}</span>
                        </div>
                        <div className="sm:grid sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4 space-y-0.5 sm:space-y-0">
                          <span className="text-sm text-muted-foreground/70 flex items-center gap-1.5">
                            <Key className="size-3.5 text-zinc-500" />
                            Datensatz-ID
                          </span>
                          <span className="text-sm font-mono text-muted-foreground select-all break-all">{detailedLog.datensatz_id}</span>
                        </div>
                      </div>
                    </div>

                    {/* Änderungen section */}
                    <div className="sm:space-y-5 sm:pt-4 sm:border-t sm:border-border/40">
                      <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-muted-foreground/50 uppercase tracking-widest">
                        Änderungen
                      </div>
                      {isAuditPayloadPurged(detailedLog) ? (
                        <div className="flex items-start gap-2 p-4 rounded-2xl border border-zinc-200/50 dark:border-zinc-800/50 text-sm text-muted-foreground/70">
                          <Info className="size-4 shrink-0 mt-0.5 text-muted-foreground/40" />
                          <span>
                            Die geänderten Feldwerte werden nach {AUDIT_PAYLOAD_RETENTION_DAYS} Tagen aus Datenschutzgründen entfernt und sind für diesen Eintrag nicht mehr verfügbar.
                            Wer wann welchen Datensatz geändert hat, bleibt weiterhin nachvollziehbar.
                          </span>
                        </div>
                      ) : (
                        <SimpleDiff
                          aktion={detailedLog.aktion}
                          alteDaten={detailedLog.alte_daten}
                          neueDaten={detailedLog.neue_daten}
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-center text-sm text-muted-foreground py-16">
                    Keine Details geladen.
                  </div>
                )}
              </div>
            </ScrollArea>
            
            <SheetFooter className="px-4 pb-8 pt-2 sm:p-8 sm:pb-14 sm:pt-4">
              <div className="max-w-[90%] mx-auto w-full flex gap-3">
                <Button 
                  variant="ghost" 
                  className="flex-1 rounded-xl h-11 text-muted-foreground hover:text-foreground hover:shadow-none"
                  onClick={() => setIsSheetOpen(false)}
                >
                  Schließen
                </Button>
              </div>
            </SheetFooter>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
