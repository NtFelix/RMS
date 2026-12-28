import React from 'react';
import { render, screen } from '@testing-library/react';
import SubscriptionSection from '@/components/settings/subscription-section';
import { getUserProfileForSettings, createSetupIntent } from '@/app/user-profile-actions';

jest.mock('@/app/user-profile-actions', () => ({
  getUserProfileForSettings: jest.fn(),
  createSetupIntent: jest.fn(),
}));

jest.mock('@/components/common/subscription-payment-methods', () => ({
  __esModule: true,
  default: () => <div data-testid="payment-methods" />,
}));

jest.mock('@/components/common/subscription-payment-history', () => ({
  __esModule: true,
  default: () => <div data-testid="payment-history" />,
}));

jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: jest.fn() }),
}));

const GB = 1024 ** 3;

const basePlan = {
  priceId: 'price_1',
  name: 'Pro',
  price: 1000,
  currency: 'eur',
  features: [],
  limit_wohnungen: 10,
};

function mockProfile(overrides: Record<string, unknown> = {}) {
  (getUserProfileForSettings as jest.Mock).mockResolvedValue({
    id: 'user-1',
    email: 'test@example.com',
    darf_ansehen: true,
    darf_verwalten: true,
    stripe_subscription_status: 'active',
    hasActiveSubscription: true,
    currentWohnungenCount: 2,
    storage: { usedBytes: 0.5 * GB, documentCount: 1234 },
    storageLimit: GB,
    activePlan: basePlan,
    ...overrides,
  });
}

describe('SubscriptionSection storage usage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests the storage statistics together with the profile', async () => {
    mockProfile();
    render(<SubscriptionSection />);

    await screen.findByTestId('storage-usage');
    expect(getUserProfileForSettings).toHaveBeenCalledWith({ includeStorage: true });
  });

  it('shows used storage, limit, percentage and document count', async () => {
    mockProfile();
    render(<SubscriptionSection />);

    const section = await screen.findByTestId('storage-usage');
    expect(section).toHaveTextContent('512.00 MB');
    expect(section).toHaveTextContent('/ 1.00 GB');
    expect(section).toHaveTextContent('50%');
    expect(section).toHaveTextContent('Dokumente (inkl. Papierkorb)');
    expect(section).toHaveTextContent('1.234');
    expect(screen.getByRole('progressbar', { name: 'Speicherauslastung' })).toHaveAttribute('aria-valuenow', '50');
    expect(section).not.toHaveTextContent('fast voll');
  });

  it.each([
    ['almost full', 0.9 * GB, /Ihr Speicher ist fast voll/],
    ['at the limit', GB, /Ihr Speicherlimit ist erreicht/],
  ])('shows a warning when the storage is %s', async (_label, usedBytes, message) => {
    mockProfile({ storage: { usedBytes, documentCount: 1 } });
    render(<SubscriptionSection />);

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('shows that storage is not included without an active plan', async () => {
    mockProfile({
      activePlan: null,
      hasActiveSubscription: false,
      stripe_subscription_status: 'inactive',
      storage: { usedBytes: 3 * GB, documentCount: 7 },
      storageLimit: 0,
    });
    render(<SubscriptionSection />);

    const section = await screen.findByTestId('storage-usage');
    expect(screen.getByText('Nicht verfügbar')).toBeInTheDocument();
    expect(section).toHaveTextContent('kein Dokumentenspeicher zur Verfügung');
    expect(section).toHaveTextContent('3.00 GB belegt');
    expect(section).not.toHaveTextContent('nicht enthalten');
    expect(screen.queryByRole('progressbar', { name: 'Speicherauslastung' })).not.toBeInTheDocument();
  });

  it('does not claim that storage is missing from the plan when the plan lookup failed', async () => {
    mockProfile({
      activePlan: null,
      hasActiveSubscription: false,
      stripe_subscription_status: 'active',
      storageLimit: undefined,
    });
    render(<SubscriptionSection />);

    const section = await screen.findByTestId('storage-usage');
    expect(section).toHaveTextContent('512.00 MB');
    expect(section).not.toHaveTextContent('Nicht verfügbar');
    expect(section).not.toHaveTextContent('nicht enthalten');
  });

  it('does not show 100% before the limit is reached', async () => {
    mockProfile({ storage: { usedBytes: 0.996 * GB, documentCount: 1 } });
    render(<SubscriptionSection />);

    await screen.findByTestId('storage-usage');
    expect(screen.getByRole('progressbar', { name: 'Speicherauslastung' })).toHaveAttribute('aria-valuenow', '99');
  });

  it('shows usage without a progress bar for unlimited plans', async () => {
    mockProfile({ activePlan: { ...basePlan, limit_wohnungen: null }, storageLimit: null });
    render(<SubscriptionSection />);

    const section = await screen.findByTestId('storage-usage');
    expect(section).toHaveTextContent('512.00 MB');
    expect(screen.queryByRole('progressbar', { name: 'Speicherauslastung' })).not.toBeInTheDocument();
  });

  it('does not present missing statistics as 0 B', async () => {
    mockProfile({ storage: undefined });
    render(<SubscriptionSection />);

    const section = await screen.findByTestId('storage-usage');
    expect(section).toHaveTextContent('konnte nicht geladen werden');
    expect(section).not.toHaveTextContent('0 B');
  });
});

describe('SubscriptionSection Rechte', () => {
  const PORTAL = 'Abonnement verwalten (Stripe Portal)';

  beforeEach(() => jest.clearAllMocks());

  it('shows the owner the portal button', async () => {
    mockProfile({ stripe_customer_id: 'cus_test' });
    (createSetupIntent as jest.Mock).mockResolvedValue({ clientSecret: 'seti_test' });
    render(<SubscriptionSection />);

    expect(await screen.findByRole('button', { name: PORTAL })).toBeInTheDocument();
  });

  it('lets an administrator view but not manage', async () => {
    mockProfile({ stripe_customer_id: 'cus_test', darf_verwalten: false });
    render(<SubscriptionSection />);

    expect(await screen.findByTestId('payment-history')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: PORTAL })).not.toBeInTheDocument();
    expect(createSetupIntent).not.toHaveBeenCalled();
  });

  it('shows nothing without the billing right', async () => {
    mockProfile({ darf_ansehen: false, darf_verwalten: false });
    render(<SubscriptionSection />);

    expect(await screen.findByText(/keine Berechtigung/)).toBeInTheDocument();
    expect(screen.queryByTestId('payment-history')).not.toBeInTheDocument();
  });
});

describe('SubscriptionSection cancellation notice', () => {
  it.each([
    [true, 'Ihr Abonnement endet am 27.1.2027. Sie können es jederzeit über das Kundenportal reaktivieren.'],
    [false, 'Ihr Abonnement endet am 27.1.2027. Der Inhaber der Organisation kann es reaktivieren.'],
  ])('separates the end date from the next sentence (darf_verwalten: %s)', async (darf_verwalten, notice) => {
    mockProfile({
      darf_verwalten,
      stripe_cancel_at_period_end: true,
      stripe_current_period_end: '2027-01-27T12:00:00.000Z',
    });
    render(<SubscriptionSection />);

    expect(await screen.findByText(/Ihr Abonnement endet am/)).toHaveTextContent(notice);
  });
});
