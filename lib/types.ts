// Types for data fetching - can be imported by both client and server components
import { NebenkostenEntry } from "../types/Tenant";
import type { LucideIcon } from "lucide-react";
import type { Rechenbasis } from "@/utils/rechentage";
import type { Anrede, Person } from "./personen";

export type Wohnung = {
    id: string;
    groesse: number;
    name: string;
    miete: number;
    erstellt_von: string;
    haus_id: string | null;
};

/** House name and address as embedded in Nebenkosten / settlement data. plz is numeric in the DB. */
export type HaeuserAddress = {
    name: string;
    strasse?: string | null;
    plz?: number | string | null;
    ort?: string | null;
};

export type Haus = {
    id: string;
    ort: string | null;
    plz?: number | string | null;
    name: string;
    erstellt_von: string;
    strasse: string | null;
    groesse?: number | null;
};

export type Mieter = {
    id: string;
    wohnung_id: string | null;
    /**
     * Verknüpfte Person (Tabelle "Personen", GH-30). Name, E-Mail und Telefon stehen dort; die Felder unten sind
     * daraus abgeleitet (`mitPersonenfeldern` in `lib/personen.ts`).
     */
    person_id?: string | null;
    /** Eingebettete Person (Select-Schlüssel `person`); nur gesetzt, wenn die Abfrage sie eingebettet hat. */
    person?: Person | null;
    /** Abgeleitet aus der Person: Anzeigename "Vorname Nachname" (bisheriges Feld `name`). */
    name: string;
    anrede?: Anrede;
    vorname?: string | null;
    nachname?: string | null;
    einzug: string | null;
    auszug: string | null;
    /** Abgeleitet aus der Person (bisheriges Feld). */
    email: string | null;
    /** Abgeleitet aus der Person (bisheriges Feld `telefonnummer`, Quelle `Personen.telefon`). */
    telefonnummer: string | null;
    notiz: string | null;
    nebenkosten: NebenkostenEntry[] | null;
    erstellt_von: string;
    /** Tenancy of the tenant (GH-17). Set only where the Abrechnung needs it (see `utils/abrechnung-mietverhaeltnis.ts`). */
    mietverhaeltnis_id?: string | null;
    /**
     * Contract area in m² of the tenancy that applied in the billing period (incl. the agreed share of common areas; flat share
     * with single contracts). Set only by the Abrechnung loader; see `computeWgFactorsByTenant` for the effect.
     */
    vertragsflaeche?: number | null;
    /**
     * Stays of the persons of a merged tenancy (one entry per merged tenant row, GH-17 phase 6). Set only by
     * `fasseGemeinsameMietverhaeltnisseZusammen`; "pro Mieter" then counts the person-days of every row, so a couple with
     * one contract still counts as two persons. Missing for tenants that were not merged.
     */
    personen_zeitraeume?: { einzug: string | null; auszug: string | null }[];
    /**
     * Number of persons of the tenancy over time ("Personen im Haushalt", `Mieter_Mietverhaeltnisse_Personenzahl`). Ascending by
     * `gueltig_ab` (`YYYY-MM-DD`); an entry holds from its date until the day before the next one. Set only by the Abrechnung loader,
     * and only for tenants whose tenancy has entries. "pro Mieter" then counts `anzahl` persons per day of the stay instead of the
     * tenant rows; before the first entry the rows count as before (see `calculateProMieterDistribution`). Missing = rows count.
     */
    personenzahl_verlauf?: { gueltig_ab: string; anzahl: number }[];
    Wohnungen?: {
        name: string;
        groesse: number;
        /**
         * Remaining area option of the apartment (`Wohnungen.restflaeche_verteilen`, GH-17). Set only by the Abrechnung loader,
         * and only when contract areas are entered; see `analysiereWgVerteilung` for the effect.
         */
        restflaeche_verteilen?: boolean;
    } | null;
};

export type Aufgabe = {
    id: string;
    erstellt_von: string;
    ist_erledigt: boolean;
    name: string;
    beschreibung: string;
    erstellungsdatum: string;
    aenderungsdatum: string;
};

export type HausMitFlaeche = {
    id: string;
    name: string;
    gesamtFlaeche: number;
    anzahlWohnungen: number;
    anzahlMieter: number;
};

export type Nebenkosten = {
    id: string;
    startdatum: string;
    enddatum: string;
    nebenkostenart: string[] | null;
    betrag: number[] | null;
    berechnungsart: string[] | null;
    zaehlerkosten: Record<string, number> | null;
    zaehlerverbrauch: Record<string, number> | null;
    haeuser_id: string;
    erstellt_von: string;
    Haeuser?: HaeuserAddress | null;
    Rechnungen?: RechnungSql[] | null;
    gesamtFlaeche?: number;
    anzahlWohnungen?: number;
    anzahlMieter?: number;
    vorauszahlungs_art?: 'soll' | 'ist'; // 'soll' (default) or 'ist' (actual payments)
    rechenbasis?: Rechenbasis; // 'kalendertage' (default) or '360_tage' (30-day months)
};

export type NebenkostenChartData = {
    year: number;
    data: {
        name: string;
        value: number;
    }[];
};

export type NebenkostenChartDatum = {
    name: string;
    value: number;
};

export interface Rechnung {
    id: string;
    erstellt_von: string;
    organisation_id: string;
    nebenkosten_id: string | null;
    mieter_id: string | null;
    name: string;
    betrag: number | null;
    erstellt_am?: string;
    geaendert_am?: string | null;
    geaendert_von?: string | null;
    geloescht_am?: string | null;
    geloescht_von?: string | null;
}

export type RechnungSql = {
    id: string;
    nebenkosten_id: string;
    mieter_id: string;
    betrag: number;
    name: string;
    erstellt_von: string;
    organisation_id: string;
};

// Re-export zaehler types
export type { ZaehlerTyp } from './zaehler-types';
export { ZAEHLER_CONFIG, getZaehlerLabel, getZaehlerEinheit } from './zaehler-types';
import type { ZaehlerTyp } from './zaehler-types';

// Generic meter type
export type Zaehler = {
    id: string;
    custom_id: string | null;
    wohnung_id: string;
    erstellungsdatum: string;
    eichungsdatum: string | null;
    zaehler_typ: ZaehlerTyp;
    einheit: string;
    ist_aktiv?: boolean;
    erstellt_von: string;
    kommentar?: string | null;
};

export type ZaehlerAblesung = {
    id: string;
    zaehler_id: string;
    ablese_datum: string;
    zaehlerstand: number;
    verbrauch: number;
    kommentar?: string | null;
    erstellt_von: string;
    organisation_id: string;
    erstellt_am?: string;
    geaendert_am?: string | null;
    geaendert_von?: string | null;
    geloescht_am?: string | null;
    geloescht_von?: string | null;
};

// Legacy types for backward compatibility
export type WasserZaehler = Zaehler;
export type WasserAblesung = ZaehlerAblesung;
export type Wasserzaehler = ZaehlerAblesung & { mieter_id?: string; nebenkosten_id?: string | null };

export type MeterReadingFormEntry = {
    id: string; // Used as key
    mieter_id: string;
    zaehler_id?: string;
    mieter_name?: string; // Optional for display
    ablese_datum: string | null;
    zaehlerstand: number;
    verbrauch?: number;
    kommentar?: string;
};

export type MeterReadingFormData = {
    nebenkosten_id?: string; // Optional to match data-fetching
    entries: MeterReadingFormEntry[];
};

export type Finanzen = {
    id: string;
    wohnung_id: string | null;
    name: string;
    datum: string | null;
    betrag: number;
    ist_einnahmen: boolean;
    notiz: string | null;
    erstellt_von: string;
    dokument_id: string | null;
    tags?: string[] | null;
};

export interface ExternalLinkProps {
    target?: "_blank" | "_self" | "_parent" | "_top";
    rel?: string;
}

export interface NavItem extends ExternalLinkProps {
    name: string;
    href: string;
    icon: LucideIcon;
    description: string;
}

export interface FooterLink extends ExternalLinkProps {
    href: string;
    text: string;
}
