const euroGanz = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euroGenau = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const ganz = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

export const euro = (wert: number) => euroGanz.format(wert);
/** Miete pro m²; "–", wenn die Fläche fehlt */
export const proQm = (wert: number | null) => (wert === null ? "–" : euroGenau.format(wert));
export const zahl = (wert: number) => ganz.format(wert);
export const qm = (wert: number) => (wert > 0 ? `${ganz.format(wert)} m²` : "–");
export const prozent = (teil: number, ganzes: number) => (ganzes > 0 ? `${Math.round((teil / ganzes) * 100)} %` : "–");

/** Textfarbe für Leerstand, wie in der Rail */
export const LEERSTAND_TEXT = "text-amber-700 dark:text-amber-400";

/** Farbe der Balken und des vermieteten Teils. Dunkel heller als primary: das ist auf der Kachel kaum zu sehen. */
export const BALKEN_FLAECHE = "bg-primary dark:bg-[#5f7fb3]";
export const BALKEN_STRICH = "stroke-primary dark:stroke-[#5f7fb3]";
