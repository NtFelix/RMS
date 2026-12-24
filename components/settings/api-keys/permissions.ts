import { AVAILABLE_ACTIONS, AVAILABLE_MODULES } from "./types";

/** Rechte je Modul und Aktion, wie sie an die Routen gesendet werden: `{ haeuser: { ansehen: true } }`. */
export type PermissionMap = Record<string, Record<string, boolean>>;

/** `null` = alle Häuser, sonst nur die genannten (leeres Array = kein Haus). Gleiche Bedeutung wie in der Datenbank. */
export type HouseScope = string[] | null;

/** Obergrenze der wählbaren Rechte. `null` = keine Grenze (Inhaber, Administratoren). */
export type PermissionLimit = PermissionMap | null;

const READ_ACTION = "ansehen";

/** Liest Rechte aus beiden gespeicherten Formaten (Aktionsliste oder Objekt) und behält nur gesetzte Aktionen. */
export function normalizePermissions(berechtigungen: Record<string, unknown> | null | undefined): PermissionMap {
  const rawModules = berechtigungen?.module;
  if (!rawModules || typeof rawModules !== "object" || Array.isArray(rawModules)) return {};

  const result: PermissionMap = {};
  for (const [modul, actions] of Object.entries(rawModules)) {
    const active = Array.isArray(actions)
      ? actions.filter((a): a is string => typeof a === "string")
      : actions && typeof actions === "object"
        ? Object.entries(actions).filter(([, on]) => on === true || on === "true").map(([a]) => a)
        : [];
    if (active.length > 0) {
      result[modul] = Object.fromEntries(active.map((a) => [a, true]));
    }
  }
  return result;
}

export function normalizeHouseScope(berechtigungen: Record<string, unknown> | null | undefined): HouseScope {
  const raw = berechtigungen?.haeuser;
  return Array.isArray(raw) ? raw.filter((h): h is string => typeof h === "string") : null;
}

export function isActionAllowed(limit: PermissionLimit, modul: string, aktion: string): boolean {
  return limit === null || limit[modul]?.[aktion] === true;
}

/**
 * Setzt oder entzieht eine Aktion. Schreibrechte setzen das Leserecht mit (sofern erlaubt), der Entzug des
 * Leserechts nimmt die Schreibrechte mit: Ein Schlüssel, der ändern, aber nicht lesen darf, ist kein sinnvoller Zustand.
 */
export function setAction(
  permissions: PermissionMap,
  modul: string,
  aktion: string,
  on: boolean,
  limit: PermissionLimit = null
): PermissionMap {
  const next = { ...permissions };
  if (on) {
    if (!isActionAllowed(limit, modul, aktion)) return permissions;
    next[modul] = { ...next[modul], [aktion]: true };
    if (isActionAllowed(limit, modul, READ_ACTION)) next[modul][READ_ACTION] = true;
    return next;
  }
  if (aktion === READ_ACTION) {
    delete next[modul];
    return next;
  }
  const rest = { ...next[modul] };
  delete rest[aktion];
  if (Object.keys(rest).length > 0) next[modul] = rest;
  else delete next[modul];
  return next;
}

/** Was sich bei der Freigabe höchstens vergeben lässt: die Rechte des Antragstellers. */
export interface ApprovalLimit {
  permissions: PermissionLimit;
  houses: HouseScope;
}

/** Antwort von `freigabe-grenze`. `null` = der Antrag selbst ist die Obergrenze, Ergänzen ist nicht möglich. */
export function parseApprovalLimit(data: Record<string, unknown> | null | undefined): ApprovalLimit | null {
  if (data?.erweiterbar !== true) return null;
  const berechtigungen = data.berechtigungen as Record<string, unknown> | null | undefined;
  return {
    permissions: berechtigungen?.all === true ? null : normalizePermissions(berechtigungen),
    houses: normalizeHouseScope(data),
  };
}

/** Entfernt Rechte außerhalb der Obergrenze, z. B. solche, die der Antragsteller seit dem Antrag verloren hat. */
export function capPermissions(permissions: PermissionMap, limit: PermissionLimit): PermissionMap {
  return filterActions(permissions, (modul, aktion) => isActionAllowed(limit, modul, aktion));
}

export function capHouseScope(scope: HouseScope, limit: HouseScope): HouseScope {
  if (limit === null) return scope;
  return scope === null ? limit : scope.filter((id) => limit.includes(id));
}

function filterActions(permissions: PermissionMap, keep: (modul: string, aktion: string) => boolean): PermissionMap {
  const result: PermissionMap = {};
  for (const [modul, actions] of Object.entries(permissions)) {
    const kept = Object.keys(actions).filter((a) => actions[a] && keep(modul, a));
    if (kept.length > 0) result[modul] = Object.fromEntries(kept.map((a) => [a, true]));
  }
  return result;
}

/** Rechte und Häuser, die über eine Vergleichsbasis hinausgehen. */
export interface PermissionDiff {
  permissions: PermissionMap;
  /** Zusätzliche Häuser, `null` = alle Häuser statt einer Auswahl. */
  houses: HouseScope;
}

/** Was von `permissions` und `houses` nicht durch die Obergrenze gedeckt ist. */
export function getExcess(permissions: PermissionMap, houses: HouseScope, limit: ApprovalLimit): PermissionDiff {
  return {
    permissions: filterActions(permissions, (modul, aktion) => !isActionAllowed(limit.permissions, modul, aktion)),
    houses: limit.houses === null ? [] : houses === null ? null : houses.filter((id) => !limit.houses!.includes(id)),
  };
}

/** Beantragte Rechte, die der Antragsteller selbst nicht (mehr) hat. Die Datenbank erteilt sie nicht. */
export function getUnavailable(requested: Record<string, unknown> | null, limit: ApprovalLimit): PermissionDiff {
  return getExcess(normalizePermissions(requested), normalizeHouseScope(requested), limit);
}

/** Was eine Freigabe über den Antrag hinaus vergibt. Anträge ohne Rechteangabe geben keine Grenze vor. */
export function getAdditions(
  permissions: PermissionMap,
  houses: HouseScope,
  requested: Record<string, unknown> | null
): PermissionDiff {
  if (!requested) return { permissions: {}, houses: [] };
  return getExcess(permissions, houses, {
    permissions: normalizePermissions(requested),
    houses: normalizeHouseScope(requested),
  });
}

export function hasDiff({ permissions, houses }: PermissionDiff): boolean {
  return hasAnyPermission(permissions) || houses === null || houses.length > 0;
}

type CheckState = boolean | "indeterminate";

function toCheckState(active: number, total: number): CheckState {
  if (active === 0) return false;
  return active === total ? true : "indeterminate";
}

/** Zustand einer Spalte über alle Module, in denen die Aktion erlaubt ist. */
export function getColumnState(permissions: PermissionMap, aktion: string, limit: PermissionLimit = null): CheckState {
  const allowed = AVAILABLE_MODULES.filter((m) => isActionAllowed(limit, m.id, aktion));
  return toCheckState(allowed.filter((m) => permissions[m.id]?.[aktion]).length, allowed.length);
}

export function setColumn(
  permissions: PermissionMap,
  aktion: string,
  on: boolean,
  limit: PermissionLimit = null
): PermissionMap {
  return AVAILABLE_MODULES.filter((m) => isActionAllowed(limit, m.id, aktion)).reduce(
    (acc, m) => setAction(acc, m.id, aktion, on, limit),
    permissions
  );
}

/** Zustand eines Moduls über alle dort erlaubten Aktionen. */
export function getModuleState(permissions: PermissionMap, modul: string, limit: PermissionLimit = null): CheckState {
  const allowed = AVAILABLE_ACTIONS.filter((a) => isActionAllowed(limit, modul, a.id));
  return toCheckState(allowed.filter((a) => permissions[modul]?.[a.id]).length, allowed.length);
}

/** Gibt oder entzieht einem Modul alle erlaubten Rechte auf einmal. */
export function setModule(
  permissions: PermissionMap,
  modul: string,
  on: boolean,
  limit: PermissionLimit = null
): PermissionMap {
  const others = { ...permissions };
  delete others[modul];
  const allowed = on ? AVAILABLE_ACTIONS.filter((a) => isActionAllowed(limit, modul, a.id)) : [];
  if (allowed.length === 0) return others;
  return { ...others, [modul]: Object.fromEntries(allowed.map((a) => [a.id, true])) };
}

export function hasAnyPermission(permissions: PermissionMap): boolean {
  return Object.values(permissions).some((actions) => Object.values(actions).some(Boolean));
}

export interface ModuleSummary {
  id: string;
  label: string;
  actions: string;
  /** Enthält mehr als das Leserecht. */
  canWrite: boolean;
}

/** Lesbare Zusammenfassung in der Reihenfolge der Modulliste, unbekannte Module am Ende. */
export function summarizePermissions(permissions: PermissionMap): ModuleSummary[] {
  const known = AVAILABLE_MODULES.map((m) => m.id as string);
  const ids = [...known.filter((id) => permissions[id]), ...Object.keys(permissions).filter((id) => !known.includes(id))];

  return ids.map((id) => {
    const active = Object.keys(permissions[id]).filter((a) => permissions[id][a]);
    const labels = AVAILABLE_ACTIONS.filter((a) => active.includes(a.id)).map((a) => a.label as string);
    const unknown = active.filter((a) => !AVAILABLE_ACTIONS.some((known) => known.id === a));
    return {
      id,
      label: AVAILABLE_MODULES.find((m) => m.id === id)?.label ?? id,
      actions: labels.length === AVAILABLE_ACTIONS.length ? "Vollzugriff" : [...labels, ...unknown].join(", "),
      canWrite: active.some((a) => a !== READ_ACTION),
    };
  });
}

/** Lesbare Aufzählung, z. B. „Zähler (Ansehen), Haus Nord“. */
export function describeDiff(diff: PermissionDiff, houses: { id: string; name: string }[]): string {
  return [
    ...summarizePermissions(diff.permissions).map((m) => `${m.label} (${m.actions})`),
    ...(diff.houses === null
      ? ["Alle Häuser"]
      : diff.houses.map((id) => houses.find((h) => h.id === id)?.name ?? "Unbekanntes Haus")),
  ].join(", ");
}

export const EXPIRY_OPTIONS = [
  { value: "30", label: "30 Tage" },
  { value: "90", label: "90 Tage" },
  { value: "365", label: "1 Jahr" },
  { value: "never", label: "Unbegrenzt" },
  { value: "custom", label: "Eigenes Datum" },
] as const;

export type ExpiryOption = (typeof EXPIRY_OPTIONS)[number]["value"];

/**
 * Ablaufzeitpunkt zur Auswahl, immer am Ende des lokalen Tages: „Gültig bis 23.03.“ schließt den 23.03. ein.
 * `null` = unbegrenzt, `undefined` = eigenes Datum gewählt, aber noch keines angegeben.
 */
export function resolveExpiry(option: ExpiryOption, customDate?: Date, now: Date = new Date()): Date | null | undefined {
  if (option === "never") return null;
  if (option === "custom" && !customDate) return undefined;
  const date = new Date(option === "custom" ? customDate! : now);
  if (option !== "custom") date.setDate(date.getDate() + Number(option));
  date.setHours(23, 59, 59, 0);
  return date;
}
