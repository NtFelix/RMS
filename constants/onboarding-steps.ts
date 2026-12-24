/**
 * - `action`: a button on a page. The user clicks it (which completes the step) or skips the whole chapter.
 * - `form`: a dialog or menu that only exists after the `action` before it. Saving completes the step, closing it
 *   without saving leads back to the start of the chapter.
 * - `finish`: the end of the tour.
 */
export type TourStepKind = 'action' | 'form' | 'finish';

export type TourChapter = 'haus' | 'wohnung' | 'zaehler' | 'mieter' | 'abrechnung' | 'abschluss';

export interface TourStep {
    id: string;
    chapter: TourChapter;
    kind: TourStepKind;
    /** Selector of the highlighted element. It has to exist in the app (see onboarding-steps.test.ts). */
    element: string;
    title: string;
    description: string;
    /** Page of the step. Set for `action` and `finish`; a `form` opens on the page of its chapter. */
    path?: string;
    /** Module the user needs to see (`ansehen`), as in SIDEBAR_MODULE_MAP. Without it the chapter is left out. */
    module?: string;
}

export const TOUR_STEPS: TourStep[] = [
    {
        id: 'create-house-start',
        chapter: 'haus',
        kind: 'action',
        element: '#create-object-btn',
        title: 'Haus anlegen',
        description: 'Alles beginnt mit einem Haus. Klicken Sie auf „Neues Haus“.',
        path: '/haeuser',
        module: 'haeuser',
    },
    {
        id: 'create-house-form',
        chapter: 'haus',
        kind: 'form',
        element: '#house-form-container',
        title: 'Hausdaten eintragen',
        description: 'Geben Sie Name und Adresse ein und klicken Sie auf „Haus anlegen“. Danach geht es automatisch weiter.',
    },
    {
        id: 'create-apartment-start',
        chapter: 'wohnung',
        kind: 'action',
        element: '#create-unit-btn',
        title: 'Wohnung hinzufügen',
        description: 'Legen Sie jetzt eine Wohnung in Ihrem Haus an. Klicken Sie auf „Neue Wohnung“.',
        path: '/wohnungen',
        module: 'wohnungen',
    },
    {
        id: 'create-apartment-form',
        chapter: 'wohnung',
        kind: 'form',
        element: '#wohnung-form-container',
        title: 'Wohnungsdaten eintragen',
        description: 'Wählen Sie das Haus und tragen Sie Größe und Miete ein. Nach dem Speichern geht es weiter.',
    },
    {
        id: 'create-meter-select',
        chapter: 'zaehler',
        kind: 'action',
        element: '[data-tour="apartment-meter"]',
        title: 'Zähler hinzufügen',
        description: 'Über dieses Symbol verwalten Sie die Zähler einer Wohnung, zum Beispiel für Wasser oder Strom.',
        path: '/wohnungen',
        module: 'wohnungen',
    },
    {
        id: 'create-meter-form',
        chapter: 'zaehler',
        kind: 'form',
        element: '#meter-form-container',
        title: 'Zähler eintragen',
        description: 'Wählen Sie die Zählerart, geben Sie die Zählernummer ein und fügen Sie den Zähler hinzu.',
    },
    {
        id: 'assign-tenant-start',
        chapter: 'mieter',
        kind: 'action',
        element: '#add-tenant-btn',
        title: 'Mieter anlegen',
        description: 'Erfassen Sie jetzt, wer in der Wohnung wohnt. Klicken Sie auf „Neuer Mieter“.',
        path: '/mieter',
        module: 'mieter',
    },
    {
        id: 'assign-tenant-form',
        chapter: 'mieter',
        kind: 'form',
        element: '#tenant-form-container',
        title: 'Mieterdaten eintragen',
        description: 'Geben Sie den Namen ein, wählen Sie die Wohnung und das Einzugsdatum. Nach dem Speichern geht es weiter.',
    },
    {
        id: 'create-bill-start',
        chapter: 'abrechnung',
        kind: 'action',
        element: '#create-utility-bill-btn',
        title: 'Betriebskosten abrechnen',
        description: 'Hier erstellen Sie Ihre Betriebskostenabrechnungen. Klicken Sie auf „Neue Abrechnung“.',
        path: '/betriebskosten',
        module: 'betriebskosten',
    },
    {
        id: 'create-bill-select',
        chapter: 'abrechnung',
        kind: 'form',
        element: '#utility-bill-dropdown-content',
        title: 'Vorlage wählen',
        description: 'Für den Anfang passt die Standard-Vorlage: Sie enthält die üblichen Kostenarten.',
    },
    {
        id: 'create-bill-form',
        chapter: 'abrechnung',
        kind: 'form',
        element: '#utility-bill-form-container',
        title: 'Abrechnung ausfüllen',
        description: 'Wählen Sie Haus und Zeitraum und tragen Sie die Beträge ein. Kostenarten, die Sie nicht brauchen, löschen Sie. Dann speichern.',
    },
    {
        id: 'overview-open',
        chapter: 'abschluss',
        kind: 'finish',
        element: '#sidebar-nav-dashboard',
        title: 'Das war die Einführung',
        description: 'Im Dashboard sehen Sie Belegung, Mietzahlungen und offene Aufgaben auf einen Blick.',
        path: '/dashboard',
    },
];

/** Steps the user can take: `null` means no module restrictions (owner). Forms follow the action of their chapter. */
export function getTourSteps(allowedModules: ReadonlySet<string> | null): TourStep[] {
    if (allowedModules === null) return TOUR_STEPS;
    const hidden = new Set(
        TOUR_STEPS.filter((step) => step.module && !allowedModules.has(step.module)).map((step) => step.chapter),
    );
    return TOUR_STEPS.filter((step) => !hidden.has(step.chapter));
}
