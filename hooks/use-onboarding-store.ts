import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { TOUR_STATIONS, getTourStations, type TourStation } from '@/constants/tour-stations';
import { availableSteps, nextOpenStep, type OnboardingStatus } from '@/lib/onboarding/progress';
import type { SetupData } from '@/lib/onboarding/setup';

interface OnboardingState {
    /** Loaded once per page load by OnboardingGate; null until then and if loading failed. */
    status: OnboardingStatus | null;
    isQuickStartOpen: boolean;
    /** Current stop of the short tour, null while it is not running. */
    stationIndex: number | null;
    /** The user has left the pages of the tour. */
    isTourPaused: boolean;
    stations: TourStation[];
    /** Persisted: status container reduced to one line. */
    isCollapsed: boolean;

    configure: (context: { allowedModules: ReadonlySet<string> | null }) => void;
    /** Loads the status. Returns null if that failed or was aborted; the previous status stays. */
    load: (options?: { always?: boolean; signal?: AbortSignal }) => Promise<OnboardingStatus | null>;
    /** Call after a house, apartment, tenant or settlement was saved in one of the normal forms. */
    refresh: () => void;
    openQuickStart: () => void;
    /** Closes the quick start; what has been saved stays, the status container leads back. */
    pauseQuickStart: () => void;
    startTour: () => void;
    goToStation: (index: number) => void;
    /** The user opened another page: the tour continues at its station there, or pauses if it has none. */
    followPage: (pathname: string) => void;
    /** Ends the onboarding for good: tour finished, declined or container hidden. */
    finish: (mode: 'completed' | 'partial' | 'declined') => void;
    /** Settings: offers the onboarding again. Returns false if the status could not be loaded. */
    restart: () => Promise<boolean>;
    setCollapsed: (isCollapsed: boolean) => void;
}

type GuideSource = 'quick_start' | 'onboarding_tour';

/** Same event and properties as before the quick start; the consent of the user is required. */
export function captureGuideEvent(mode: string, progress: number, totalSteps: number, source: GuideSource) {
    try {
        // Dynamic import to avoid bundling posthog-js in server components
        const posthog = require('posthog-js');
        if (typeof window !== 'undefined' && posthog && posthog.has_opted_in_capturing?.()) {
            posthog.capture('mietevo_web_product_guide', { mode, progress, total_steps: totalSteps, source });
        }
    } catch {
        // PostHog not available
    }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${url}: Status ${response.status}`);
    return response.json();
}

/** A failure only means that the onboarding is offered again on the next visit. */
async function postJson(url: string, body: object): Promise<void> {
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`Status ${response.status}`);
    } catch (error) {
        console.error('Failed to save the onboarding status:', url, error);
    }
}

const saveCompleted = (completed: boolean) => postJson('/api/user/onboarding', { completed });

/** Number of the latest `load`; `finish` counts as well, so an answer from before it does not bring the onboarding back. */
let latestLoad = 0;

export const useOnboardingStore = create<OnboardingState>()(
    persist(
        (set, get) => ({
            status: null,
            isQuickStartOpen: false,
            stationIndex: null,
            isTourPaused: false,
            stations: TOUR_STATIONS,
            isCollapsed: false,

            configure: ({ allowedModules }) => {
                // The stations of a running tour stay as they are, otherwise the index would point to another one
                if (get().stationIndex === null) set({ stations: getTourStations(allowedModules) });
            },

            load: async ({ always = false, signal } = {}) => {
                const current = ++latestLoad;
                try {
                    const [setup, onboarding] = await Promise.all([
                        getJson<SetupData>('/api/user/setup', signal),
                        getJson<Pick<OnboardingStatus, 'completed' | 'progress'>>(
                            `/api/user/onboarding${always ? '?progress=always' : ''}`,
                            signal,
                        ),
                    ]);
                    if (signal?.aborted) return null;
                    const status = { setup, ...onboarding };
                    if (current === latestLoad) set({ status });
                    return status;
                } catch (error) {
                    if (!signal?.aborted) console.error('Failed to load the onboarding status:', error);
                    return null;
                }
            },

            refresh: () => {
                const { status, load } = get();
                // Users who are done never see the progress, so there is nothing to keep up to date
                if (status && !status.completed) void load();
            },

            openQuickStart: () => {
                const { status } = get();
                if (status) captureGuideEvent('started', 0, availableSteps(status).length, 'quick_start');
                set({ isQuickStartOpen: true, stationIndex: null });
            },

            pauseQuickStart: () => {
                const { status } = get();
                set({ isQuickStartOpen: false });
                if (!status || status.setup.setupCompleted) return;
                // So the page does not open by itself again; the status container leads back to it
                set({ status: { ...status, setup: { ...status.setup, setupCompleted: true } } });
                void postJson('/api/user/setup', { skipSetup: true });
            },

            startTour: () => {
                const { stations } = get();
                captureGuideEvent('started', 0, stations.length, 'onboarding_tour');
                set({ stationIndex: 0, isTourPaused: false, isQuickStartOpen: false });
            },

            goToStation: (index) => {
                if (index >= 0 && index < get().stations.length) set({ stationIndex: index, isTourPaused: false });
            },

            followPage: (pathname) => {
                const { stationIndex, stations } = get();
                if (stationIndex === null) return;
                const index = stations.findIndex(({ path }) => path === pathname);
                set(index >= 0 ? { stationIndex: index, isTourPaused: false } : { isTourPaused: true });
            },

            finish: (mode) => {
                latestLoad++;
                const { status, stationIndex, stations } = get();
                captureGuideEvent(mode, mode === 'completed' ? stations.length : (stationIndex ?? 0), stations.length, 'onboarding_tour');
                set({ stationIndex: null, isQuickStartOpen: false, status: status && { ...status, completed: true } });
                void saveCompleted(true);
            },

            restart: async () => {
                const status = await get().load({ always: true });
                if (!status) return false;
                // Before the quick start opens: every step it saves loads the status again
                await saveCompleted(false);
                set({ status: { ...status, completed: false }, isCollapsed: false });
                if (nextOpenStep(status)) get().openQuickStart();
                else get().startTour();
                return true;
            },

            setCollapsed: (isCollapsed) => set({ isCollapsed }),
        }),
        {
            name: 'onboarding-storage',
            version: 1,
            // Version 0 stored the position in the former tour
            migrate: () => ({ isCollapsed: false }),
            partialize: ({ isCollapsed }) => ({ isCollapsed }),
        },
    ),
);
