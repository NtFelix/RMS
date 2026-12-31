/**
 * @jest-environment node
 */

/** POST /api/user/setup: die Rechnungsadresse der Organisation schreibt nur der Inhaber. Daten sind synthetisch. */

import type { NextRequest } from 'next/server';
import { POST } from './route';
import { getStripeZugriff } from '@/lib/server/organisation-abo';
import { updateBillingAddress } from '@/app/user-billing-actions';

jest.mock('@/lib/server/organisation-abo', () => ({ getStripeZugriff: jest.fn() }));
jest.mock('@/app/user-billing-actions', () => ({ getBillingAddress: jest.fn(), updateBillingAddress: jest.fn() }));
jest.mock('@/lib/server/route-access', () => ({
  requireAuthenticatedUserForApi: async () => ({
    user: { id: 'user-1' },
    supabase: {
      auth: { updateUser: async () => ({ error: null }) },
      from: () => ({ update: () => ({ eq: async () => ({ error: null }) }) }),
    },
  }),
}));

const request = () =>
  ({
    json: async () => ({
      firstName: 'Erika',
      lastName: 'Muster',
      address: { line1: 'Musterstraße 1', city: 'Musterstadt', postalCode: '12345' },
    }),
  }) as unknown as NextRequest;

describe('POST /api/user/setup Rechnungsadresse', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (updateBillingAddress as jest.Mock).mockResolvedValue({ success: true });
  });

  it('writes the address for the owner to the customer of the organisation', async () => {
    (getStripeZugriff as jest.Mock).mockResolvedValue({ customerId: 'cus_org' });

    expect((await POST(request())).status).toBe(200);
    expect(getStripeZugriff).toHaveBeenCalledWith('verwalten');
    expect(updateBillingAddress).toHaveBeenCalledWith('cus_org', expect.anything());
  });

  it.each([
    ['another member', () => (getStripeZugriff as jest.Mock).mockResolvedValue(null)],
    ['a failed lookup', () => (getStripeZugriff as jest.Mock).mockRejectedValue(new Error('timeout'))],
  ])('completes the setup without writing the address for %s', async (_label, arrange) => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    arrange();

    expect((await POST(request())).status).toBe(200);
    expect(updateBillingAddress).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
