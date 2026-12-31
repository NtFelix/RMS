import type { PdfBillingAddress } from "@/lib/worker-client";

/**
 * `adresse: null` means that the landlord has not stored an address. `fehler` means that it could
 * not be read, so an address may well exist. `keine-berechtigung` means that the user must not read
 * it, so trying again cannot help.
 */
export type VermieterAdresseErgebnis =
  | { status: "ok"; adresse: PdfBillingAddress | null }
  | { status: "fehler" }
  | { status: "keine-berechtigung" };

const VERSUCHE = 3;
const WARTEZEIT_MS = 500;
const TIMEOUT_MS = 8000;

const istObjekt = (wert: unknown): wert is Record<string, unknown> =>
  typeof wert === "object" && wert !== null && !Array.isArray(wert);

const istTransienterStatus = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500;

const leseAdresseAusAntwort = (data: unknown): PdfBillingAddress | null => {
  if (!istObjekt(data) || !istObjekt(data.customer)) {
    throw new Error("Unerwartete Antwort beim Adressabruf");
  }
  const address = data.customer.address;
  if (address == null) return null;
  if (!istObjekt(address)) {
    throw new Error("Unerwartetes Adressformat beim Adressabruf");
  }
  return address as PdfBillingAddress;
};

/**
 * Reads the landlord's address for the settlement PDF. It is stored in Stripe only; the address of
 * the house is not a substitute. Transient errors are retried, permanent 4xx errors and a missing
 * address are not.
 */
export async function ladeVermieterAdresse(): Promise<VermieterAdresseErgebnis> {
  for (let versuch = 1; versuch <= VERSUCHE; versuch++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch("/api/stripe/customer", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.status === 404) return { status: "ok", adresse: null };
      if (response.status === 403) return { status: "keine-berechtigung" };
      if (!response.ok) {
        console.error("Error fetching billing address:", { versuch, status: response.status });
        if (!istTransienterStatus(response.status)) return { status: "fehler" };
        throw new Error(`Adressabruf fehlgeschlagen (${response.status})`);
      }
      const data: unknown = await response.json();
      return { status: "ok", adresse: leseAdresseAusAntwort(data) };
    } catch (error) {
      console.error("Error fetching billing address:", { versuch, error });
      if (versuch < VERSUCHE) await new Promise(resolve => setTimeout(resolve, WARTEZEIT_MS * versuch));
    } finally {
      clearTimeout(timeoutId);
    }
  }
  return { status: "fehler" };
}
