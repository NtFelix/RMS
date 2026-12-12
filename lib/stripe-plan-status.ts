/**
 * Plan-Status aus den Stripe-Product-Metadaten (Schlüssel `status`).
 *
 * Reine Funktionen ohne Server-Abhängigkeiten, damit Pricing-Seite (Client),
 * Plans-API und Checkout-Route dieselbe Auslegung verwenden.
 *
 * Werte:
 * - `active`:   Plan ist buchbar (Standard, wenn der Schlüssel fehlt oder leer ist).
 * - `preview`:  Plan wird nur als Vorschau gezeigt (ausgegraut, "~ Preis", nicht buchbar).
 * - `paused`:   Neuanmeldungen sind pausiert. Plan bleibt sichtbar, bestehende Abonnements sind nicht betroffen.
 * - `inactive`: Plan ist nicht verfügbar und wird auf der Preisseite nicht angezeigt.
 *               Die Plans-API liefert ihn weiter (bestehende Abonnenten brauchen ihre Limits).
 *
 * Unbekannte Werte (z. B. Tippfehler im Dashboard) gelten als `paused`: Ein
 * falsch geschriebener Wert darf einen Plan nicht versehentlich buchbar machen.
 */
export const PLAN_STATUSES = ['active', 'preview', 'paused', 'inactive'] as const;

export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** Metadaten-Schlüssel am Stripe-Product. */
export const PLAN_STATUS_METADATA_KEY = 'status';

export const DEFAULT_PLAN_STATUS: PlanStatus = 'active';

export function parsePlanStatus(raw: unknown): PlanStatus {
  if (raw === undefined || raw === null) return DEFAULT_PLAN_STATUS;
  if (typeof raw !== 'string') return 'paused';

  const normalized = raw.trim().toLowerCase();
  if (normalized === '') return DEFAULT_PLAN_STATUS;

  return (PLAN_STATUSES as readonly string[]).includes(normalized)
    ? (normalized as PlanStatus)
    : 'paused';
}

/** Liest den Status aus einem Metadaten-Objekt (Product- oder Price-Metadata). */
export function getPlanStatus(metadata: Record<string, string> | null | undefined): PlanStatus {
  return parsePlanStatus(metadata?.[PLAN_STATUS_METADATA_KEY]);
}

/** Nur aktive Pläne dürfen einen Checkout starten (Neuanmeldung). */
export function isPlanPurchasable(status: PlanStatus): boolean {
  return status === 'active';
}

/** Nur `inactive` wird auf der Preisseite komplett ausgeblendet. */
export function isPlanVisible(status: PlanStatus): boolean {
  return status !== 'inactive';
}
