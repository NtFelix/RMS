"use client";
import { useCallback, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/use-media-query";

/**
 * Recharts startet die Einblend-Animation bei jeder Größenänderung neu
 * (die Animation-ID hängt an den berechneten Punkten bzw. Props). Beim Zoomen
 * oder Resizen führt das zu hunderten Commits und sichtbarem Nachlaufen.
 *
 * Dieser Hook erlaubt die Animation nur beim ersten Erscheinen: Sie bleibt
 * aktiv, bis die erste Animation *nach* `ready` beendet wurde. Danach werden
 * Daten- und Größenänderungen ohne Animation gezeichnet.
 *
 * Wichtig: recharts ruft `onAnimationEnd` nicht nur am echten Ende auf, sondern
 * auch im Cleanup des Animations-Effekts (Remount durch neue Animation-ID, z. B.
 * beim ersten Messen oder bei neuen Daten, Strict Mode, geänderte Callback-
 * Identität). In diesen Fällen startet der Effekt direkt danach neu und ruft
 * `onAnimationStart` auf. Ein Ende zählt deshalb erst, wenn bis zum Ende des
 * aktuellen Microtask-Zyklus kein neuer Start folgt.
 *
 * Gibt `isAnimationActive`, `onAnimationStart` und `onAnimationEnd` zurück,
 * die an Line/Bar/Pie gespreadet werden. Bei `prefers-reduced-motion: reduce` ist die Animation aus.
 *
 * @param ready false, solange nur Platzhalterdaten angezeigt werden (z. B. bis
 *   die Daten geladen sind), damit der erste echte Aufbau noch animiert.
 */
export function useAnimateOnce(ready = true) {
  const [done, setDone] = useState(false);
  const startCount = useRef(0);

  const onAnimationStart = useCallback(() => {
    startCount.current += 1;
  }, []);

  const onAnimationEnd = useCallback(() => {
    if (!ready) return;
    const startsAtEnd = startCount.current;
    Promise.resolve().then(() => {
      // Folgte ein neuer Start, war das Ende nur ein Effekt-Cleanup (Remount)
      if (startCount.current === startsAtEnd) setDone(true);
    });
  }, [ready]);

  // Recharts animates in JS, so the reduced-motion rule in globals.css (CSS animations only) does not reach it
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  return { isAnimationActive: !done && !reducedMotion, onAnimationStart, onAnimationEnd };
}
