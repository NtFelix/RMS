'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { driver, type Driver, type DriveStep } from 'driver.js';
import "driver.js/dist/driver.css";
import "./onboarding.css";
import { useOnboardingStore } from '@/hooks/use-onboarding-store';
import type { TourStep } from '@/constants/onboarding-steps';
import { getNavItemId } from '@/components/dashboard/sidebar-utils';
import { SetupWizard, type SetupData } from './setup-wizard';
import { findVisible, isOpen, waitUntil } from './tour-dom';

// How long a page may take to show the button of a step before the tour explains that it is missing
const ACTION_TIMEOUT_MS = 6000;
// Forms load on first use (dynamic import), which takes longer on a slow connection
const FORM_TIMEOUT_MS = 12000;
// Closing animation of sheets and dialogs
const CLOSING_MS = 600;
const OPEN_WINDOW = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

const UNAVAILABLE = {
    missing: 'Dieser Schritt ist gerade nicht möglich. Vielleicht fehlt noch ein Eintrag aus einem früheren Schritt oder Ihnen fehlt die Berechtigung dafür.',
    disabled: 'Diese Funktion ist gerade gesperrt. Mögliche Gründe: Ihnen fehlt die Berechtigung oder das Wohnungslimit Ihres Tarifs ist erreicht.',
} as const;

type Popover = NonNullable<DriveStep['popover']>;

// Next to an open form. No buttons but "close": the step ends by saving or by closing the form
const FORM_POPOVER: Popover = {
    side: 'left',
    align: 'start',
    showButtons: ['close'],
    popoverClass: 'driverjs-theme driverjs-form',
};
// The focus stays in the form, and lists that open outside of it (selects, calendars) have to be clickable
const FORM_OPTIONS = { focus: 'none', allowPageInteraction: true } as const;

interface StepContext {
    tour: Driver;
    steps: TourStep[];
    step: TourStep;
    pathname: string | null;
    navigate: (path: string) => void;
    signal: AbortSignal;
}

/**
 * Shows the popover for a step and keeps it in line with the page until the signal aborts (next step, other page, tour
 * closed). It never waits without telling the user: a missing or disabled target is explained and can be skipped.
 */
async function runStep({ tour, steps, step, pathname, navigate, signal }: StepContext) {
    const chapters = [...new Set(steps.map((entry) => entry.chapter))];
    const chapterIndex = chapters.indexOf(step.chapter);
    const store = () => useOnboardingStore.getState();

    const show = (element: HTMLElement | null, popover: Popover, options: Omit<DriveStep, 'element' | 'popover'> = {}) => {
        tour.highlight({
            ...options,
            element: element ?? undefined,
            popover: {
                showProgress: true,
                progressText: `${chapterIndex + 1} von ${chapters.length}`,
                showButtons: chapterIndex > 0 ? ['previous', 'next', 'close'] : ['next', 'close'],
                onPrevClick: () => store().goToPreviousChapter(),
                ...popover,
            },
        });
    };

    if (step.kind === 'form') {
        const form = await waitUntil(() => isOpen(step.element) && findVisible(step.element), signal, FORM_TIMEOUT_MS);
        if (signal.aborted) return;
        if (form) {
            show(form, { ...FORM_POPOVER, title: step.title, description: step.description }, FORM_OPTIONS);
            await waitUntil(() => !isOpen(step.element), signal);
            // completeStep() aborts the signal before the form closes. Still here: closed without saving
            await waitUntil(() => false, signal, CLOSING_MS);
        }
        if (!signal.aborted) store().returnToChapterStart();
        return;
    }

    /** Shows the step on its page (or the way there). Returns a check whether the page has changed since. */
    const showPageStep = async (): Promise<() => boolean> => {
        const navEntry = step.path ? findVisible(`#${getNavItemId(step.path)}`) : null;

        if (step.kind === 'finish') {
            show(navEntry, {
                title: step.title,
                description: step.description,
                side: 'right',
                align: 'center',
                nextBtnText: pathname === step.path ? 'Fertig' : 'Zum Dashboard',
                onNextClick: () => {
                    store().finishTour();
                    if (step.path && pathname !== step.path) navigate(step.path);
                },
            });
            return () => false;
        }

        if (step.path && pathname !== step.path) {
            const { path } = step;
            // The page may have no entry of its own in the navigation: then the popover stands in the middle
            show(navEntry, {
                title: step.title,
                description: navEntry
                    ? 'Klicken Sie auf diesen Menüpunkt oder auf „Seite öffnen“.'
                    : 'Klicken Sie auf „Seite öffnen“, um zu diesem Schritt zu gelangen.',
                side: 'right',
                align: 'center',
                nextBtnText: 'Seite öffnen',
                onNextClick: () => navigate(path),
            });
            return () => false;
        }

        const target = await waitUntil(() => findVisible(step.element), signal, ACTION_TIMEOUT_MS);
        if (signal.aborted) return () => false;

        const disabled = target?.matches(':disabled') ?? false;
        const available = target !== null && !disabled;
        show(target, {
            title: step.title,
            description: available ? step.description : UNAVAILABLE[target ? 'disabled' : 'missing'],
            side: 'left',
            align: 'start',
            nextBtnText: 'Überspringen',
            onNextClick: () => store().skipChapter(),
        });
        // The page can replace, enable or show the button later on, e.g. when its data has loaded
        return () => (target ? !target.isConnected || target.matches(':disabled') !== disabled : findVisible(step.element) !== null);
    };

    // Most forms close right after saving. Some stay open (meters) or lead to another window (settlement), and the user
    // can open one at any time: the tour steps back until it is closed.
    await waitUntil(() => !findVisible(OPEN_WINDOW), signal, CLOSING_MS);
    while (!signal.aborted) {
        const openWindow = findVisible(OPEN_WINDOW);
        if (openWindow) {
            show(
                openWindow,
                {
                    ...FORM_POPOVER,
                    title: 'Weiter nach dem Schließen',
                    description: 'Sie können hier in Ruhe weiterarbeiten. Sobald Sie das Fenster schließen, geht die Einführung weiter.',
                    showProgress: false,
                },
                FORM_OPTIONS,
            );
            await waitUntil(() => !openWindow.isConnected || openWindow.dataset.state !== 'open', signal);
        } else {
            const hasChanged = await showPageStep();
            await waitUntil(() => hasChanged() || findVisible(OPEN_WINDOW) !== null, signal);
        }
    }
}

/**
 * Asks in the popover itself whether to end the tour. A dialog of its own would be a second modal layer above an open
 * form or menu: it closes the menu and leaves the page blocked for the mouse.
 */
function askToEnd(tour: Driver, onContinue: () => void, onEnd: () => void) {
    const current = tour.getActiveElement();
    tour.highlight({
        element: current?.isConnected && current.getClientRects().length > 0 ? current : undefined,
        disableActiveInteraction: true,
        popover: {
            title: 'Einführung beenden?',
            description:
                'Was Sie schon angelegt haben, bleibt erhalten. Unter „Einstellungen“ im Bereich „Darstellung“ können Sie die Einführung jederzeit neu starten.',
            side: 'left',
            align: 'start',
            showButtons: ['previous', 'next'],
            prevBtnText: 'Weitermachen',
            nextBtnText: 'Beenden',
            onPrevClick: onContinue,
            onNextClick: onEnd,
        },
    });
}

const stopPropagation = (event: Event) => event.stopPropagation();

export function OnboardingTour({ setupData = null }: { setupData?: SetupData | null }) {
    const isActive = useOnboardingStore((s) => s.isActive);
    const steps = useOnboardingStore((s) => s.steps);
    const currentStepIndex = useOnboardingStore((s) => s.currentStepIndex);
    const driverRef = useRef<Driver | null>(null);
    const router = useRouter();
    const pathname = usePathname();
    const [isAskingToEnd, setIsAskingToEnd] = useState(false);
    const [showSetupWizard, setShowSetupWizard] = useState(setupData !== null);

    const step = isActive && !showSetupWizard ? steps[currentStepIndex] : undefined;

    useEffect(() => {
        if (!step) {
            driverRef.current?.destroy();
            driverRef.current = null;
            return;
        }

        driverRef.current ??= driver({
            allowClose: false, // Clicks next to the popover and Escape do not end the tour
            allowKeyboardControl: false, // Arrow keys belong to the form fields
            prevBtnText: 'Zurück',
            closeBtnLabel: 'Einführung beenden',
            popoverClass: 'driverjs-theme',
            onCloseClick: () => setIsAskingToEnd(true),
            // Clicks and focus in the popover must not count as "outside" for the form it explains, that would close it
            onPopoverRender: ({ wrapper }) => {
                wrapper.setAttribute('data-dialog-ignore-interaction', '');
                wrapper.addEventListener('pointerdown', stopPropagation);
            },
        });

        if (isAskingToEnd) {
            askToEnd(
                driverRef.current,
                () => {
                    setIsAskingToEnd(false);
                    // The form may have been closed with Escape in the meantime: do not wait for it
                    if (step.kind === 'form' && !isOpen(step.element)) useOnboardingStore.getState().returnToChapterStart();
                },
                () => {
                    setIsAskingToEnd(false);
                    useOnboardingStore.getState().stopTour();
                },
            );
            return;
        }

        const controller = new AbortController();
        void runStep({
            tour: driverRef.current,
            steps,
            step,
            pathname,
            navigate: (path) => router.push(path),
            signal: controller.signal,
        });
        return () => controller.abort();
    }, [step, steps, pathname, router, isAskingToEnd]);

    useEffect(() => {
        return () => {
            driverRef.current?.destroy();
            driverRef.current = null;
        };
    }, []);

    // Setup wizard, shown before the guided tour
    if (!setupData) return null;
    return <SetupWizard isOpen={showSetupWizard} initialData={setupData} onComplete={() => setShowSetupWizard(false)} />;
}
