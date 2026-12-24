'use client';

import { Suspense, useEffect, useRef } from 'react';

import { trackSectionViewed, type LandingSection } from '@/lib/posthog-landing-events';

import StartseitenGeschichte from '@/app/modern/components/startseiten-geschichte';
import { EmailVerificationNotifier } from '@/components/auth/email-verification-notifier';
import { useSubscriptionUser } from '@/hooks/use-subscription-user';
import { useAuthRedirects } from '@/hooks/use-auth-redirect-handler';

// useSearchParams liegt in einer eigenen Komponente hinter Suspense, damit die Startseite selbst statisch bleibt
function AuthRedirects({ sessionUser, isLoadingUser }: { sessionUser: ReturnType<typeof useSubscriptionUser>['user']; isLoadingUser: boolean }) {
  useAuthRedirects(sessionUser, isLoadingUser);
  return null;
}

export default function LandingPage() {
  const { user: sessionUser, isLoading: isLoadingUser } = useSubscriptionUser();

  // Scroll-depth tracking
  const pageLoadTimeRef = useRef<number>(0);
  const trackedSectionsRef = useRef<Set<string>>(new Set());

  // Set up scroll-depth tracking
  useEffect(() => {
    pageLoadTimeRef.current = Date.now();
    const sectionIdMap: Record<string, LandingSection> = {
      'hero': 'hero',
      'features': 'features',
      'nebenkosten': 'nebenkosten',
      'more-features': 'more_features',
      'pricing': 'pricing',
      'cta': 'bottom_cta',
      'faq': 'faq',
      'footer': 'footer',
    };
    const sectionIds = Object.keys(sectionIdMap);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !trackedSectionsRef.current.has(entry.target.id)) {
            trackedSectionsRef.current.add(entry.target.id);
            const section = sectionIdMap[entry.target.id];
            if (section) {
              const timeOnPageMs = Date.now() - pageLoadTimeRef.current;
              const scrollPercent = Math.round((window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100);
              trackSectionViewed(section, timeOnPageMs, scrollPercent);
            }
          }
        });
      },
      // Der längste Abschnitt ist auf dem Handy über dreimal so hoch wie der Bildschirm, mehr als 30 % sind dort nie zu sehen
      { threshold: 0.2 }
    );

    sectionIds.forEach((id) => {
      const element = document.getElementById(id);
      if (element) {
        observer.observe(element);
      }
    });

    return () => observer.disconnect();
  }, []);

  return (
    <>
      <Suspense fallback={null}>
        <EmailVerificationNotifier />
        <AuthRedirects sessionUser={sessionUser} isLoadingUser={isLoadingUser} />
      </Suspense>
      <StartseitenGeschichte angemeldet={!!sessionUser} />
    </>
  );
}
