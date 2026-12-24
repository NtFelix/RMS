import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { TOUR_STEPS, getTourSteps, type TourChapter, type TourStep } from '@/constants/onboarding-steps';

interface OnboardingState {
    isActive: boolean;
    currentStepIndex: number;
    /** Steps of the running tour, without the chapters the user has no access to. */
    steps: TourStep[];
    userId: string | null;
    /** Persisted: chapter to continue with after a reload, only for the user who started the tour. */
    resume: { userId: string; chapter: TourChapter } | null;

    /** Sets whose tour it is and which modules this user can see (`null`: all). Called before the tour can start. */
    configure: (context: { userId: string | null; allowedModules: ReadonlySet<string> | null }) => void;
    /** Starts the tour, after a reload with the chapter the user was in. */
    startTour: () => void;
    /** Starts the tour from the beginning (settings). */
    resetTour: () => void;
    /** Ends the tour before its last step. */
    stopTour: () => void;
    /** Ends the tour on its last step. */
    finishTour: () => void;
    /** Advances if `stepId` is the current step, otherwise does nothing. */
    completeStep: (stepId: string) => void;
    skipChapter: () => void;
    goToPreviousChapter: () => void;
    /** A form was closed without saving. */
    returnToChapterStart: () => void;
}

function captureGuideEvent(mode: string, progress: number, totalSteps: number) {
    try {
        // Dynamic import to avoid bundling posthog-js in server components
        const posthog = require('posthog-js');
        if (typeof window !== 'undefined' && posthog && posthog.has_opted_in_capturing?.()) {
            posthog.capture('mietevo_web_product_guide', {
                mode,
                progress,
                total_steps: totalSteps,
                source: 'onboarding_tour',
            });
        }
    } catch {
        // PostHog not available
    }
}

/** Remembers on the server that the tour does not start by itself any more. A failure only means it is offered again. */
export async function markTourCompleted(): Promise<void> {
    try {
        const response = await fetch('/api/user/onboarding', { method: 'POST' });
        if (!response.ok) throw new Error(`Status ${response.status}`);
    } catch (error) {
        console.error('Failed to save the onboarding status:', error);
    }
}

const chapterStart = (steps: TourStep[], chapter: TourChapter) => steps.findIndex((step) => step.chapter === chapter);

/** Is there anything to show besides the closing step? */
export const hasTourContent = (steps: TourStep[]) => steps.some((step) => step.kind === 'action');

export const useOnboardingStore = create<OnboardingState>()(
    persist(
        (set, get) => {
            const goTo = (index: number) => {
                const { steps, userId } = get();
                const step = steps[index];
                if (!step) return;
                set({ currentStepIndex: index, resume: userId ? { userId, chapter: step.chapter } : null });
            };

            return {
                isActive: false,
                currentStepIndex: 0,
                steps: TOUR_STEPS,
                userId: null,
                resume: null,

                configure: ({ userId, allowedModules }) => {
                    // The steps of a running tour stay as they are, otherwise the index would point to another step
                    if (get().isActive) return;
                    set({ userId, steps: getTourSteps(allowedModules) });
                },

                startTour: () => {
                    const { steps, resume, userId } = get();
                    if (!hasTourContent(steps)) return;
                    const index = resume && resume.userId === userId ? chapterStart(steps, resume.chapter) : 0;
                    set({ isActive: true });
                    goTo(Math.max(index, 0));
                },

                resetTour: () => {
                    set({ resume: null });
                    get().startTour();
                },

                stopTour: () => {
                    const { isActive, currentStepIndex, steps } = get();
                    if (!isActive) return;
                    set({ isActive: false, currentStepIndex: 0, resume: null });
                    void markTourCompleted();
                    captureGuideEvent('partial', currentStepIndex, steps.length);
                },

                finishTour: () => {
                    const { isActive, steps } = get();
                    if (!isActive) return;
                    set({ isActive: false, currentStepIndex: 0, resume: null });
                    void markTourCompleted();
                    captureGuideEvent('completed', steps.length, steps.length);
                },

                completeStep: (stepId) => {
                    const { isActive, currentStepIndex, steps } = get();
                    if (!isActive || steps[currentStepIndex]?.id !== stepId) return;
                    if (currentStepIndex === steps.length - 1) get().finishTour();
                    else goTo(currentStepIndex + 1);
                },

                skipChapter: () => {
                    const { isActive, currentStepIndex, steps } = get();
                    if (!isActive) return;
                    const { chapter } = steps[currentStepIndex];
                    const next = steps.findIndex((step, index) => index > currentStepIndex && step.chapter !== chapter);
                    if (next === -1) get().finishTour();
                    else goTo(next);
                },

                goToPreviousChapter: () => {
                    const { isActive, currentStepIndex, steps } = get();
                    if (!isActive) return;
                    const previous = steps[chapterStart(steps, steps[currentStepIndex].chapter) - 1];
                    if (previous) goTo(chapterStart(steps, previous.chapter));
                },

                returnToChapterStart: () => {
                    const { isActive, currentStepIndex, steps } = get();
                    if (isActive) goTo(chapterStart(steps, steps[currentStepIndex].chapter));
                },
            };
        },
        {
            name: 'onboarding-storage',
            partialize: (state: OnboardingState) => ({ resume: state.resume }),
        },
    ),
);
