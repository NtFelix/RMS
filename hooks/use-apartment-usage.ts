import { useState, useEffect } from 'react';
import { User } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/client';
import { StripePlan } from '@/types/stripe';

export interface ApartmentUsage {
  count: number;
  limit: number | typeof Infinity | null;
  isLoading: boolean;
  error: string | null;
  progressPercentage: number;
}

export function useApartmentUsage(user: User | null, initialData?: Partial<ApartmentUsage>) {
  const [state, setState] = useState<{
    count: number;
    limit: number | typeof Infinity | null;
    isLoading: boolean;
    error: string | null;
  }>({
    count: initialData?.count || 0,
    limit: initialData?.limit !== undefined ? initialData.limit : null,
    isLoading: initialData ? false : true,
    error: null,
  });

  const supabase = createClient();
  // Server data given (the sidebar gets count and limit from getSidebarUserData): no second count, profile and plan
  // request from the browser. The server value is also the one the limit checks use (getEffectiveApartmentLimit).
  const hasInitialData = initialData !== undefined;

  useEffect(() => {
    if (hasInitialData) return;
    if (!user) {
      setState(prev => ({ ...prev, isLoading: false }));
      return;
    }

    const fetchApartmentData = async () => {
      try {
        setState(prev => ({ ...prev, isLoading: true }));

        // Fetch apartment count
        const { count, error: countError } = await supabase
          .from('Wohnungen')
          .select('*', { count: 'exact', head: true });

        if (countError) throw countError;

        // Fetch apartment limit from profile and plan details
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('stripe_subscription_status, stripe_price_id')
          .eq('id', user.id)
          .single();

        if (profileError) throw profileError;

        let apartmentLimit: number | null = null;

        if (profile && profile.stripe_subscription_status === 'active' && profile.stripe_price_id) {
            try {
              const response = await fetch('/api/stripe/plans');
              if (response.ok) {
                const plans = await response.json() as StripePlan[];
                const currentPlan = plans.find(plan => plan.priceId === profile.stripe_price_id);
                
                if (currentPlan && typeof currentPlan.limit_wohnungen === 'number' && currentPlan.limit_wohnungen > 0) {
                  apartmentLimit = currentPlan.limit_wohnungen;
                }
              }
            } catch (error) {
              console.error("Error fetching plan details:", error);
              // Don't throw here, just use the default unlimited state
            }
          }

        setState({
          count: count || 0,
          limit: apartmentLimit,
          isLoading: false,
          error: null,
        });
      } catch (error) {
        console.error('Error fetching apartment data:', error);
        setState(prev => ({
          ...prev,
          isLoading: false,
          error: error instanceof Error ? error.message : 'Failed to fetch apartment data',
        }));
      }
    };

    fetchApartmentData();
  }, [user, supabase, hasInitialData]);

  // With server data, follow it directly: a new server render (router.refresh after adding an apartment) updates it
  const current = hasInitialData
    ? {
        count: initialData?.count || 0,
        limit: initialData?.limit !== undefined ? initialData.limit : null,
        isLoading: false,
        error: null,
      }
    : state;

  // Handle Infinity (unlimited) - no progress bar needed
  const progressPercentage = current.limit && current.limit !== Infinity 
    ? Math.min((current.count / current.limit) * 100, 100) 
    : 0;

  return {
    count: current.count,
    limit: current.limit,
    isLoading: current.isLoading,
    error: current.error,
    progressPercentage,
  };
}
