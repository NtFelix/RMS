import { APP_TIME_ZONE } from "@/utils/date-calculations";

// Explizite Zeitzone und Locale: Server (meist UTC) und Browser rendern denselben Text (kein Hydration-Mismatch).
const dueDateFormatter = new Intl.DateTimeFormat("de-DE", {
  timeZone: APP_TIME_ZONE,
  day: "2-digit",
  month: "short",
});

/**
 * Formatiert ein Fälligkeitsdatum ("yyyy-MM-dd") als "18. Dez.".
 * Das reine Datum wird als Mittag UTC gelesen, damit der Tag in keiner Zeitzone verrutscht.
 */
export function formatDueDate(dateStr: string) {
  try {
    return dueDateFormatter.format(new Date(`${dateStr}T12:00:00Z`));
  } catch {
    return dateStr;
  }
}
