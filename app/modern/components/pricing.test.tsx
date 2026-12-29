import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import Pricing from './pricing';
import { usePostHog, useFeatureFlagEnabled } from 'posthog-js/react';

// Mock dependencies
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

jest.mock('posthog-js/react', () => ({
  usePostHog: jest.fn(),
  useFeatureFlagEnabled: jest.fn(),
}));

jest.mock('./waitlist-button', () => ({
  WaitlistButton: () => <div>WaitlistButton</div>,
}));

jest.mock('./faq', () => ({
  FAQ: () => <div>FAQ</div>,
}));

jest.mock('./preview-limit-notice-banner', () => ({
  PreviewLimitNoticeBanner: () => <div>PreviewLimitNoticeBanner</div>,
}));

jest.mock('@/lib/posthog-logger', () => ({
  posthogLogger: {
    error: jest.fn(),
  },
}));

import { posthogLogger } from '@/lib/posthog-logger';

const mockPlans = [
  {
    id: 'price_1',
    priceId: 'price_1',
    productName: 'Basis',
    price: 1000,
    currency: 'eur',
    interval: 'month',
    features: ['Feature 1', 'Feature 2'],
    position: 1,
  },
  {
    id: 'price_2',
    priceId: 'price_2',
    productName: 'Basis',
    price: 10000,
    currency: 'eur',
    interval: 'year',
    features: ['Feature 1', 'Feature 2'],
    position: 1,
  },
];

describe('Pricing Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (usePostHog as jest.Mock).mockReturnValue({
      capture: jest.fn(),
    });
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(false);
    
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(mockPlans),
      })
    ) as jest.Mock;
  });

  it('renders pricing titles', async () => {
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);
    
    await waitFor(() => {
      expect(screen.getByText('Einfache, transparente Preise')).toBeInTheDocument();
    });
  });

  it('renders heading and FAQ immediately while plans are still loading (SSR)', () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;

    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    expect(screen.getByTestId('pricing-skeleton')).toBeInTheDocument();
    expect(screen.getByText('Einfache, transparente Preise')).toBeInTheDocument();
    expect(screen.getByText('FAQ')).toBeInTheDocument();
  });

  it('renders plan names after loading', async () => {
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);
    
    await waitFor(() => {
      // Find all elements with text 'Basis'. In the new layout, it appears in the card and the comparison table.
      const basisElements = screen.getAllByText('Basis');
      expect(basisElements.length).toBeGreaterThan(0);
    });
  });

  it('renders connection failed container and logs error when fetch fails', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Stripe secret key not configured.' }),
      })
    ) as jest.Mock;

    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    await waitFor(() => {
      expect(screen.getByText('Verbindung fehlgeschlagen')).toBeInTheDocument();
      expect(screen.getByText('Erneut versuchen')).toBeInTheDocument();
      expect(posthogLogger.error).toHaveBeenCalledWith(
        'Pricing plans could not be loaded on frontend',
        expect.objectContaining({
          component: 'Pricing',
          error: 'Stripe secret key not configured.',
        })
      );
    });
  });

  it('renders empty plans state when no plans are available', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      })
    ) as jest.Mock;

    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    await waitFor(() => {
      expect(screen.getByText('Keine Tarife verfügbar')).toBeInTheDocument();
      expect(screen.getByText('Aktualisieren')).toBeInTheDocument();
    });
  });
});

describe('Pricing Component: plan status (Stripe metadata `status`)', () => {
  const planWithStatus = (status: string | undefined, productName = 'Basis', position = 1) => [
    {
      id: `price_${productName}_m`,
      priceId: `price_${productName}_m`,
      productName,
      price: 1000,
      currency: 'eur',
      interval: 'month',
      features: ['Feature 1'],
      position,
      ...(status ? { status } : {}),
    },
    {
      id: `price_${productName}_y`,
      priceId: `price_${productName}_y`,
      productName,
      price: 9600,
      currency: 'eur',
      interval: 'year',
      features: ['Feature 1'],
      position,
      ...(status ? { status } : {}),
    },
  ];

  const mockFetchWith = (plans: unknown[]) => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve(plans) })
    ) as jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (usePostHog as jest.Mock).mockReturnValue({ capture: jest.fn() });
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(false);
  });

  it('keeps plans without a status buyable (backwards compatible)', async () => {
    mockFetchWith(planWithStatus(undefined));
    const onSelectPlan = jest.fn();
    render(<Pricing onSelectPlan={onSelectPlan} userProfile={null} />);

    const buttons = await screen.findAllByRole('button', { name: 'Kostenlos testen' });
    expect(buttons[0]).toBeEnabled();
    fireEvent.click(buttons[0]);
    expect(onSelectPlan).toHaveBeenCalledWith('price_Basis_m');
  });

  it('shows preview plans as a greyed-out preview that cannot be selected', async () => {
    mockFetchWith(planWithStatus('preview'));
    const onSelectPlan = jest.fn();
    const { container } = render(<Pricing onSelectPlan={onSelectPlan} userProfile={null} />);

    const buttons = await screen.findAllByRole('button', { name: 'Bald verfügbar' });
    // card button + comparison table button
    expect(buttons.length).toBeGreaterThanOrEqual(1);
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    });
    expect(onSelectPlan).not.toHaveBeenCalled();

    expect(screen.queryByRole('button', { name: 'Kostenlos testen' })).not.toBeInTheDocument();
    expect(screen.getByText('Möglicher Preis (Vorschau)')).toBeInTheDocument();
    expect(container.querySelector('[data-plan-status="preview"]')).toHaveClass('grayscale');
    // price is marked as possible price
    expect(container.textContent).toContain('~\u00A010,00');
  });

  it('shows paused plans as visible with new sign-ups paused and no preview price marker', async () => {
    mockFetchWith(planWithStatus('paused'));
    const onSelectPlan = jest.fn();
    const { container } = render(<Pricing onSelectPlan={onSelectPlan} userProfile={null} />);

    const buttons = await screen.findAllByRole('button', { name: 'Neuanmeldungen pausiert' });
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    });
    expect(onSelectPlan).not.toHaveBeenCalled();
    expect(screen.queryByText('Möglicher Preis (Vorschau)')).not.toBeInTheDocument();
    expect(container.textContent).not.toContain('~\u00A010,00');
  });

  it('applies the status in the comparison table too (button and ~ price)', async () => {
    const withFeatures = planWithStatus('preview').map((plan) => ({ ...plan, metadata: { feat_units: 'Bis zu 5' } }));
    mockFetchWith(withFeatures);
    const onSelectPlan = jest.fn();
    render(<Pricing onSelectPlan={onSelectPlan} userProfile={null} />);

    await screen.findByText('Funktionen im Vergleich');
    // one button in the card, one in the comparison table
    const buttons = screen.getAllByRole('button', { name: 'Bald verfügbar' });
    expect(buttons).toHaveLength(2);
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    });
    expect(onSelectPlan).not.toHaveBeenCalled();

    // table price row also shows the possible-price marker (card + table = 2x)
    const marked = document.body.textContent?.match(/~\u00A010,00/g) ?? [];
    expect(marked).toHaveLength(2);
  });

  it('treats an unknown status value like paused', async () => {
    mockFetchWith(planWithStatus('actve'));
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    const buttons = await screen.findAllByRole('button', { name: 'Neuanmeldungen pausiert' });
    buttons.forEach((button) => expect(button).toBeDisabled());
  });

  it('hides inactive plans completely (card and comparison table) while other plans stay', async () => {
    const withFeatures = (plans: ReturnType<typeof planWithStatus>) =>
      plans.map((plan) => ({ ...plan, metadata: { feat_units: 'Bis zu 5' } }));
    mockFetchWith([
      ...withFeatures(planWithStatus('active', 'Basis', 1)),
      ...withFeatures(planWithStatus('inactive', 'Aufsteigend', 2)),
    ]);
    const { container } = render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    await screen.findByText('Funktionen im Vergleich');
    expect(screen.queryByText('Aufsteigend')).not.toBeInTheDocument();
    expect(container.querySelector('[data-plan-status="inactive"]')).toBeNull();
    // Basis: card + comparison table column
    expect(screen.getAllByText('Basis').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Kostenlos testen' })).toHaveLength(2);
  });

  it('shows the empty state when every plan is inactive', async () => {
    mockFetchWith(planWithStatus('inactive'));
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    expect(await screen.findByText('Keine Tarife verfügbar')).toBeInTheDocument();
  });

  it('mixes statuses per product: only active plans stay buyable', async () => {
    mockFetchWith([
      ...planWithStatus('active', 'Basis', 1),
      ...planWithStatus('preview', 'Aufsteigend', 2),
    ]);
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    const enabled = await screen.findAllByRole('button', { name: 'Kostenlos testen' });
    const preview = await screen.findAllByRole('button', { name: 'Bald verfügbar' });
    enabled.forEach((button) => expect(button).toBeEnabled());
    preview.forEach((button) => expect(button).toBeDisabled());
  });

  it('keeps "Abonnement verwalten" for the current plan of a subscriber even if it was paused', async () => {
    mockFetchWith(planWithStatus('paused'));
    const onSelectPlan = jest.fn();
    render(
      <Pricing
        onSelectPlan={onSelectPlan}
        userProfile={{ stripe_subscription_status: 'active', stripe_price_id: 'price_Basis_m' } as never}
      />
    );

    const manage = await screen.findAllByRole('button', { name: 'Abonnement verwalten' });
    expect(manage[0]).toBeEnabled();
    fireEvent.click(manage[0]);
    expect(onSelectPlan).toHaveBeenCalledWith('price_Basis_m');
  });
});

describe('Pricing Component: Vorschau-Phase copy', () => {
  const freePlan = {
    id: 'price_free',
    priceId: 'price_free',
    productName: 'Einsteiger',
    price: 0,
    currency: 'eur',
    interval: 'month',
    features: [],
    position: 0,
    feat_units: undefined,
    metadata: { feat_units: 'Bis zu 25' },
  };
  const paidMonthly = {
    id: 'price_basis_m',
    priceId: 'price_basis_m',
    productName: 'Basis',
    price: 1000,
    currency: 'eur',
    interval: 'month',
    features: [],
    position: 1,
    status: 'preview',
    metadata: { feat_units: 'Bis zu 50' },
  };
  const paidYearly = { ...paidMonthly, id: 'price_basis_y', priceId: 'price_basis_y', price: 9600, interval: 'year' };

  beforeEach(() => {
    jest.clearAllMocks();
    (usePostHog as jest.Mock).mockReturnValue({ capture: jest.fn() });
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(false);
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([freePlan, paidMonthly, paidYearly]) })
    ) as jest.Mock;
  });

  it('shows the preview-phase notice above the plans', async () => {
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    const note = await screen.findByRole('note');
    expect(note).toHaveTextContent(
      'Vorschau-Phase: Aktuell ist ausschließlich der kostenlose Tarif (bis zu 25 Wohnungen) nutzbar. Kostenpflichtige Tarife sind nicht buchbar.'
    );
  });

  it('shows no second container when the gift banner flag is on', async () => {
    // only the gift banner flag is on (the waitlist flag stays off)
    (useFeatureFlagEnabled as jest.Mock).mockImplementation(
      (flag: string) => flag === 'pricing-page-preview-limit-notice'
    );
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    await screen.findByText('PreviewLimitNoticeBanner');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('replaces the 14-day trial hint with the preview-phase hint', async () => {
    render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    expect(
      await screen.findByText('Aktuell kostenlose Vorschau-Phase – keine Zahlungsmethode erforderlich.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/14-tägige/)).not.toBeInTheDocument();
  });

  it('labels the free plan "Kostenlos nutzen" and keeps it when switching to yearly', async () => {
    const { container } = render(<Pricing onSelectPlan={jest.fn()} userProfile={null} />);

    const monthly = await screen.findAllByRole('button', { name: 'Kostenlos nutzen' });
    expect(monthly).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Jährlich/ }));

    // free plan has no yearly price, but stays visible with button and 0,00 €
    const yearly = await screen.findAllByRole('button', { name: 'Kostenlos nutzen' });
    expect(yearly).toHaveLength(1);
    expect(yearly[0]).toBeEnabled();
    // AnimatedPrice splits the price into one span per character, so check the text content
    expect(container.textContent).toContain('0,00');
    expect(screen.queryByRole('button', { name: 'Kostenlos testen' })).not.toBeInTheDocument();
  });

  it('uses "Kostenlos nutzen" for the free plan of a signed-in user without subscription history', async () => {
    render(<Pricing onSelectPlan={jest.fn()} userProfile={{ stripe_price_id: 'price_old' } as never} />);

    expect(await screen.findAllByRole('button', { name: 'Kostenlos nutzen' })).toHaveLength(1);
  });
});

