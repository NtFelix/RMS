import { useState, useEffect } from 'react';
import { User } from '@supabase/supabase-js';
import { createClient } from '@/utils/supabase/client';
import { fetchOrganisationAbo, isAboAktiv } from '@/lib/organisation-abo';
import { getEffectiveApartmentLimit } from '@/lib/utils/subscription';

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

  useEffect(() => {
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

        // Apartment limit from the subscription of the active organisation; without one it is 0
        const abo = await fetchOrganisationAbo(supabase);
        const isTrialing = abo?.stripe_subscription_status === 'trialing';
        let apartmentLimit: number | typeof Infinity = 0;

        if (abo && isAboAktiv(abo.stripe_subscription_status)) {
          if (abo.stripe_price_id) {
            const response = await fetch(`/api/stripe/plans/${abo.stripe_price_id}`);
            if (!response.ok) throw new Error('Failed to fetch plan details');
            const plan = await response.json() as { limit_wohnungen: number | null };
            apartmentLimit = getEffectiveApartmentLimit(plan.limit_wohnungen, isTrialing);
          } else if (isTrialing) {
            apartmentLimit = 5;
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
          limit: prev.limit ?? 0, // never "unlimited" after a failed lookup
          isLoading: false,
          error: error instanceof Error ? error.message : 'Failed to fetch apartment data',
        }));
      }
    };

    fetchApartmentData();
  }, [user, supabase]);

  // Handle Infinity (unlimited) - no progress bar needed
  const progressPercentage = state.limit && state.limit !== Infinity 
    ? Math.min((state.count / state.limit) * 100, 100) 
    : 0;

  return {
    count: state.count,
    limit: state.limit,
    isLoading: state.isLoading,
    error: state.error,
    progressPercentage,
  };
}
