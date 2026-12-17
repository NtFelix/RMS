import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { PreviewLimitNoticeBanner } from './preview-limit-notice-banner';

const push = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: jest.fn(),
}));

describe('PreviewLimitNoticeBanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing while the feature flag is off', () => {
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(false);
    const { container } = render(<PreviewLimitNoticeBanner />);

    expect(container).toBeEmptyDOMElement();
  });

  it('explains the free plan and that paid plans are not bookable yet', async () => {
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(true);
    render(<PreviewLimitNoticeBanner />);

    expect(await screen.findByText('Vorschau-Bonus: 25 Wohnungen kostenlos')).toBeInTheDocument();
    expect(screen.getByText(/ausschließlich der kostenlose Tarif nutzbar/)).toBeInTheDocument();
    expect(screen.getByText(/Kostenpflichtige Tarife sind noch nicht buchbar/)).toBeInTheDocument();
    expect(screen.getByText(/Eine Zahlungsmethode ist nicht erforderlich/)).toBeInTheDocument();
  });

  it('sends guests to the registration and calls onGetStarted for signed-in users', async () => {
    (useFeatureFlagEnabled as jest.Mock).mockReturnValue(true);
    const onGetStarted = jest.fn();
    const user = userEvent.setup();

    const { rerender } = render(<PreviewLimitNoticeBanner onGetStarted={onGetStarted} />);
    await user.click(await screen.findByRole('button', { name: /Jetzt starten/ }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(onGetStarted).not.toHaveBeenCalled();

    rerender(<PreviewLimitNoticeBanner onGetStarted={onGetStarted} isSignedIn />);
    await user.click(screen.getByRole('button', { name: /Jetzt starten/ }));
    expect(onGetStarted).toHaveBeenCalledTimes(1);
  });
});
