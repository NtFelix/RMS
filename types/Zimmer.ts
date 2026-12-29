/**
 * Rooms of an apartment (GH-33): master data, assignment to tenancies and the suggested contract areas.
 *
 * Database: `"Wohnungen_Zimmer"` and `"Wohnungen_Zimmer_Zuordnungen"`. The Abrechnung does NOT read these tables: an accepted
 * suggestion is written to `Mieter_Mietverhaeltnisse.flaeche`, which stays the only source of the split.
 *
 * Money relevant (basis of the cost split): not production ready until the maintainer has reviewed it.
 */

/** `einzeln`: rented to one tenancy. `gemeinschaft`: used by everybody (kitchen, bath, hall). */
export type ZimmerTyp = "einzeln" | "gemeinschaft";

export interface Zimmer {
  id: string;
  name: string;
  /** Area in m², above 0, at most two decimals. */
  flaeche: number;
  typ: ZimmerTyp;
}

/** A room belongs to a tenancy from `gueltig_ab` to `gueltig_bis` (both inclusive, ISO dates); `null` = open end. */
export interface ZimmerZuordnung {
  id: string;
  zimmer_id: string;
  mietverhaeltnis_id: string;
  gueltig_ab: string;
  gueltig_bis: string | null;
}

/** Tenancy of the apartment as the suggestion needs it. `ende`: earlier of contract end and last move-out, `null` = open. */
export interface ZimmerVertrag {
  id: string;
  beginn: string;
  ende: string | null;
  /** Contract area stored today, `null` if none. */
  flaeche: number | null;
}

/** How the common area is split: equally per single room, or in proportion to the room area. */
export type GemeinschaftsVerteilung = "gleich" | "groesse";

export type KeinVorschlagGrund =
  | "wohnungsgroesse_fehlt"
  | "keine_wg"
  | "flaeche_passt_nicht"
  | "zimmer_mehrfach_belegt"
  | "vertrag_ohne_zimmer"
  | "kein_vertrag";

export type ZimmerVorschlag =
  | {
      status: "vorschlag";
      /** Contract areas in m² (two decimals) of the tenancies running on the key date. */
      vertraege: { mietverhaeltnisId: string; flaeche: number }[];
      /** Effective area of the single rooms without tenancy on the key date (stays with the landlord). */
      leerstand: number;
    }
  | {
      status: "kein_vorschlag";
      grund: KeinVorschlagGrund;
      /** Only for `flaeche_passt_nicht`: sum of all rooms minus apartment size, in m². */
      differenz?: number;
    };

/** What the section in the apartment dialog loads. */
export interface ZimmerUebersicht {
  wohnungsgroesse: number | null;
  zimmer: Zimmer[];
  zuordnungen: ZimmerZuordnung[];
  /** `bezeichnung`: names of the tenants of the tenancy, for display only. */
  vertraege: (ZimmerVertrag & { bezeichnung: string })[];
  /** `false`: tenancies could not be read or the user has no right to them; no assignment and no suggestion then. */
  vertraegeSichtbar: boolean;
}
