"use server";

/**
 * Server actions of the rooms of an apartment (GH-33).
 *
 * Principles:
 * - Thin actions: sign-in check -> module rights (fast failure, the database stays authoritative) -> input validation ->
 *   object scope -> database access -> error mapping (`lib/zimmer-errors.ts`) -> `revalidatePath` for writes -> log.
 * - Rooms (`Wohnungen_Zimmer`) and assignments of a room to a tenancy (`Wohnungen_Zimmer_Zuordnungen`) are written with plain
 *   `.insert()`, `.update()` and `.delete()` (RLS applies, the triggers `ZI001` to `ZI003` check the rules). An update or delete
 *   that affects no row is an error (`ZI006`), never a silent success.
 * - The Abrechnung does NOT read rooms. `zimmerVorschlagUebernehmenAction` is the only bridge: it loads everything again on
 *   the server, calculates the suggestion with `berechneZimmerVorschlag`, compares it with the areas the user saw (`erwartet`)
 *   and writes the server's numbers through the RPC `zimmer_flaechen_uebernehmen` (all or nothing) to
 *   `Mieter_Mietverhaeltnisse.flaeche`. Numbers of the client are never written.
 * - No personal data, amounts or IDs in logs: only the action name, the event and the error code.
 * - Expected errors are returned as `{ success: false, error: { message, code } }`, not thrown. Messages are German
 *   (formal address) and come from `lib/zimmer-errors.ts`. Read errors are errors, never an empty list.
 *
 * Money relevant (basis of the cost split) and security relevant (permissions): not production ready until the maintainer has
 * reviewed it. Which split of the common area is allowed depends on the contract (legal question, not assessed here).
 *
 * "use server" file: only async functions are exported as values (types are erased).
 */

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureAuth } from "@/lib/auth-utils";
import { MIETER_PERSON_EMBED, personAnzeigename, type Person } from "@/lib/personen";
import { hasPermission, type Aktion, type Modul } from "@/lib/permissions";
import { getAccessibleWohnungIds } from "@/lib/object-scope";
import { logAction } from "@/lib/logging-middleware";
import { mapZimmerError, zimmerFehler, ZIMMER_FEHLER_FALLBACK_MESSAGE, type ZimmerActionError, type ZimmerActionResult } from "@/lib/zimmer-errors";
import { berechneZimmerVorschlag, KEIN_VORSCHLAG_TEXTE } from "@/utils/zimmer-aufteilung";
import type { GemeinschaftsVerteilung, Zimmer, ZimmerTyp, ZimmerUebersicht, ZimmerZuordnung } from "@/types/Zimmer";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ZimmerSpeichernInput {
  wohnungId: string;
  /** `null`: create a new room. */
  zimmerId: string | null;
  /** Trimmed, 1 to 100 characters. */
  name: string;
  /** m², above 0 up to 100000, at most two decimals. */
  flaeche: number;
  typ: ZimmerTyp;
}

export interface ZimmerLoeschenInput {
  wohnungId: string;
  zimmerId: string;
}

export interface ZimmerZuordnenInput {
  wohnungId: string;
  zimmerId: string;
  mietverhaeltnisId: string;
  /** ISO date, inclusive. */
  gueltigAb: string;
  /** ISO date, inclusive, `null` = open end. */
  gueltigBis: string | null;
}

export interface ZuordnungAendernInput {
  zuordnungId: string;
  gueltigAb: string;
  gueltigBis: string | null;
}

export interface ZuordnungEntfernenInput {
  zuordnungId: string;
}

/** The areas the user saw. The action refuses to write when the server calculates something else. */
export interface ErwarteterVorschlag {
  vertraege: { mietverhaeltnisId: string; flaeche: number }[];
  leerstand: number;
}

export interface ZimmerVorschlagUebernehmenInput {
  wohnungId: string;
  /** ISO date the suggestion is calculated for. */
  stichtag: string;
  verteilung: GemeinschaftsVerteilung;
  erwartet: ErwarteterVorschlag;
}

type Step<T> = { ok: true; data: T } | { ok: false; error: ZimmerActionError };

/** Module and right an action needs. */
type Recht = readonly [Modul, Aktion];

// ---------------------------------------------------------------------------
// Constants and helpers (not exported: a "use server" file only exports async actions)
// ---------------------------------------------------------------------------

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Lower and upper limit of the database for dates (ISO strings compare correctly). */
const MIN_DATUM = "1900-01-01";
const MAX_DATUM = "2100-12-31";
/** Upper limit of an area in m², as the CHECK in the database. */
const FLAECHE_MAX = 100000;
const NAME_MAX_LAENGE = 100;
/** The function takes at most 50 entries. */
const MAX_VERTRAEGE = 50;
/** Start of the message `ensureAuth` throws for "not signed in" (`lib/auth-utils.ts`). */
const NOT_SIGNED_IN_MESSAGE_PREFIX = "Nicht authentifiziert";

const RECHT_WOHNUNG_LESEN: Recht = ["wohnungen", "ansehen"];
const RECHT_WOHNUNG_SCHREIBEN: readonly Recht[] = [
  ["wohnungen", "ansehen"],
  ["wohnungen", "bearbeiten"],
];
const RECHT_MIETER_SCHREIBEN: readonly Recht[] = [
  ["mieter", "ansehen"],
  ["mieter", "bearbeiten"],
];

function fail<T>(error: ZimmerActionError): Step<T> {
  return { ok: false, error };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function istUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** ISO date `YYYY-MM-DD` as a real calendar day within the database limits, or `null`. */
function pruefeIsoDatum(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDay = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!isRealDay || value < MIN_DATUM || value > MAX_DATUM) return null;
  return value;
}

/** Area in m²: a number above 0 up to 100000 with at most two decimals, otherwise `null`. No silent rounding. */
function pruefeFlaeche(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > FLAECHE_MAX) return null;
  const hundertstel = Math.round(value * 100);
  if (Math.abs(value * 100 - hundertstel) > 1e-6) return null;
  return hundertstel / 100;
}

/** Room name: a string, trimmed, 1 to 100 characters, otherwise `null`. */
function pruefeName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  const laenge = Array.from(name).length;
  return laenge >= 1 && laenge <= NAME_MAX_LAENGE ? name : null;
}

function pruefeTyp(value: unknown): ZimmerTyp | null {
  return value === "einzeln" || value === "gemeinschaft" ? value : null;
}

function pruefeVerteilung(value: unknown): GemeinschaftsVerteilung | null {
  return value === "gleich" || value === "groesse" ? value : null;
}

/** A number from the database (`numeric` may come back as a string), `null` if missing or not finite. */
function alsZahl(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const zahl = typeof value === "number" ? value : Number(value);
  return Number.isFinite(zahl) ? zahl : null;
}

function inHundertstel(wert: number): number {
  return Math.round(wert * 100);
}

/** `YYYY-MM-DD` of a date or timestamp string from the database, or `null`. */
function alsDatum(value: unknown): string | null {
  return typeof value === "string" && value.length >= 10 ? value.slice(0, 10) : null;
}

/** Object scope: a user who is restricted to certain houses only reaches their apartments (`42501` otherwise, same as the database). */
async function pruefeWohnungScope(wohnungId: string): Promise<Step<null>> {
  const wohnungIds = await getAccessibleWohnungIds();
  if (wohnungIds !== null && !wohnungIds.includes(wohnungId)) return fail(zimmerFehler("42501"));
  return { ok: true, data: null };
}

/**
 * Common flow of every action: sign-in -> module rights (all must be granted) -> `run` (validation and database access)
 * -> revalidation for writes -> log. Unexpected exceptions are caught and logged by kind only.
 */
async function runZimmerAction<T>(options: {
  actionName: string;
  rechte: readonly Recht[];
  schreibend: boolean;
  /** Pages to revalidate after a successful write (only for writes). */
  pfade?: readonly string[];
  run: (supabase: SupabaseClient) => Promise<Step<T>>;
}): Promise<ZimmerActionResult<T>> {
  const { actionName, rechte, schreibend, pfade = ["/wohnungen"], run } = options;

  const failure = (error: ZimmerActionError): ZimmerActionResult<T> => {
    const unexpected = error.code === "UNBEKANNT";
    logAction(actionName, unexpected ? "error" : "failed", { code: error.code });
    return { success: false, error };
  };

  // 1. Sign-in. Only "not signed in" means ZI005; other failures are infrastructure errors.
  let supabase: SupabaseClient;
  try {
    ({ supabase } = await ensureAuth());
  } catch (authError) {
    unstable_rethrow(authError);
    if (authError instanceof Error && authError.message.startsWith(NOT_SIGNED_IN_MESSAGE_PREFIX)) {
      return failure(zimmerFehler("ZI005"));
    }
    logAction(actionName, "error", { code: "AUTH_UNAVAILABLE" });
    return { success: false, error: { code: "UNBEKANNT", message: ZIMMER_FEHLER_FALLBACK_MESSAGE } };
  }

  try {
    // 2. Module rights (early rejection; the database checks again). No database call on failure.
    const erlaubt = await Promise.all(rechte.map(([modul, aktion]) => hasPermission(modul, aktion)));
    if (erlaubt.some((recht) => !recht)) return failure(zimmerFehler("42501"));

    // 3. Validation and database access
    const step = await run(supabase);
    if (!step.ok) return failure(step.error);

    // 4. Revalidation and log
    if (schreibend) {
      for (const pfad of pfade) revalidatePath(pfad);
    }
    logAction(actionName, "success", {});
    return { success: true, data: step.data };
  } catch (error) {
    unstable_rethrow(error);
    // Log the kind only: the message of an exception could contain request details.
    logAction(actionName, "error", { code: "UNEXPECTED" });
    return { success: false, error: { code: "UNBEKANNT", message: ZIMMER_FEHLER_FALLBACK_MESSAGE } };
  }
}

function parseZimmer(data: unknown): Zimmer[] | null {
  if (!Array.isArray(data)) return null;
  const liste: Zimmer[] = [];
  for (const row of data) {
    const record = asRecord(row);
    const flaeche = alsZahl(record?.flaeche);
    const typ = pruefeTyp(record?.typ);
    if (!record || !istUuid(record.id) || typeof record.name !== "string" || flaeche === null || flaeche <= 0 || !typ) return null;
    liste.push({ id: record.id, name: record.name, flaeche, typ });
  }
  return liste;
}

function parseZuordnungen(data: unknown): ZimmerZuordnung[] | null {
  if (!Array.isArray(data)) return null;
  const liste: ZimmerZuordnung[] = [];
  for (const row of data) {
    const record = asRecord(row);
    const ab = alsDatum(record?.gueltig_ab);
    const bis = record?.gueltig_bis === null || record?.gueltig_bis === undefined ? null : alsDatum(record.gueltig_bis);
    const bisUngueltig = record?.gueltig_bis !== null && record?.gueltig_bis !== undefined && bis === null;
    if (!record || !istUuid(record.id) || !istUuid(record.zimmer_id) || !istUuid(record.mietverhaeltnis_id) || !ab || bisUngueltig) return null;
    liste.push({ id: record.id, zimmer_id: record.zimmer_id, mietverhaeltnis_id: record.mietverhaeltnis_id, gueltig_ab: ab, gueltig_bis: bis });
  }
  return liste;
}

/**
 * Tenancies of the apartment as the suggestion needs them. As in the contract area notes (`ladeFlaechenStand`) and the
 * Abrechnung, a tenancy ends at the earlier of the contract end and the last move-out of its tenants (all moved out); without
 * tenant rows the contract dates apply. Names are for display only.
 */
function parseVertraege(vertraegeData: unknown, mieterData: unknown): ZimmerUebersicht["vertraege"] | null {
  if (!Array.isArray(vertraegeData) || !Array.isArray(mieterData)) return null;

  const auszugJeVertrag = new Map<string, string | null>();
  const namenJeVertrag = new Map<string, string[]>();
  for (const zeile of mieterData) {
    const record = asRecord(zeile);
    if (!record || typeof record.mietverhaeltnis_id !== "string") continue;
    const auszug = alsDatum(record.auszug);
    const bisher = auszugJeVertrag.get(record.mietverhaeltnis_id);
    // null = at least one tenant has not moved out
    auszugJeVertrag.set(record.mietverhaeltnis_id, bisher === null || auszug === null ? null : bisher === undefined || auszug > bisher ? auszug : bisher);
    const person = (Array.isArray(record.person) ? record.person[0] : record.person) as Person | null | undefined;
    const name = personAnzeigename(person);
    if (name) namenJeVertrag.set(record.mietverhaeltnis_id, [...(namenJeVertrag.get(record.mietverhaeltnis_id) ?? []), name]);
  }

  const liste: ZimmerUebersicht["vertraege"] = [];
  for (const zeile of vertraegeData) {
    const record = asRecord(zeile);
    const beginn = alsDatum(record?.vertragsbeginn);
    if (!record || !istUuid(record.id) || !beginn) return null;
    const flaeche = alsZahl(record.flaeche);
    const vertragsende = alsDatum(record.vertragsende);
    const letzterAuszug = auszugJeVertrag.get(record.id) ?? null;
    const namen = Array.from(new Set(namenJeVertrag.get(record.id) ?? [])).sort((a, b) => a.localeCompare(b, "de"));
    liste.push({
      id: record.id,
      beginn,
      ende: letzterAuszug !== null && (vertragsende === null || letzterAuszug < vertragsende) ? letzterAuszug : vertragsende,
      flaeche: flaeche !== null && flaeche > 0 ? flaeche : null,
      bezeichnung: namen.length > 0 ? namen.join(", ") : "Ohne Namen",
    });
  }
  liste.sort((a, b) => (a.beginn === b.beginn ? a.id.localeCompare(b.id) : a.beginn < b.beginn ? -1 : 1));
  return liste;
}

/**
 * Loads rooms, assignments and tenancies of an apartment under RLS. Any read problem is an error (never an empty list).
 * Tenancies and assignments need the right `mieter` `ansehen`: without it `vertraegeSichtbar` is `false` and both lists are empty.
 */
async function ladeUebersicht(supabase: SupabaseClient, wohnungId: string): Promise<Step<ZimmerUebersicht>> {
  const wohnungAntwort = await supabase.from("Wohnungen").select("id, groesse").eq("id", wohnungId).is("geloescht_am", null).maybeSingle();
  if (wohnungAntwort.error) return fail(mapZimmerError(wohnungAntwort.error));
  const wohnung = asRecord(wohnungAntwort.data);
  if (!wohnung) return fail(zimmerFehler("ZI006"));
  const groesse = alsZahl(wohnung.groesse);

  const zimmerAntwort = await supabase
    .from("Wohnungen_Zimmer")
    .select("id, name, flaeche, typ")
    .eq("wohnung_id", wohnungId)
    .order("erstellt_am", { ascending: true })
    .order("id", { ascending: true });
  if (zimmerAntwort.error) return fail(mapZimmerError(zimmerAntwort.error));
  const zimmer = parseZimmer(zimmerAntwort.data);
  if (!zimmer) return fail(zimmerFehler("UNBEKANNT"));

  const mieterSichtbar = await hasPermission("mieter", "ansehen");
  if (!mieterSichtbar) {
    return { ok: true, data: { wohnungsgroesse: groesse, zimmer, zuordnungen: [], vertraege: [], vertraegeSichtbar: false } };
  }

  const [zuordnungAntwort, vertragAntwort, mieterAntwort] = await Promise.all([
    supabase
      .from("Wohnungen_Zimmer_Zuordnungen")
      .select("id, zimmer_id, mietverhaeltnis_id, gueltig_ab, gueltig_bis")
      .eq("wohnung_id", wohnungId)
      .order("gueltig_ab", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("Mieter_Mietverhaeltnisse")
      .select("id, flaeche, vertragsbeginn, vertragsende")
      .eq("wohnung_id", wohnungId)
      .is("geloescht_am", null),
    supabase
      .from("Mieter")
      .select(`mietverhaeltnis_id, auszug, ${MIETER_PERSON_EMBED}`)
      .eq("wohnung_id", wohnungId)
      .is("geloescht_am", null),
  ]);
  for (const antwort of [zuordnungAntwort, vertragAntwort, mieterAntwort]) {
    if (antwort.error) return fail(mapZimmerError(antwort.error));
  }
  const zuordnungen = parseZuordnungen(zuordnungAntwort.data);
  const vertraege = parseVertraege(vertragAntwort.data, mieterAntwort.data);
  if (!zuordnungen || !vertraege) return fail(zimmerFehler("UNBEKANNT"));

  return { ok: true, data: { wohnungsgroesse: groesse, zimmer, zuordnungen, vertraege, vertraegeSichtbar: true } };
}

/** Rows of a write that must have touched exactly the expected row: no row back means RLS or a missing record (`ZI006`). */
function genauEineZeile(data: unknown): boolean {
  return Array.isArray(data) && data.length === 1;
}

/** Assignment row (apartment only) for the object scope of changes and deletions that only know the assignment ID. */
async function ladeZuordnungWohnung(supabase: SupabaseClient, zuordnungId: string): Promise<Step<string>> {
  const { data, error } = await supabase.from("Wohnungen_Zimmer_Zuordnungen").select("id, wohnung_id").eq("id", zuordnungId).maybeSingle();
  if (error) return fail(mapZimmerError(error));
  const record = asRecord(data);
  if (!record || !istUuid(record.wohnung_id)) return fail(zimmerFehler("ZI006"));
  const scope = await pruefeWohnungScope(record.wohnung_id);
  if (!scope.ok) return scope;
  return { ok: true, data: record.wohnung_id };
}

/** Period of an assignment: valid dates and the end not before the start (the database checks again with `ZI004`). */
function pruefeZeitraum(gueltigAb: unknown, gueltigBis: unknown): { ab: string; bis: string | null } | null {
  const ab = pruefeIsoDatum(gueltigAb);
  if (!ab) return null;
  if (gueltigBis === null) return { ab, bis: null };
  const bis = pruefeIsoDatum(gueltigBis);
  if (!bis || bis < ab) return null;
  return { ab, bis };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Rooms, assignments and tenancies of an apartment for the section in the apartment dialog. Rooms are ordered by creation
 * date and ID. Read errors are returned as errors. Tenancies and assignments only come with the right `mieter` `ansehen`
 * (`vertraegeSichtbar: false` otherwise).
 */
export async function zimmerUebersichtLadenAction(wohnungId: string): Promise<ZimmerActionResult<ZimmerUebersicht>> {
  return runZimmerAction<ZimmerUebersicht>({
    actionName: "zimmerUebersichtLaden",
    rechte: [RECHT_WOHNUNG_LESEN],
    schreibend: false,
    run: async (supabase) => {
      if (!istUuid(wohnungId)) return fail(zimmerFehler("ZI004"));
      const scope = await pruefeWohnungScope(wohnungId);
      if (!scope.ok) return scope;
      return ladeUebersicht(supabase, wohnungId);
    },
  });
}

/** Creates (`zimmerId: null`) or changes a room. A change that affects no row is an error. */
export async function zimmerSpeichernAction(input: ZimmerSpeichernInput): Promise<ZimmerActionResult<{ zimmerId: string }>> {
  return runZimmerAction<{ zimmerId: string }>({
    actionName: "zimmerSpeichern",
    rechte: RECHT_WOHNUNG_SCHREIBEN,
    schreibend: true,
    run: async (supabase) => {
      const wohnungId = input?.wohnungId;
      const zimmerId = input?.zimmerId;
      if (!istUuid(wohnungId) || (zimmerId !== null && !istUuid(zimmerId))) return fail(zimmerFehler("ZI004"));
      const name = pruefeName(input?.name);
      const flaeche = pruefeFlaeche(input?.flaeche);
      const typ = pruefeTyp(input?.typ);
      if (name === null || flaeche === null || typ === null) return fail(zimmerFehler("ZI004"));

      const scope = await pruefeWohnungScope(wohnungId);
      if (!scope.ok) return scope;

      if (zimmerId === null) {
        const { data, error } = await supabase.from("Wohnungen_Zimmer").insert({ wohnung_id: wohnungId, name, flaeche, typ }).select("id");
        if (error) return fail(mapZimmerError(error));
        const neu = Array.isArray(data) && data.length === 1 ? asRecord(data[0]) : null;
        if (!neu || !istUuid(neu.id)) return fail(zimmerFehler("UNBEKANNT"));
        return { ok: true, data: { zimmerId: neu.id } };
      }

      const { data, error } = await supabase
        .from("Wohnungen_Zimmer")
        .update({ name, flaeche, typ })
        .eq("id", zimmerId)
        .eq("wohnung_id", wohnungId)
        .select("id");
      if (error) return fail(mapZimmerError(error));
      if (!genauEineZeile(data)) return fail(zimmerFehler("ZI006"));
      return { ok: true, data: { zimmerId } };
    },
  });
}

/**
 * Deletes a room for good (no recycle bin; its assignments go with it, the audit log keeps the old values). A delete that
 * affects no row is an error.
 */
export async function zimmerLoeschenAction(input: ZimmerLoeschenInput): Promise<ZimmerActionResult> {
  return runZimmerAction<undefined>({
    actionName: "zimmerLoeschen",
    rechte: RECHT_WOHNUNG_SCHREIBEN,
    schreibend: true,
    run: async (supabase) => {
      const wohnungId = input?.wohnungId;
      const zimmerId = input?.zimmerId;
      if (!istUuid(wohnungId) || !istUuid(zimmerId)) return fail(zimmerFehler("ZI004"));
      const scope = await pruefeWohnungScope(wohnungId);
      if (!scope.ok) return scope;

      const { data, error } = await supabase.from("Wohnungen_Zimmer").delete().eq("id", zimmerId).eq("wohnung_id", wohnungId).select("id");
      if (error) return fail(mapZimmerError(error));
      if (!genauEineZeile(data)) return fail(zimmerFehler("ZI006"));
      return { ok: true, data: undefined };
    },
  });
}

/**
 * Assigns a single room to a tenancy for a period (both ends inclusive, `gueltigBis: null` = open). The database checks that
 * room and tenancy belong to the same apartment (composite foreign keys), the room type (`ZI001`) and overlaps (`ZI002`).
 */
export async function zimmerZuordnenAction(input: ZimmerZuordnenInput): Promise<ZimmerActionResult<{ zuordnungId: string }>> {
  return runZimmerAction<{ zuordnungId: string }>({
    actionName: "zimmerZuordnen",
    rechte: RECHT_MIETER_SCHREIBEN,
    schreibend: true,
    run: async (supabase) => {
      const wohnungId = input?.wohnungId;
      const zimmerId = input?.zimmerId;
      const mietverhaeltnisId = input?.mietverhaeltnisId;
      if (!istUuid(wohnungId) || !istUuid(zimmerId) || !istUuid(mietverhaeltnisId)) return fail(zimmerFehler("ZI004"));
      const zeitraum = pruefeZeitraum(input?.gueltigAb, input?.gueltigBis);
      if (!zeitraum) return fail(zimmerFehler("ZI004"));

      const scope = await pruefeWohnungScope(wohnungId);
      if (!scope.ok) return scope;

      const { data, error } = await supabase
        .from("Wohnungen_Zimmer_Zuordnungen")
        .insert({ wohnung_id: wohnungId, zimmer_id: zimmerId, mietverhaeltnis_id: mietverhaeltnisId, gueltig_ab: zeitraum.ab, gueltig_bis: zeitraum.bis })
        .select("id");
      if (error) return fail(mapZimmerError(error));
      const neu = Array.isArray(data) && data.length === 1 ? asRecord(data[0]) : null;
      if (!neu || !istUuid(neu.id)) return fail(zimmerFehler("UNBEKANNT"));
      return { ok: true, data: { zuordnungId: neu.id } };
    },
  });
}

/** Changes the period of an assignment. Room, apartment and tenancy cannot be changed (`ZI003`). No row affected is an error. */
export async function zuordnungAendernAction(input: ZuordnungAendernInput): Promise<ZimmerActionResult> {
  return runZimmerAction<undefined>({
    actionName: "zuordnungAendern",
    rechte: RECHT_MIETER_SCHREIBEN,
    schreibend: true,
    run: async (supabase) => {
      const zuordnungId = input?.zuordnungId;
      if (!istUuid(zuordnungId)) return fail(zimmerFehler("ZI004"));
      const zeitraum = pruefeZeitraum(input?.gueltigAb, input?.gueltigBis);
      if (!zeitraum) return fail(zimmerFehler("ZI004"));

      const wohnung = await ladeZuordnungWohnung(supabase, zuordnungId);
      if (!wohnung.ok) return wohnung;

      const { data, error } = await supabase
        .from("Wohnungen_Zimmer_Zuordnungen")
        .update({ gueltig_ab: zeitraum.ab, gueltig_bis: zeitraum.bis })
        .eq("id", zuordnungId)
        .select("id");
      if (error) return fail(mapZimmerError(error));
      if (!genauEineZeile(data)) return fail(zimmerFehler("ZI006"));
      return { ok: true, data: undefined };
    },
  });
}

/** Removes an assignment for good (no recycle bin). A delete that affects no row is an error. */
export async function zuordnungEntfernenAction(input: ZuordnungEntfernenInput): Promise<ZimmerActionResult> {
  return runZimmerAction<undefined>({
    actionName: "zuordnungEntfernen",
    rechte: RECHT_MIETER_SCHREIBEN,
    schreibend: true,
    run: async (supabase) => {
      const zuordnungId = input?.zuordnungId;
      if (!istUuid(zuordnungId)) return fail(zimmerFehler("ZI004"));

      const wohnung = await ladeZuordnungWohnung(supabase, zuordnungId);
      if (!wohnung.ok) return wohnung;

      const { data, error } = await supabase.from("Wohnungen_Zimmer_Zuordnungen").delete().eq("id", zuordnungId).select("id");
      if (error) return fail(mapZimmerError(error));
      if (!genauEineZeile(data)) return fail(zimmerFehler("ZI006"));
      return { ok: true, data: undefined };
    },
  });
}

/** Shape check of `erwartet`: at most 50 tenancies with unique IDs and finite areas, finite vacancy. */
function pruefeErwartet(value: unknown): ErwarteterVorschlag | null {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.vertraege) || record.vertraege.length > MAX_VERTRAEGE) return null;
  const leerstand = record.leerstand;
  if (typeof leerstand !== "number" || !Number.isFinite(leerstand)) return null;
  const ids = new Set<string>();
  const vertraege: ErwarteterVorschlag["vertraege"] = [];
  for (const eintrag of record.vertraege) {
    const e = asRecord(eintrag);
    if (!e || !istUuid(e.mietverhaeltnisId) || ids.has(e.mietverhaeltnisId)) return null;
    if (typeof e.flaeche !== "number" || !Number.isFinite(e.flaeche)) return null;
    ids.add(e.mietverhaeltnisId);
    vertraege.push({ mietverhaeltnisId: e.mietverhaeltnisId, flaeche: e.flaeche });
  }
  return { vertraege, leerstand };
}

/**
 * Accepts the suggested contract areas of the key date: loads everything again on the server, calculates with
 * `berechneZimmerVorschlag`, compares the result with `erwartet` (hundredths of m²) and refuses with `VORSCHLAG_GEAENDERT` if
 * anything differs. Then it calls the RPC `zimmer_flaechen_uebernehmen` once (all or nothing) with the server's numbers, never
 * with the client's. The area is not versioned: it also applies to earlier periods when their Abrechnung is calculated again.
 */
export async function zimmerVorschlagUebernehmenAction(
  input: ZimmerVorschlagUebernehmenInput
): Promise<ZimmerActionResult<{ anzahl: number }>> {
  return runZimmerAction<{ anzahl: number }>({
    actionName: "zimmerVorschlagUebernehmen",
    rechte: [RECHT_WOHNUNG_LESEN, ...RECHT_MIETER_SCHREIBEN],
    schreibend: true,
    pfade: ["/wohnungen", "/mieter", "/finanzen"],
    run: async (supabase) => {
      const wohnungId = input?.wohnungId;
      if (!istUuid(wohnungId)) return fail(zimmerFehler("ZI004"));
      const stichtag = pruefeIsoDatum(input?.stichtag);
      const verteilung = pruefeVerteilung(input?.verteilung);
      const erwartet = pruefeErwartet(input?.erwartet);
      if (!stichtag || !verteilung || !erwartet) return fail(zimmerFehler("ZI004"));

      const scope = await pruefeWohnungScope(wohnungId);
      if (!scope.ok) return scope;

      const uebersicht = await ladeUebersicht(supabase, wohnungId);
      if (!uebersicht.ok) return uebersicht;
      if (!uebersicht.data.vertraegeSichtbar) return fail(zimmerFehler("42501"));

      const vorschlag = berechneZimmerVorschlag({
        wohnungsgroesse: uebersicht.data.wohnungsgroesse,
        zimmer: uebersicht.data.zimmer,
        zuordnungen: uebersicht.data.zuordnungen,
        vertraege: uebersicht.data.vertraege,
        stichtag,
        verteilung,
      });
      if (vorschlag.status !== "vorschlag") {
        return fail({ code: "KEIN_VORSCHLAG", message: KEIN_VORSCHLAG_TEXTE[vorschlag.grund] });
      }

      // The user confirmed the numbers they saw: anything else (also the vacancy) means the data changed meanwhile.
      const erwarteteFlaechen = new Map(erwartet.vertraege.map((eintrag) => [eintrag.mietverhaeltnisId, inHundertstel(eintrag.flaeche)]));
      const gleich =
        vorschlag.vertraege.length === erwarteteFlaechen.size &&
        inHundertstel(vorschlag.leerstand) === inHundertstel(erwartet.leerstand) &&
        vorschlag.vertraege.every((eintrag) => erwarteteFlaechen.get(eintrag.mietverhaeltnisId) === inHundertstel(eintrag.flaeche));
      if (!gleich) return fail(zimmerFehler("VORSCHLAG_GEAENDERT"));

      const flaechen = vorschlag.vertraege.map((eintrag) => ({ mietverhaeltnis_id: eintrag.mietverhaeltnisId, flaeche: inHundertstel(eintrag.flaeche) / 100 }));
      const { data, error } = await supabase.rpc("zimmer_flaechen_uebernehmen", { p_wohnung_id: wohnungId, p_flaechen: flaechen });
      if (error) return fail(mapZimmerError(error));
      // The function returns the number of updated tenancies; anything else is not what was asked for
      if (data !== flaechen.length) return fail(zimmerFehler("UNBEKANNT"));
      return { ok: true, data: { anzahl: flaechen.length } };
    },
  });
}
