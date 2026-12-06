"use client";
import { useCallback, useState } from "react";

/**
 * Recharts startet die Einblend-Animation bei jeder Größenänderung neu
 * (die Animation-ID hängt an den berechneten Punkten bzw. Props). Beim Zoomen
 * oder Resizen führt das zu hunderten Commits und sichtbarem Nachlaufen.
 *
 * Dieser Hook erlaubt die Animation nur beim ersten Erscheinen: Sie bleibt
 * aktiv, bis die erste Animation *nach* `ready` beendet wurde. Danach werden
 * Daten- und Größenänderungen ohne Animation gezeichnet.
 *
 * @param ready false, solange nur Platzhalterdaten angezeigt werden (z. B. bis
 *   die Daten geladen sind), damit der erste echte Aufbau noch animiert.
 */
export function useAnimateOnce(ready = true) {
  const [done, setDone] = useState(false);

  const onAnimationEnd = useCallback(() => {
    if (ready) setDone(true);
  }, [ready]);

  return { isAnimationActive: !done, onAnimationEnd };
}
