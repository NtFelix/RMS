import type { Rahmen } from "./zeichner";

/** Ausschnitt der Szene: Zoom um die linke obere Ecke und Verschiebung. */
export interface Kamera {
  zoom: number;
  /** Verschiebung in Prozent der Szene. */
  x: number;
  y: number;
}
/** Das ganze Haus im Bild. */
export const TOTALE: Kamera = { zoom: 1, x: 0, y: 0 };

/** Kamera, die auf die herausgefahrene Wohnung blickt und etwas vom Haus rechts daneben im Bild lässt. */
export function kameraAuf(rahmen: Rahmen, ziel: Rahmen): Kamera {
  const zoom = Math.min(3, Math.max(1, Math.min((rahmen.h * 0.86) / ziel.h, (rahmen.h * 1.1) / ziel.w)));
  const cx = (ziel.x + ziel.w * 0.56 - rahmen.x) / rahmen.w;
  const cy = (ziel.y + ziel.h / 2 - rahmen.y) / rahmen.h;
  return { zoom, x: (0.5 - zoom * cx) * 100, y: (0.5 - zoom * cy) * 100 };
}
