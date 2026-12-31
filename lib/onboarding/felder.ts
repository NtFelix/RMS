import { PLZ_PATTERN } from "@/lib/address";
import { isoToGermanDate } from "@/utils/date-calculations";
import { parseZahl, zahlAlsEingabe, formatZahl } from "./zahlen";
import type { OnboardingStatus, QuickStartStep } from "./progress";

export interface Kostenzeile {
  id: string;
  art: string;
  betrag: string;
}

/** All inputs of the quick start as typed. */
export interface Felder {
  absenderVorname: string;
  absenderNachname: string;
  absenderStrasse: string;
  absenderPlz: string;
  absenderOrt: string;
  hausStrasse: string;
  hausPlz: string;
  hausOrt: string;
  hausFlaeche: string;
  wohnungName: string;
  wohnungGroesse: string;
  wohnungMiete: string;
  mieterVorname: string;
  mieterNachname: string;
  /** ISO date */
  mieterEinzug: string;
  mieterVorauszahlung: string;
  jahr: string;
  kosten: Kostenzeile[];
}

export type TextFeld = Exclude<keyof Felder, "kosten">;
/** Messages by field; cost rows use `art-<id>` and `betrag-<id>`. */
export type Fehler = Record<string, string>;

export const FELDER_JE_SCHRITT: Record<QuickStartStep, (keyof Felder)[]> = {
  absender: ["absenderVorname", "absenderNachname", "absenderStrasse", "absenderPlz", "absenderOrt"],
  haus: ["hausStrasse", "hausPlz", "hausOrt", "hausFlaeche"],
  wohnung: ["wohnungName", "wohnungGroesse", "wohnungMiete"],
  mieter: ["mieterVorname", "mieterNachname", "mieterEinzug", "mieterVorauszahlung"],
  kosten: ["jahr", "kosten"],
};

export const STANDARD_KOSTEN: Kostenzeile[] = [
  { id: "grundsteuer", art: "Grundsteuer", betrag: "" },
  { id: "muellabfuhr", art: "Müllabfuhr", betrag: "" },
  { id: "versicherung", art: "Gebäudeversicherung", betrag: "" },
];

/** Offered with one click below the rows. No heating costs: they need meters or an own key. */
export const WEITERE_KOSTENARTEN = ["Wasser", "Hausstrom", "Straßenreinigung", "Gartenpflege"];

/** Settlement years on offer, newest first. */
export const waehlbareJahre = (heute: Date) => Array.from({ length: 4 }, (_, index) => String(heute.getFullYear() - index));

/** The last completed year, or the year the tenant moved in if that was later. */
export function vorgeschlagenesJahr(einzug: string | null | undefined, heute: Date): string {
  const einzugsjahr = einzug ? Number(einzug.slice(0, 4)) : 0;
  return String(Math.min(heute.getFullYear(), Math.max(heute.getFullYear() - 1, einzugsjahr)));
}

/** The stored data as inputs. What the user types and has not saved yet is laid over it. */
export function felderAusStatus({ setup, progress }: OnboardingStatus, heute: Date): Felder {
  const adresse = setup.billingAddress?.address;
  const { haus, wohnung, mieter } = progress ?? {};
  return {
    absenderVorname: setup.firstName,
    absenderNachname: setup.lastName,
    absenderStrasse: adresse?.line1 ?? "",
    absenderPlz: adresse?.postal_code ?? "",
    absenderOrt: adresse?.city ?? "",
    hausStrasse: haus?.strasse ?? haus?.name ?? "",
    hausPlz: haus?.plz ?? "",
    hausOrt: haus?.ort ?? "",
    hausFlaeche: zahlAlsEingabe(haus?.groesse),
    wohnungName: wohnung?.name ?? "",
    wohnungGroesse: zahlAlsEingabe(wohnung?.groesse),
    wohnungMiete: zahlAlsEingabe(wohnung?.miete),
    mieterVorname: mieter?.vorname ?? "",
    mieterNachname: mieter?.nachname ?? "",
    mieterEinzug: mieter?.einzug?.slice(0, 10) ?? "",
    mieterVorauszahlung: mieter?.vorauszahlungen[0]?.amount.replace(".", ",") ?? "",
    jahr: vorgeschlagenesJahr(mieter?.einzug, heute),
    kosten: STANDARD_KOSTEN,
  };
}

/** Rows without an amount are ignored: nobody has to delete the suggestions. */
export const ausgefuellteKosten = (kosten: Kostenzeile[]) => kosten.filter((zeile) => zeile.betrag.trim() !== "");

function pruefeZahl(fehler: Fehler, feld: string, wert: string, { pflicht, positiv }: { pflicht?: string; positiv?: string }) {
  if (!wert.trim()) {
    if (pflicht) fehler[feld] = pflicht;
    return;
  }
  const zahl = parseZahl(wert);
  if (zahl === null) fehler[feld] = "Bitte geben Sie eine Zahl ein, zum Beispiel 72,5.";
  else if (positiv && zahl === 0) fehler[feld] = positiv;
}

function pruefeAnschrift(fehler: Fehler, praefix: "absender" | "haus", felder: Felder, plzFuenfstellig: boolean) {
  const plz = felder[`${praefix}Plz`].trim();
  if (!felder[`${praefix}Strasse`].trim()) fehler[`${praefix}Strasse`] = "Bitte geben Sie Straße und Hausnummer ein.";
  if (!plz) fehler[`${praefix}Plz`] = "Bitte geben Sie die PLZ ein.";
  else if (plzFuenfstellig && !PLZ_PATTERN.test(plz)) fehler[`${praefix}Plz`] = "Die PLZ hat 5 Ziffern.";
  if (!felder[`${praefix}Ort`].trim()) fehler[`${praefix}Ort`] = "Bitte geben Sie den Ort ein.";
}

/** Checks one step; an empty result means it can be saved. */
export function pruefeSchritt(schritt: QuickStartStep, felder: Felder, status: OnboardingStatus): Fehler {
  const fehler: Fehler = {};
  switch (schritt) {
    case "absender": {
      if (!felder.absenderVorname.trim()) fehler.absenderVorname = "Bitte geben Sie Ihren Vornamen ein.";
      if (!felder.absenderNachname.trim()) fehler.absenderNachname = "Bitte geben Sie Ihren Nachnamen ein.";
      // The address is optional, but only as a whole
      if (hatAbsenderAnschrift(felder)) {
        const land = status.setup.billingAddress?.address.country || "DE";
        pruefeAnschrift(fehler, "absender", felder, land === "DE");
      }
      break;
    }
    case "haus":
      pruefeAnschrift(fehler, "haus", felder, true);
      pruefeZahl(fehler, "hausFlaeche", felder.hausFlaeche, { positiv: "Die Wohnfläche muss größer als 0 sein." });
      break;
    case "wohnung": {
      if (!felder.wohnungName.trim()) fehler.wohnungName = "Bitte geben Sie eine Bezeichnung ein.";
      pruefeZahl(fehler, "wohnungGroesse", felder.wohnungGroesse, {
        pflicht: "Bitte geben Sie die Größe ein.",
        positiv: "Die Größe muss größer als 0 sein.",
      });
      pruefeZahl(fehler, "wohnungMiete", felder.wohnungMiete, { pflicht: "Bitte geben Sie die Kaltmiete ein." });
      // More than the whole house would give the tenant more than 100 % of the costs
      const hausflaeche = parseZahl(felder.hausFlaeche);
      if (!fehler.wohnungGroesse && hausflaeche && (parseZahl(felder.wohnungGroesse) ?? 0) > hausflaeche) {
        fehler.wohnungGroesse = `Das ganze Haus hat ${formatZahl(hausflaeche)} m². Die Wohnung kann nicht größer sein.`;
      }
      break;
    }
    case "mieter":
      if (!felder.mieterVorname.trim() && !felder.mieterNachname.trim()) {
        fehler.mieterNachname = "Bitte geben Sie einen Vor- oder Nachnamen ein.";
      }
      // While a year is being typed the date field already reports dates like 0002-03-01
      if (!felder.mieterEinzug || felder.mieterEinzug < "1900") fehler.mieterEinzug = "Bitte geben Sie das Einzugsdatum ein.";
      pruefeZahl(fehler, "mieterVorauszahlung", felder.mieterVorauszahlung, {});
      break;
    case "kosten": {
      const zeilen = ausgefuellteKosten(felder.kosten);
      for (const { id, art, betrag } of zeilen) {
        if (!art.trim()) fehler[`art-${id}`] = "Bitte geben Sie die Kostenart ein.";
        pruefeZahl(fehler, `betrag-${id}`, betrag, {});
      }
      if (zeilen.length === 0 && felder.kosten.length > 0) {
        fehler[`betrag-${felder.kosten[0].id}`] = "Bitte tragen Sie mindestens einen Betrag ein.";
      }
      break;
    }
  }
  return fehler;
}

export const hatAbsenderAnschrift = (felder: Felder) =>
  [felder.absenderStrasse, felder.absenderPlz, felder.absenderOrt].some((wert) => wert.trim() !== "");

export const mieterName = (felder: Felder) => `${felder.mieterVorname.trim()} ${felder.mieterNachname.trim()}`.trim();

/** Hint if the tenant did not live there in the chosen year: every share would be 0 €. */
export function zeitraumHinweis(felder: Felder): string | null {
  if (!felder.mieterEinzug || felder.mieterEinzug.slice(0, 4) <= felder.jahr) return null;
  return `${mieterName(felder)} ist erst am ${isoToGermanDate(felder.mieterEinzug)} eingezogen. Für ${felder.jahr} fallen keine Kosten an.`;
}
