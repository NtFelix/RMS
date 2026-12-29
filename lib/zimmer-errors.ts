/**
 * Error mapping for the rooms of an apartment (GH-33).
 *
 * Contract between database and app: the room tables, their triggers and the function `zimmer_flaechen_uebernehmen`
 * raise with a `ZInnn` code in `error.code` (PostgREST passes it on). The app branches on that code, never on the
 * message text. Only the fixed German messages below leave this function: database messages, `details` and `hint` are
 * never passed on (they can contain IDs or values). Unknown codes get the fixed fallback and the code `UNBEKANNT`.
 *
 * Besides the database codes there are two codes the actions raise themselves: `VORSCHLAG_GEAENDERT` (the suggestion
 * changed since the user saw it) and `KEIN_VORSCHLAG` (there is no suggestion to accept).
 *
 * Not a "use server" file (it exports non-async functions, constants and types).
 */

/** Stable error codes (SQLSTATE of the database, `42501` for missing permission or scope, two codes of the app). */
export type ZimmerFehlerCode =
  | "ZI001"
  | "ZI002"
  | "ZI003"
  | "ZI004"
  | "ZI005"
  | "ZI006"
  | "42501"
  | "23503"
  | "23505"
  | "VORSCHLAG_GEAENDERT"
  | "KEIN_VORSCHLAG"
  | "UNBEKANNT";

export interface ZimmerActionError {
  message: string;
  code: ZimmerFehlerCode;
}

export type ZimmerActionResult<T = undefined> =
  | { success: true; data: T }
  | { success: false; error: ZimmerActionError };

/** Shape of a PostgREST/Supabase error as far as it is used here. */
interface ZimmerRpcError {
  code?: unknown;
  message?: unknown;
}

export const ZIMMER_FEHLER_FALLBACK_MESSAGE = "Die Aktion konnte nicht ausgeführt werden. Bitte versuchen Sie es erneut.";

/** SQLSTATE of a violated CHECK constraint (e.g. area or period out of range). Mapped to `ZI004`. */
const CHECK_VERLETZT_CODE = "23514";

/** PostgREST codes for an invalid (`PGRST301`) or expired (`PGRST303`) JWT: the user has to sign in again (`ZI005`). */
const JWT_FEHLER_CODES: ReadonlySet<string> = new Set(["PGRST301", "PGRST303"]);

// Map instead of a plain object: the code comes from outside and must not hit `Object.prototype` keys.
const MESSAGES = new Map<ZimmerFehlerCode, string>([
  ["ZI001", "Nur Einzelzimmer können einem Mietverhältnis zugeordnet werden. Ein zugeordnetes Zimmer kann nicht zum Gemeinschaftsraum werden."],
  ["ZI002", "Das Zimmer ist in diesem Zeitraum bereits einem anderen Mietverhältnis zugeordnet. Bitte passen Sie die Zeiträume an."],
  ["ZI003", "Zimmer, Wohnung und Mietverhältnis einer Zuordnung können nicht nachträglich geändert werden. Bitte legen Sie die Zuordnung neu an."],
  ["ZI004", "Die Eingabe ist ungültig. Bitte prüfen Sie Name, Fläche und Zeitraum."],
  ["ZI005", "Bitte melden Sie sich erneut an."],
  ["ZI006", "Die Wohnung, das Zimmer oder das Mietverhältnis wurde nicht gefunden oder ist nicht sichtbar."],
  ["42501", "Für diese Aktion fehlt die Berechtigung (Modul Wohnungen oder Mieter)."],
  ["23503", "Das Zimmer, die Wohnung oder das Mietverhältnis existiert nicht oder gehört nicht zu dieser Wohnung."],
  ["23505", "Ein Eintrag mit diesen Angaben existiert bereits."],
  [
    "VORSCHLAG_GEAENDERT",
    "Der Vorschlag hat sich seit der Anzeige geändert (Zimmer, Zuordnungen, Verträge oder Wohnungsgröße). Es wurde nichts gespeichert. Bitte laden Sie die Ansicht neu und prüfen Sie den Vorschlag erneut.",
  ],
  ["KEIN_VORSCHLAG", "Für diese Wohnung gibt es zum gewählten Stichtag keinen Vorschlag, der übernommen werden könnte."],
  ["UNBEKANNT", ZIMMER_FEHLER_FALLBACK_MESSAGE],
]);

const KNOWN_CODES: ReadonlySet<string> = new Set(MESSAGES.keys());

/** Error for a fixed code, for errors the actions detect themselves (e.g. validation with `ZI004`). */
export function zimmerFehler(code: ZimmerFehlerCode): ZimmerActionError {
  return { code, message: MESSAGES.get(code) ?? ZIMMER_FEHLER_FALLBACK_MESSAGE };
}

/**
 * Maps an error of a room query or RPC to the UI error. Never throws; `null`, `undefined` and non-object values yield
 * the fallback with code `UNBEKANNT`. `23514` (CHECK) is `ZI004`, an invalid JWT is `ZI005`.
 */
export function mapZimmerError(error: unknown): ZimmerActionError {
  if (!error || typeof error !== "object") return zimmerFehler("UNBEKANNT");

  const rawCode = (error as ZimmerRpcError).code;
  if (typeof rawCode !== "string") return zimmerFehler("UNBEKANNT");
  if (rawCode === CHECK_VERLETZT_CODE) return zimmerFehler("ZI004");

  const code = JWT_FEHLER_CODES.has(rawCode) ? "ZI005" : rawCode;
  // The two codes of the app itself never come from the database
  if (code === "VORSCHLAG_GEAENDERT" || code === "KEIN_VORSCHLAG") return zimmerFehler("UNBEKANNT");
  if (KNOWN_CODES.has(code)) return zimmerFehler(code as ZimmerFehlerCode);

  return zimmerFehler("UNBEKANNT");
}
