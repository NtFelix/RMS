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
