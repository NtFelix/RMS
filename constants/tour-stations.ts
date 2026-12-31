/** Stop of the short tour: a page and the element on it that is outlined while the text is shown. */
export interface TourStation {
  id: string;
  path: string;
  /** Selectors in order of preference. At least the last one has to exist on the page (see tour-stations.test.ts). */
  elements: string[];
  title: string;
  description: string;
  /** Module the user needs to see (`ansehen`), as in SIDEBAR_MODULE_MAP. */
  module?: string;
}

export const TOUR_STATIONS: TourStation[] = [
  {
    id: "mieter",
    path: "/mieter",
    elements: ["[data-tenant-id]", '[data-tour="mieter-anlegen"]'],
    title: "Ihre Mieter",
    description: "Hier stehen alle Mieter mit Wohnung und Kontaktdaten. Ein Klick auf eine Zeile öffnet die Angaben.",
    module: "mieter",
  },
  {
    id: "abrechnungen",
    path: "/betriebskosten",
    elements: ['[data-tour="abrechnung"]', "#create-utility-bill-btn"],
    title: "Ihre Abrechnungen",
    description: "Hier ergänzen Sie Kosten und Zähler. Das PDF erstellen Sie über die drei Punkte am Ende der Zeile.",
    module: "betriebskosten",
  },
  {
    id: "dashboard",
    path: "/dashboard",
    elements: ['[data-tour="belegung"]'],
    title: "Ihr Überblick",
    description: "Das Dashboard zeigt Belegung, Mietzahlungen und offene Aufgaben auf einen Blick.",
  },
];

/** Stations of the user, `null` means no module restrictions (owner). Members see only their modules. */
export function getTourStations(allowedModules: ReadonlySet<string> | null): TourStation[] {
  if (allowedModules === null) return TOUR_STATIONS;
  return TOUR_STATIONS.filter((station) => !station.module || allowedModules.has(station.module));
}
