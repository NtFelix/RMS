/**
 * Farbe je Zählerart (die Farbe gehört zur Art, nicht zur Position: sie ändert sich nicht, wenn eine Art fehlt).
 * Die Reihenfolge ist die des validierten Kategorienschemas (blau, orange, aqua, gelb, magenta, grün); im Dark Mode
 * die zugehörigen dunklen Stufen.
 */
const ART_FARBEN: Record<string, { light: string; dark: string }> = {
  kaltwasser: { light: "#257de0", dark: "#338ced" },
  warmwasser: { light: "#f47230", dark: "#e76624" },
  gas: { light: "#00b894", dark: "#00a888" },
  strom: { light: "#f2a600", dark: "#d28e05" },
  waermemenge: { light: "#ee7fac", dark: "#e24d8b" },
  heizkostenverteiler: { light: "#008a17", dark: "#0aac23" },
};
const UNBEKANNT_FARBE = { light: "#6a4ce2", dark: "#9887ef" };
export const farbeVon = (typ: string) => ART_FARBEN[typ] ?? UNBEKANNT_FARBE;

/** Hell die Primärfarbe; im Dark Mode ist sie zu dunkel für Marken auf der Karte, dort eine hellere Stufe desselben Blaus. */
export const EINNAHMEN_FARBE = { light: "hsl(var(--primary))", dark: "hsl(212 55% 66%)" };
export const AUSGABEN_FARBE = { light: "#f47230", dark: "#e76624" };

/** Für Legendenpunkte: dieselbe Farbe wie die Balken, auch im Dark Mode. Zusammen mit `punktStil` verwenden. */
export const PUNKT_CLASS = "size-2.5 shrink-0 rounded-full bg-(--punkt) dark:bg-(--punkt-dunkel)";
export const punktStil = (farbe: { light: string; dark: string }) =>
  ({ "--punkt": farbe.light, "--punkt-dunkel": farbe.dark }) as React.CSSProperties;
