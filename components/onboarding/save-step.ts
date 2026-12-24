import { handleSubmit as saveHouse } from "@/app/(dashboard)/haeuser/actions";
import { createNebenkosten } from "@/app/betriebskosten-actions";
import { handleSubmit as saveTenant } from "@/app/mieter-actions";
import { wohnungServerAction } from "@/app/wohnungen-actions";
import { ausgefuellteKosten, hatAbsenderAnschrift, type Felder } from "@/lib/onboarding/felder";
import { BERECHNUNGSART_SCHNELLSTART, zeitraum } from "@/lib/onboarding/preview";
import type { OnboardingStatus, QuickStartStep } from "@/lib/onboarding/progress";
import { parseZahl } from "@/lib/onboarding/zahlen";
import { generateId } from "@/lib/utils/generate-id";

export interface SaveResult {
  /** Message of the server if the step was refused, e.g. by the apartment limit of the plan. */
  error?: string;
  /** Saved, but with a restriction the user has to know. */
  warning?: string;
  /** Id of the new settlement. */
  abrechnungId?: string;
}

const UNBEKANNT = "Bitte versuchen Sie es erneut.";

async function saveSender(felder: Felder, { setup }: OnboardingStatus): Promise<SaveResult> {
  const gespeichert = setup.billingAddress?.address;
  const response = await fetch("/api/user/setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      firstName: felder.absenderVorname.trim(),
      lastName: felder.absenderNachname.trim(),
      // The address belongs to the Stripe customer, without one there is nowhere to save it
      ...(setup.stripeCustomerId && hatAbsenderAnschrift(felder)
        ? {
            address: {
              line1: felder.absenderStrasse.trim(),
              line2: gespeichert?.line2 ?? null,
              postalCode: felder.absenderPlz.trim(),
              city: felder.absenderOrt.trim(),
              // There is no field for the country: keep the stored one instead of moving the user to Germany
              country: gespeichert?.country || "DE",
            },
          }
        : {}),
    }),
  });
  if (!response.ok) return { error: "Ihre Angaben konnten nicht gespeichert werden. Bitte versuchen Sie es erneut." };
  const { addressSaved }: { addressSaved?: boolean } = await response.json();
  return addressSaved === false
    ? { warning: "Ihr Name ist gespeichert, die Anschrift nicht. Bitte tragen Sie sie in den Einstellungen unter „Profil“ nach." }
    : {};
}

/**
 * Saves one step through the same server actions as the normal forms, so rights, limits and checks are the same. If the
 * record of the step already exists (the user went back), it is updated.
 */
export async function saveStep(schritt: QuickStartStep, felder: Felder, status: OnboardingStatus): Promise<SaveResult> {
  const { haus, wohnung, mieter } = status.progress ?? {};
  switch (schritt) {
    case "absender":
      return saveSender(felder, status);

    case "haus": {
      const data = new FormData();
      data.set("name", felder.hausStrasse.trim());
      data.set("strasse", felder.hausStrasse.trim());
      data.set("plz", felder.hausPlz.trim());
      data.set("ort", felder.hausOrt.trim());
      data.set("groesse", String(parseZahl(felder.hausFlaeche) ?? ""));
      const result = await saveHouse(haus?.id ?? null, data);
      return result.success ? {} : { error: result.error?.message ?? UNBEKANNT };
    }

    case "wohnung": {
      const result = await wohnungServerAction(wohnung?.id ?? null, {
        name: felder.wohnungName.trim(),
        groesse: parseZahl(felder.wohnungGroesse) ?? 0,
        miete: parseZahl(felder.wohnungMiete) ?? 0,
        haus_id: haus?.id,
      });
      return result.success ? {} : { error: result.error?.message ?? UNBEKANNT };
    }

    case "mieter": {
      const vorauszahlung = parseZahl(felder.mieterVorauszahlung);
      const data = new FormData();
      if (mieter) data.set("id", mieter.id);
      data.set("status", "mieter");
      data.set("vorname", felder.mieterVorname.trim());
      data.set("nachname", felder.mieterNachname.trim());
      data.set("wohnung_id", wohnung?.id ?? "");
      data.set("einzug", felder.mieterEinzug);
      data.set(
        "nebenkosten",
        JSON.stringify(vorauszahlung ? [{ id: generateId(), amount: String(vorauszahlung), date: felder.mieterEinzug }] : []),
      );
      const result = await saveTenant(data);
      return result.success ? {} : { error: result.error?.message ?? UNBEKANNT };
    }

    case "kosten": {
      const kosten = ausgefuellteKosten(felder.kosten);
      const result = await createNebenkosten({
        ...zeitraum(Number(felder.jahr)),
        nebenkostenart: kosten.map((zeile) => zeile.art.trim()),
        betrag: kosten.map((zeile) => parseZahl(zeile.betrag) ?? 0),
        berechnungsart: kosten.map(() => BERECHNUNGSART_SCHNELLSTART),
        zaehlerkosten: null,
        haeuser_id: haus?.id ?? "",
        vorauszahlungs_art: "soll",
      });
      return result.success ? { abrechnungId: result.data?.id } : { error: result.message ?? UNBEKANNT };
    }
  }
}
