import type { PdfBillingAddress } from "@/lib/worker-client";

/**
 * `adresse: null` means that the landlord has not stored an address. `fehler` means that it could
 * not be read, so an address may well exist.
 */
export type VermieterAdresseErgebnis =
  | { status: "ok"; adresse: PdfBillingAddress | null }
  | { status: "fehler" };

const VERSUCHE = 3;
const WARTEZEIT_MS = 500;

/**
 * Reads the landlord's address for the settlement PDF. It is stored in Stripe only; the address of
 * the house is not a substitute. Errors are retried, a missing address is not.
 */
export async function ladeVermieterAdresse(): Promise<VermieterAdresseErgebnis> {
  for (let versuch = 1; versuch <= VERSUCHE; versuch++) {
    try {
      const response = await fetch("/api/stripe/customer");
      if (response.status === 404) return { status: "ok", adresse: null };
      if (!response.ok) throw new Error(`Adressabruf fehlgeschlagen (${response.status})`);
      const data = await response.json();
      return { status: "ok", adresse: data.customer?.address ?? null };
    } catch (error) {
      console.error(`Error fetching billing address (attempt ${versuch}/${VERSUCHE}):`, error);
      if (versuch < VERSUCHE) await new Promise(resolve => setTimeout(resolve, WARTEZEIT_MS * versuch));
    }
  }
  return { status: "fehler" };
}
