import type { Mieter, Nebenkosten } from "@/lib/types";
import { calculateCompleteTenantResult } from "@/utils/abrechnung-calculations";

export interface KostenPosten {
  art: string;
  betrag: number;
}

export interface VorschauEingabe {
  jahr: number;
  /** Area of the house, as entered by the user. */
  hausflaeche: number | null;
  /** Summed area of the apartments of the house, used if the house has no area of its own. */
  wohnungsflaeche: number;
  wohnung: { name: string; groesse: number };
  mieter: { einzug: string | null; auszug: string | null; vorauszahlungen: { amount: string; date: string }[] };
  kosten: KostenPosten[];
}

export interface Abrechnungsergebnis {
  posten: { art: string; gesamt: number; anteil: number }[];
  summeGesamt: number;
  summeAnteil: number;
  vorauszahlung: number;
  /** Positive: the tenant pays, negative: the tenant gets money back. */
  saldo: number;
  tageBewohnt: number;
  tageGesamt: number;
}

export const zeitraum = (jahr: number) => ({ startdatum: `${jahr}-01-01`, enddatum: `${jahr}-12-31` });

/** The quick start distributes everything by area. Other keys and meters can be set in the settlement afterwards. */
export const BERECHNUNGSART_SCHNELLSTART = "pro Flaeche";

/** Area the costs are distributed over, as the settlement does it: the house, otherwise the sum of its apartments. */
export const verteilflaeche = (hausflaeche: number | null, wohnungsflaeche: number) => hausflaeche || wohnungsflaeche;

type TenantResult = ReturnType<typeof calculateCompleteTenantResult>;

export function alsErgebnis(ergebnis: TenantResult): Abrechnungsergebnis {
  const posten = ergebnis.operatingCosts.costItems.map((item) => ({
    art: item.costName,
    gesamt: item.totalCostForItem,
    anteil: item.tenantShare,
  }));
  return {
    posten,
    summeGesamt: posten.reduce((summe, p) => summe + p.gesamt, 0),
    summeAnteil: ergebnis.totalCosts,
    vorauszahlung: ergebnis.prepayments.totalPrepayments,
    saldo: ergebnis.finalSettlement,
    tageBewohnt: ergebnis.daysOccupied,
    tageGesamt: ergebnis.daysInPeriod,
  };
}

/**
 * Settlement for one tenant from the inputs of the quick start. It runs through the same calculation as the real
 * settlement (utils/abrechnung-calculations), so the preview cannot show other amounts than the saved settlement.
 */
export function berechneVorschau({ jahr, hausflaeche, wohnungsflaeche, wohnung, mieter, kosten }: VorschauEingabe): Abrechnungsergebnis {
  const tenant: Mieter = {
    id: "vorschau",
    wohnung_id: "vorschau",
    name: "",
    einzug: mieter.einzug,
    auszug: mieter.auszug,
    email: null,
    telefonnummer: null,
    notiz: null,
    nebenkosten: mieter.vorauszahlungen.map((eintrag, index) => ({ id: String(index), ...eintrag })),
    erstellt_von: "",
    Wohnungen: { name: wohnung.name, groesse: wohnung.groesse },
  };
  const nebenkosten: Nebenkosten = {
    id: "vorschau",
    ...zeitraum(jahr),
    nebenkostenart: kosten.map((posten) => posten.art),
    betrag: kosten.map((posten) => posten.betrag),
    berechnungsart: kosten.map(() => BERECHNUNGSART_SCHNELLSTART),
    zaehlerkosten: null,
    zaehlerverbrauch: null,
    haeuser_id: "",
    erstellt_von: "",
    gesamtFlaeche: verteilflaeche(hausflaeche, wohnungsflaeche),
    vorauszahlungs_art: "soll",
  };
  return alsErgebnis(calculateCompleteTenantResult(tenant, nebenkosten, [tenant], [], []));
}
