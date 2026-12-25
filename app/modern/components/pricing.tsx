'use client';

import { useRouter } from 'next/navigation';
import { usePostHog, useFeatureFlagEnabled } from 'posthog-js/react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { Check, Minus, HelpCircle, SquareArrowOutUpRight, Sparkles, WifiOff, RotateCw } from "lucide-react";
import { useEffect, useState, useMemo, useCallback, Fragment } from 'react';
import { posthogLogger } from "@/lib/posthog-logger";
import { motion } from "framer-motion";
import { WaitlistButton } from './waitlist-button';
import { FAQ } from './faq';
import { PreviewLimitNoticeBanner } from './preview-limit-notice-banner';
import { PreviewPhaseNotice } from './preview-phase-notice';
import { IS_PREVIEW_PHASE, PREVIEW_PHASE_COPY } from '@/lib/constants/preview-phase';
import { Profile } from '@/types/supabase';
import { POSTHOG_FEATURE_FLAGS, BRAND_NAME } from '@/lib/constants';
import { trackBillingCycleChanged, trackPricingPlanSelected, trackPricingViewAllClicked, type BillingCycle } from '@/lib/posthog-landing-events';
import { cn } from "@/lib/utils";
import { isPlanPurchasable, isPlanVisible, parsePlanStatus, type PlanStatus } from "@/lib/stripe-plan-status";

// Updated Plan interface to match the API response structure
interface Plan {
  id: string; // Stripe Price ID
  name: string; // This should be the common product name, e.g., "Basic Plan"
  price: number; // unit_amount in cents
  currency: string;
  interval: string | null; // 'month' or 'year'
  interval_count: number | null;
  features: string[];
  limit_wohnungen?: number;
  priceId: string; // Stripe Price ID (same as id)
  position?: number;
  productName: string; // A common name for the product, e.g. "Basic", "Pro"
  description?: string; // To hold description from API (Stripe Product description)
  /** Aus Stripe-Product-Metadata `status`. Fehlt das Feld (alte Antwort), gilt `active`. */
  status?: PlanStatus;
  metadata?: Record<string, string>;
}

// Helper function to format price for display
const formatDisplayPrice = (amount: number, currency: string, interval: string | null): string => {
  return (amount / 100).toLocaleString('de-DE', {
    minimumFractionDigits: 2,
  });
};

// Preview plans are only a preview: the price is shown as a possible price ("~ 10,00 €").
const withPreviewPrefix = (price: string, status: PlanStatus): string =>
  status === 'preview' ? `~ ${price}` : price;

const PLAN_STATUS_BUTTON: Record<Exclude<PlanStatus, 'active'>, { text: string; tooltip?: string }> = {
  preview: { text: 'Bald verfügbar' },
  paused: {
    text: 'Neuanmeldungen pausiert',
    tooltip: 'Für diesen Plan sind derzeit keine Neuanmeldungen möglich. Bestehende Abonnements sind nicht betroffen.',
  },
  // inactive plans are hidden, the entry only keeps the record exhaustive
  inactive: { text: 'Nicht verfügbar' },
};

interface PricingProps {
  onSelectPlan: (priceId: string) => void;
  userProfile: Profile | null;
  isLoading?: boolean; // This is isProcessingCheckout from LandingPage
  showComparison?: boolean;
  showViewAllButton?: boolean;
}

interface GroupedPlan {
  productName: string; // e.g. "Basic", "Pro"
  features: string[];
  description?: string; // Added description
  monthly: Plan | null;
  annually: Plan | null;
  position?: number;
  popular?: boolean; // Added popular flag
  status: PlanStatus; // Stripe product metadata `status` (active | preview | paused | inactive)
}

interface PlanButtonState {
  text: string;
  disabled: boolean;
  tooltip?: string;
}

interface PlanCtaButtonProps extends PlanButtonState {
  onClick: () => void;
  variant: 'default' | 'outline';
}

function PlanCtaButton({ text, disabled, tooltip, onClick, variant }: PlanCtaButtonProps) {
  const button = (
    <Button
      onClick={onClick}
      className="w-full rounded-xl"
      variant={variant}
      size="lg"
      disabled={disabled}
    >
      {text}
    </Button>
  );

  if (!tooltip) return button;

  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="w-full cursor-not-allowed">{button}</div>
        </TooltipTrigger>
        <TooltipContent side="bottom">{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Configuration for the comparison table mapping features to Stripe metadata keys
interface FeatureConfig {
  name: string;
  key: string;
  type?: 'boolean' | 'string';
  tooltip?: string;
}

interface CategoryConfig {
  category: string;
  features: FeatureConfig[];
}

const comparisonConfig: CategoryConfig[] = [
  {
    category: "Allgemeine Funktionen",
    features: [
      { name: "Anzahl Einheiten", key: "feat_units", tooltip: "Die maximale Anzahl an verwaltbaren Wohneinheiten." },
      { name: "Benutzerzugänge", key: "feat_users", tooltip: "Anzahl der Mitarbeiter, die Zugriff auf das System haben." },
      { name: "Dokumentenspeicher", key: "feat_storage", tooltip: "Verfügbarer Speicherplatz für Dokumente und Belege." },
      { name: "Mobile App", key: "feat_mobile_app", type: "boolean", tooltip: "Zugriff über iOS und Android App." },
    ]
  },
  {
    category: "Verwaltung & Organisation",
    features: [
      { name: "Digitale Mieterakte", key: "feat_tenant_files", type: "boolean" },
      { name: "Vertragsmanagement", key: "feat_contracts", type: "boolean" },
      { name: "Aufgabenmanagement", key: "feat_tasks", type: "boolean" },
      { name: "Wartungsplaner", key: "feat_maintenance", type: "boolean" },
    ]
  },
  {
    category: "Finanzen & Buchhaltung",
    features: [
      { name: "Mieteingangskontrolle", key: "feat_rent_check", type: "boolean" },
      { name: "Nebenkostenabrechnung", key: "feat_utility_costs" },
      { name: "Automatische Mahnungen", key: "feat_dunning", type: "boolean" },
      { name: "DATEV Export", key: "feat_datev", type: "boolean" },
      { name: "Bankintegration", key: "feat_banking", type: "boolean" },
    ]
  },
  {
    category: "Support & Service",
    features: [
      { name: "Support-Level", key: "feat_support" },
      { name: "Onboarding-Hilfe", key: "feat_onboarding", type: "boolean" },
      { name: "Dedizierter Ansprechpartner", key: "feat_account_manager", type: "boolean" },
    ]
  }
];

/**
 * Variant of a plan for the selected billing cycle. The free plan usually exists only once (e.g. monthly),
 * so it falls back to that variant instead of disappearing when the cycle is switched.
 */
function getVariantForCycle(plan: GroupedPlan, billingCycle: "monthly" | "yearly"): Plan | null {
  const preferred = billingCycle === 'monthly' ? plan.monthly : plan.annually;
  if (preferred) return preferred;
  const fallback = plan.monthly ?? plan.annually;
  return fallback && fallback.price === 0 ? fallback : null;
}

interface ComparisonTableProps {
  plans: GroupedPlan[];
  billingCycle: "monthly" | "yearly";
  onSelectPlan: (priceId: string) => void;
  getButtonTextAndState: (plan: Plan, status: PlanStatus) => PlanButtonState;
}

function ComparisonTable({ plans, billingCycle, onSelectPlan, getButtonTextAndState }: ComparisonTableProps) {
  // Filter configuration to only include features that have data in at least one plan
  const filteredConfig = useMemo(() => {
    return comparisonConfig.map(category => {
      const activeFeatures = category.features.filter(feature => {
        // Check if any plan has a value for this feature key
        return plans.some(plan => {
          const metadata = plan.monthly?.metadata || plan.annually?.metadata || {};
          return metadata && metadata[feature.key] !== undefined;
        });
      });

      return {
        ...category,
        features: activeFeatures
      };
    }).filter(category => category.features.length > 0); // Remove empty categories
  }, [plans]);

  // If no plans are available or no features to show, don't render the table
  if (plans.length === 0 || filteredConfig.length === 0) return null;

  // Define grid columns dynamically based on number of plans
  // First column is feature name (min 200px), then 1 column per plan
  const gridTemplateColumns = `minmax(200px, 1.5fr) repeat(${plans.length}, minmax(180px, 1fr))`;

  return (
    <div className="mt-24 max-w-7xl mx-auto px-4">
      <div className="text-center mb-16">
        <h3 className="text-2xl font-bold mb-4">Funktionen im Vergleich</h3>
        <p className="text-muted-foreground">Detaillierte Übersicht aller Features und Limits.</p>
      </div>

      {/* Container with padding to prevent shadow clipping */}
      <div className="overflow-x-auto pb-12 pt-4 -mx-4 px-4">
        {/* Grid Container */}
        <div
          className="grid relative min-w-[900px] isolate"
          style={{ gridTemplateColumns }}
        >

          {/* Header Row - Titles */}
          <div className="p-6 flex items-end font-bold text-xl pb-6">Vergleich</div>
          {plans.map((plan, index) => (
            <div key={plan.productName} className="p-6 text-center flex flex-col justify-end pb-6">
              <span className={`font-bold text-2xl ${plan.popular ? 'text-primary' : ''}`}>{plan.productName}</span>
            </div>
          ))}

          {/* Price Row */}
          <div className="p-4 pl-6 min-h-[60px]"></div> {/* Empty cell for left column */}
          {plans.map((plan, index) => {
            const planVariant = getVariantForCycle(plan, billingCycle);
            return (
              <div key={`${plan.productName}-price`} className="p-4 flex justify-center items-center min-h-[60px]">
                {planVariant ? (
                  <span className="text-xl font-semibold text-muted-foreground">
                    <AnimatedPrice
                      key={billingCycle}
                      value={withPreviewPrefix(
                        formatDisplayPrice(planVariant.price, planVariant.currency, planVariant.interval),
                        plan.status
                      )}
                    />
                    <span className="text-sm font-normal ml-1">
                      {planVariant.price === 0 ? " €" : billingCycle === "monthly" ? " € /Monat" : " € /Jahr"}
                    </span>
                  </span>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </div>
            );
          })}

          {/* Button Row */}
          <div className="p-4 pl-6 min-h-[60px]"></div> {/* Empty cell for left column */}
          {plans.map((plan) => {
            const planVariant = getVariantForCycle(plan, billingCycle);
            if (!planVariant) return <div key={`${plan.productName}-btn-top`} className="p-4"></div>;

            const buttonState = getButtonTextAndState(planVariant, plan.status);

            return (
              <div key={`${plan.productName}-btn-top`} className="p-4 flex justify-center items-center min-h-[60px] pb-6">
                <PlanCtaButton
                  {...buttonState}
                  onClick={() => {
                    if (buttonState.disabled) return;
                    onSelectPlan(planVariant.priceId);
                  }}
                  variant={plan.popular ? "default" : "outline"}
                />
              </div>
            );
          })}

          {/* Data Rows */}
          {filteredConfig.map((category, catIndex) => (
            <Fragment key={catIndex}>
              {/* Category Header */}
              <div
                className="p-4 pl-6 font-semibold text-sm text-muted-foreground uppercase tracking-wider mt-2 mb-2 flex items-center after:content-[''] after:flex-1 after:h-px after:bg-border after:ml-4"
                style={{ gridColumn: `1 / span ${plans.length + 1}` }}
              >
                {category.category}
              </div>

              {/* Features */}
              {category.features.map((feature, featIndex) => (
                <Fragment key={`${catIndex}-${featIndex}`}>
                  <div className="p-4 pl-6 flex items-center gap-2 border-b border-border/40 min-h-[60px]">
                    <span className="font-medium text-sm sm:text-base">{feature.name}</span>
                    {feature.tooltip && (
                      <div className="group relative">
                        <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                        <div className="absolute left-1/2 bottom-full mb-2 -translate-x-1/2 hidden group-hover:block w-56 p-3 bg-popover text-popover-foreground text-xs rounded-lg shadow-lg z-50 border border-border">
                          {feature.tooltip}
                        </div>
                      </div>
                    )}
                  </div>

                  {plans.map((plan, planIndex) => {
                    // Get metadata from either monthly or annually plan (they share the same product metadata)
                    const metadata = plan.monthly?.metadata || plan.annually?.metadata || {};
                    const rawValue = metadata[feature.key];

                    // Determine value to render
                    let valueToRender: string | boolean = rawValue || false;

                    if (feature.type === 'boolean') {
                      // Only check for "true" string value (as per STRIPE_METADATA_GUIDE.md)
                      valueToRender = rawValue === 'true';
                    }

                    return (
                      <div key={`${plan.productName}-${feature.key}`} className="p-4 flex justify-center items-center border-b border-border/40 min-h-[60px]">
                        {renderFeatureValue(valueToRender)}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
            </Fragment>
          ))}


        </div>
      </div>
    </div>
  );
}

function renderFeatureValue(value: boolean | string) {
  if (typeof value === 'boolean') {
    return value ? (
      <div className="flex justify-center">
        <div className="rounded-full bg-green-500/10 p-1">
          <Check className="h-4 w-4 text-green-500" />
        </div>
      </div>
    ) : (
      <div className="flex justify-center">
        <Minus className="h-4 w-4 text-muted-foreground/30" />
      </div>
    );
  }
  return <span className="text-sm font-medium">{value}</span>;
}

function AnimatedPrice({ value, className }: { value: string; className?: string }) {
  const chars = value.split('');
  return (
    <span className={`price-digit-group is-animating ${className || ''}`}>
      {chars.map((char, i) => (
        <span
          key={`${i}`}
          className="price-digit"
          data-stagger={i > 0 ? String(i) : undefined}
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      ))}
    </span>
  );
}

export default function Pricing({
  onSelectPlan,
  userProfile,
  isLoading: isCheckoutProcessing,
  showComparison = true,
  showViewAllButton = false
}: PricingProps) {
  const [allPlans, setAllPlans] = useState<Plan[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const posthog = usePostHog();
  const router = useRouter();
  const showWaitlistMode = useFeatureFlagEnabled(POSTHOG_FEATURE_FLAGS.SHOW_WAITLIST_BUTTON);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const fetchPlans = useCallback(async () => {
    setIsLoadingPlans(true);
    setError(null);
    try {
      const response = await fetch('/api/stripe/plans');
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const message = errorData.error || `Failed to fetch plans: ${response.status}`;
        throw new Error(message);
      }
      const data: Plan[] = await response.json();
      setAllPlans(data);
    } catch (err) {
      const errorMessage = (err as Error).message || 'An unexpected error occurred';
      console.error(err);
      setError(errorMessage);
      posthogLogger.error('Pricing plans could not be loaded on frontend', {
        error: errorMessage,
        component: 'Pricing',
      });
    } finally {
      setIsLoadingPlans(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const groupedPlans = useMemo(() => {
    const groups: Record<string, GroupedPlan> = {};
    allPlans.forEach(plan => {
      const productName = plan.productName; // Use the new productName field
      if (!groups[productName]) {
        groups[productName] = {
          productName: productName,
          features: plan.features, // Assume features are the same for monthly/annual versions of the same product
          // Use description from the plan (product description from API). Features and description are product-level.
          description: plan.description,
          monthly: null,
          annually: null,
          position: plan.position,
          popular: false, // Default to false
          status: parsePlanStatus(plan.status),
        };
      }

      // Check if this plan has the highlighted metadata
      if (plan.metadata?.highlighted === 'true') {
        groups[productName].popular = true;
      }

      if (plan.interval === 'month') {
        groups[productName].monthly = plan;
      } else if (plan.interval === 'year') {
        groups[productName].annually = plan;
      }
    });

    // inactive plans are not shown at all (neither as card nor in the comparison table)
    const sortedGroups = Object.values(groups)
      .filter(group => isPlanVisible(group.status))
      .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));

    return sortedGroups;
  }, [allPlans]);

  // Find the free plan (position 0) for the PreviewLimitNoticeBanner
  const freePlan = useMemo(() => {
    const freePlanGroup = groupedPlans.find(group => group.position === 0);
    if (!freePlanGroup) return null;
    // Prefer monthly, but fall back to annually if not available
    return freePlanGroup.monthly ?? freePlanGroup.annually;
  }, [groupedPlans]);

  // Handler for the PreviewLimitNoticeBanner "Get Started" button
  const handleFreePlanGetStarted = () => {
    if (freePlan && isPlanPurchasable(parsePlanStatus(freePlan.status))) {
      onSelectPlan(freePlan.priceId);
    }
  };

  // Determine trial eligibility and button text/state based on userProfile
  const isTrialEligible = useMemo(() => {
    if (!userProfile) return true; // Logged out users see trial message
    // A user is eligible for a trial if they have no subscription history.
    // The presence of a `stripe_price_id` indicates a past or present subscription.
    return !userProfile.stripe_price_id;
  }, [userProfile]);

  const getButtonTextAndState = (plan: Plan, status: PlanStatus): PlanButtonState => {
    const planPriceId = plan.priceId;
    // A free plan has no trial: "Kostenlos nutzen" instead of "Kostenlos testen" / "Abo auswählen".
    const isFreePlan = plan.price === 0;
    let text = 'Loslegen';
    let disabled = false;

    // Subscribers keep access to "Abonnement verwalten" for their current plan, even if it was paused later.
    const isCurrentSubscribedPlan =
      !!userProfile &&
      (userProfile.stripe_subscription_status === 'active' || userProfile.stripe_subscription_status === 'trialing') &&
      planPriceId === userProfile.stripe_price_id;

    // Preview/paused/inactive plans can't be bought: no checkout, no redirect to login.
    if (status !== 'active' && !isCurrentSubscribedPlan) {
      const { text: statusText, tooltip } = PLAN_STATUS_BUTTON[status];
      return { text: statusText, disabled: true, tooltip };
    }

    if (isCheckoutProcessing) { // isLoading prop from LandingPage
      text = 'Wird verarbeitet...';
      disabled = true;
      return { text, disabled };
    }

    if (userProfile) {
      const hasActiveSubscription = userProfile.stripe_subscription_status === 'active' || userProfile.stripe_subscription_status === 'trialing';
      const isCurrentPlan = planPriceId === userProfile.stripe_price_id;

      if (hasActiveSubscription) {
        if (isCurrentPlan) {
          text = 'Abonnement verwalten';
        } else {
          text = 'Plan wechseln';
        }
        // Keep button enabled for both cases to allow navigation to customer portal
        disabled = false;
      } else {

        // User has no active subscription.
        // The isTrialEligible flag, which is now more accurate, determines the button text.
        if (isFreePlan) {
          text = 'Kostenlos nutzen';
        } else if (isTrialEligible) {
          text = 'Kostenlos testen'; // Corrected German text for "Start Free Trial"
        } else {
          text = 'Abo auswählen'; // "Select Subscription" for users who are not eligible for a trial
        }
      }
    } else {
      // Default for logged-out users, implies trial eligibility.
      text = isFreePlan ? 'Kostenlos nutzen' : 'Kostenlos testen';
    }

    return { text, disabled };
  };


  if (isMounted && showWaitlistMode) {
    return (
      <section className="py-24 px-4 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl -z-10" />

        <div className="max-w-3xl mx-auto">
          <Card className="border-primary/20 shadow-2xl bg-card/50 backdrop-blur-xs relative overflow-hidden rounded-[2.5rem]">

            <CardContent className="flex flex-col items-center text-center p-12 space-y-8">
              <div className="rounded-full bg-primary/10 p-4 ring-1 ring-primary/20">
                <Sparkles className="w-12 h-12 text-primary" />
              </div>

              <div className="space-y-4 max-w-xl">
                <h2 className="text-4xl font-bold tracking-tight">
                  Exklusiver Zugang
                </h2>
                <p className="text-xl text-muted-foreground leading-relaxed">
                  Wir rollen {BRAND_NAME} schrittweise aus, um die beste Erfahrung für alle zu gewährleisten.
                  Sichern Sie sich Ihren Platz auf der Warteliste.
                </p>
              </div>

              <div className="w-full flex justify-center pt-4">
                <WaitlistButton />
              </div>

              <p className="text-sm text-muted-foreground/60">
                Limitierte Plätze verfügbar • Unverbindliche Anmeldung
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    );
  }

  if (isLoadingPlans) {
    return (
      <>
        <section className="py-16 px-4" data-testid="pricing-skeleton">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-12">
              <h2 className="text-3xl font-bold mb-4">Einfache, transparente Preise</h2>
              <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
                Wählen Sie den perfekten Plan für Ihre Bedürfnisse. Jederzeit erweiter- oder herabstufbar.
              </p>
            </div>

            <div className="flex justify-center mb-12">
              <Skeleton className="h-10 w-64 rounded-full" />
            </div>

            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {[0, 1, 2].map((i) => (
                <Card
                  key={i}
                  className={`relative flex flex-col rounded-[2.5rem] ${i === 1 ? "border-primary shadow-lg scale-105" : "border-border"
                    }`}
                >
                  {i === 1 && (
                    <Badge className="absolute -top-3 left-1/2 transform -translate-x-1/2">Am beliebtesten</Badge>
                  )}

                  <CardHeader className="text-center pb-8">
                    <Skeleton className="h-8 w-32 mx-auto mb-4" />
                    <div className="mt-4 flex justify-center items-baseline gap-1">
                      <Skeleton className="h-10 w-24" />
                      <Skeleton className="h-4 w-12" />
                    </div>
                    <Skeleton className="h-4 w-48 mx-auto mt-4" />
                  </CardHeader>

                  <CardContent className="grow">
                    <div className="space-y-3">
                      {[1, 2, 3, 4].map((j) => (
                        <div key={j} className="flex items-center gap-3">
                          <Skeleton className="h-4 w-4 rounded-full" />
                          <Skeleton className="h-4 w-full" />
                        </div>
                      ))}
                    </div>
                  </CardContent>

                  <CardFooter className="mt-auto py-6">
                    <Skeleton className="h-12 w-full rounded-xl" />
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        </section>
        <FAQ />
      </>
    );
  }

  return (
    <>
      <section className="py-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Einfache, transparente Preise</h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Wählen Sie den perfekten Plan für Ihre Bedürfnisse. Jederzeit erweiter- oder herabstufbar.
            </p>
          </div>

          {error ? (
            <div className="max-w-md mx-auto text-center py-8">
              <Card className="border-destructive/20 bg-card/50 backdrop-blur-xs shadow-xl rounded-[2.5rem] p-8 sm:p-10">
                <CardContent className="flex flex-col items-center text-center space-y-6 p-0">
                  <div className="rounded-full bg-destructive/10 p-4 ring-1 ring-destructive/20 text-destructive">
                    <WifiOff className="w-10 h-10" />
                  </div>

                  <div className="space-y-2 max-w-sm">
                    <h3 className="text-2xl font-bold tracking-tight">Verbindung fehlgeschlagen</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      Die Preisinformationen konnten derzeit nicht geladen werden. Bitte überprüfen Sie Ihre Netzwerkverbindung oder versuchen Sie es später erneut.
                    </p>
                  </div>

                  <Button
                    onClick={fetchPlans}
                    variant="outline"
                    className="rounded-xl gap-2 mt-2"
                  >
                    <RotateCw className="w-4 h-4" />
                    Erneut versuchen
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : groupedPlans.length === 0 && !isLoadingPlans ? (
            <div className="max-w-md mx-auto text-center py-8">
              <Card className="border-border/60 bg-card/50 backdrop-blur-xs shadow-xl rounded-[2.5rem] p-8 sm:p-10">
                <CardContent className="flex flex-col items-center text-center space-y-6 p-0">
                  <div className="space-y-2 max-w-sm">
                    <h3 className="text-2xl font-bold tracking-tight">Keine Tarife verfügbar</h3>
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      Derzeit sind keine Abonnement-Pläne verfügbar. Bitte schauen Sie zu einem späteren Zeitpunkt wieder vorbei.
                    </p>
                  </div>

                  <Button
                    onClick={fetchPlans}
                    variant="outline"
                    className="rounded-xl gap-2 mt-2"
                  >
                    <RotateCw className="w-4 h-4" />
                    Aktualisieren
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            <>
              <PreviewPhaseNotice />

              <PreviewLimitNoticeBanner
                onGetStarted={handleFreePlanGetStarted}
                isSignedIn={!!userProfile}
              />

              <div className="flex justify-center mb-12">
                <div className="flex items-center gap-1 bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200/30 dark:border-zinc-800/30 p-1 rounded-full relative w-full sm:w-fit max-w-[400px] select-none z-0">
                  <motion.button
                    type="button"
                    layout
                    onClick={() => {
                      if (billingCycle !== "monthly") {
                        trackBillingCycleChanged(billingCycle, "monthly")
                        setBillingCycle("monthly")
                      }
                    }}
                    className={cn(
                      "flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-full h-9 px-6 relative outline-none cursor-pointer text-sm font-medium transition-colors duration-300",
                      billingCycle === "monthly" ? "text-gray-900 dark:text-gray-100 font-semibold" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {billingCycle === "monthly" && (
                      <motion.div
                        layoutId="active-billing-tab-pill"
                        className="absolute inset-0 bg-white dark:bg-zinc-800 shadow-sm border border-zinc-200/10 dark:border-zinc-700/30 rounded-full -z-10"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                    <span>Monatlich</span>
                  </motion.button>
                  <motion.button
                    type="button"
                    layout
                    onClick={() => {
                      if (billingCycle !== "yearly") {
                        trackBillingCycleChanged(billingCycle, "yearly")
                        setBillingCycle("yearly")
                      }
                    }}
                    className={cn(
                      "flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-full h-9 px-6 relative outline-none cursor-pointer text-sm font-medium transition-colors duration-300",
                      billingCycle === "yearly" ? "text-gray-900 dark:text-gray-100 font-semibold" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {billingCycle === "yearly" && (
                      <motion.div
                        layoutId="active-billing-tab-pill"
                        className="absolute inset-0 bg-white dark:bg-zinc-800 shadow-sm border border-zinc-200/10 dark:border-zinc-700/30 rounded-full -z-10"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                    <span>Jährlich (20% Rabatt)</span>
                  </motion.button>
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto items-stretch">
                {groupedPlans.filter(group => group.position !== 0).map((group) => {
                  const planToDisplay = billingCycle === 'monthly' ? group.monthly : group.annually;
                  if (!planToDisplay) return null;

                  const buttonState = getButtonTextAndState(planToDisplay, group.status);
                  const isPreview = group.status === 'preview';

                  return (
                    <Card
                      key={group.productName}
                      data-plan-status={group.status}
                      className={cn(
                        "relative flex flex-col rounded-[2.5rem]",
                        group.popular ? "border-primary shadow-lg scale-105" : "border-border",
                        isPreview && "opacity-60 grayscale"
                      )}
                    >
                      {group.popular && (
                        <Badge className="absolute -top-3 left-1/2 transform -translate-x-1/2">Am beliebtesten</Badge>
                      )}

                      <CardHeader className="text-center pb-8">
                        <CardTitle className="text-xl font-semibold">{group.productName}</CardTitle>
                        <div className="mt-4 flex flex-col items-center">
                          <div className="flex items-end justify-center gap-1">
                            <AnimatedPrice
                              key={billingCycle}
                              value={`${withPreviewPrefix(formatDisplayPrice(planToDisplay.price, planToDisplay.currency, planToDisplay.interval), group.status)} €`}
                              className="text-4xl font-bold"
                            />
                            <span className="mb-1 text-sm text-muted-foreground">
                              /{billingCycle === "monthly" ? "Monat" : "Jahr"}
                            </span>
                          </div>
                          {isPreview && (
                            <p className="mt-1 text-xs text-muted-foreground">Möglicher Preis (Vorschau)</p>
                          )}
                        </div>
                        <CardDescription className="mt-4 text-center text-sm leading-relaxed text-muted-foreground">
                          {group.description || `Unser ${group.productName} Plan.`}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="grow flex flex-col gap-6">
                        <PlanCtaButton
                          {...buttonState}
                          onClick={() => {
                            if (buttonState.disabled) return
                            trackPricingPlanSelected(
                              group.productName,
                              planToDisplay.priceId,
                              billingCycle,
                              planToDisplay.price / 100,
                              planToDisplay.currency
                            )
                            onSelectPlan(planToDisplay.priceId)
                          }}
                          variant={group.popular ? "default" : "outline"}
                        />

                        <ul className="space-y-3">
                          {group.features.map((feature, featureIndex) => (
                            <li key={featureIndex} className="flex items-start gap-3 text-sm">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                                <Check className="h-3.5 w-3.5" />
                              </span>
                              <span>{feature}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {(IS_PREVIEW_PHASE || isTrialEligible) && (
                <div className="text-center mt-12">
                  <p className="text-muted-foreground">{PREVIEW_PHASE_COPY.pricingNote}</p>
                </div>
              )}

              {showComparison && <ComparisonTable
                plans={groupedPlans}
                billingCycle={billingCycle}
                onSelectPlan={onSelectPlan}
                getButtonTextAndState={getButtonTextAndState}
              />}

              {showViewAllButton && (
                <div className="text-center mt-16">
                  <Button
                    size="lg"
                    variant="outline"
                    className="px-12 py-6 text-xl font-semibold group text-foreground hover:bg-muted hover:text-foreground transition-all duration-300 ease-in-out transform hover:scale-105 hover:shadow-lg rounded-full"
                    onClick={() => {
                      trackPricingViewAllClicked()
                      router.push('/preise')
                    }}
                  >
                    <span className="flex items-center gap-2">
                      Alle Preise und Pläne ansehen
                      <SquareArrowOutUpRight className="w-5 h-5 group-hover:scale-110 transition-transform duration-300" />
                    </span>
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <FAQ />
    </>
  );
}
