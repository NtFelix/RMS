import { deleteCookie, getCookie, setCookie } from "@/utils/cookies";

/** Ansichten von /haeuser, wie sie in ?tab= stehen: Karte, Tabelle, Auswertung. */
export const HAEUSER_ANSICHTEN = ["portfolio", "houses", "overview"] as const;
export type HaeuserAnsicht = (typeof HAEUSER_ANSICHTEN)[number];

/** Ohne gemerkte Wahl öffnet die Seite mit der Karte. */
export const HAEUSER_START: HaeuserAnsicht = "portfolio";

/** Cookie statt localStorage: der Server muss die Ansicht kennen, sonst blitzt beim Laden zuerst die falsche auf. */
export const HAEUSER_ANSICHT_COOKIE = "haeuser_ansicht";

/** null, wenn nichts oder etwas Unbekanntes gemerkt ist. */
export function alsHaeuserAnsicht(wert: string | null | undefined): HaeuserAnsicht | null {
  return HAEUSER_ANSICHTEN.find((ansicht) => ansicht === wert) ?? null;
}

/** Wahl dieses Besuchs. Bleibt im Arbeitsspeicher und gilt auch ohne Einwilligung in Präferenz-Cookies. */
let gewaehlt: HaeuserAnsicht | null = null;

/** Nur im Browser: die zuletzt gewählte Ansicht, auf dem Server null. */
export function gemerkteHaeuserAnsicht(): HaeuserAnsicht | null {
  return gewaehlt ?? alsHaeuserAnsicht(getCookie(HAEUSER_ANSICHT_COOKIE));
}

/**
 * Über den Besuch hinaus merkt sich die Seite die Ansicht nur mit Einwilligung: UI-Präferenzen sind laut
 * Datenschutzerklärung (6.1) einwilligungspflichtige Cookies. Wer nie umschaltet, bekommt keinen.
 */
export function merkeHaeuserAnsicht(ansicht: HaeuserAnsicht) {
  gewaehlt = ansicht;
  const imCookie = alsHaeuserAnsicht(getCookie(HAEUSER_ANSICHT_COOKIE)) ?? HAEUSER_START;
  if (ansicht !== imCookie && localStorage.getItem("cookieConsent") === "all") setCookie(HAEUSER_ANSICHT_COOKIE, ansicht);
}

export function vergissHaeuserAnsicht() {
  gewaehlt = null;
  deleteCookie(HAEUSER_ANSICHT_COOKIE);
}
