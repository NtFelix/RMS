/**
 * @jest-environment node
 */

/**
 * Rechte der Stripe-Routen am Abo der Organisation: Portal nur mit darf_verwalten, Rechnungen und
 * Zahlungsmethoden nur mit darf_ansehen. Die Kunden-ID stammt immer aus der Datenbank. Ids sind synthetisch.
 */

import { POST as openPortal } from './customer-portal/route';
import { GET as listInvoices } from './invoices/route';
import { GET as listPaymentMethods } from './payment-methods/route';

const mockPortalCreate = jest.fn();
const mockInvoiceList = jest.fn();
const mockPaymentMethodList = jest.fn();
const mockRpc = jest.fn();
const mockKennungen = jest.fn();

jest.mock('stripe', () =>
  Object.assign(
    jest.fn().mockImplementation(() => ({
      billingPortal: { sessions: { create: mockPortalCreate } },
      invoices: { list: mockInvoiceList },
      paymentMethods: { list: mockPaymentMethodList },
    })),
    { errors: { StripeError: class StripeError extends Error {} } }
  )
);

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    rpc: mockRpc,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockKennungen }) }) }),
  }),
}));

const rechte = (darf_ansehen: boolean, darf_verwalten: boolean) =>
  mockRpc.mockResolvedValue({ data: [{ organisation_id: 'org-1', darf_ansehen, darf_verwalten }], error: null });

const portalRequest = () =>
  ({ json: async () => ({ stripeCustomerId: 'cus_fremd' }) }) as unknown as Request;
const invoiceRequest = () => ({ url: 'http://localhost:3000/api/stripe/invoices' }) as unknown as Request;

describe('Stripe-Routen: Rechte am Abo der Organisation', () => {
  const originalKey = process.env.STRIPE_SECRET_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
    mockKennungen.mockResolvedValue({ data: { stripe_customer_id: 'cus_org', stripe_subscription_id: 'sub_org' }, error: null });
    mockPortalCreate.mockResolvedValue({ url: 'https://portal.example.test' });
    mockInvoiceList.mockResolvedValue({ data: [], has_more: false });
    mockPaymentMethodList.mockResolvedValue({ data: [] });
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
  });

  it('opens the portal for the owner with the customer of the organisation, not of the request', async () => {
    rechte(true, true);

    expect((await openPortal(portalRequest())).status).toBe(200);
    expect(mockPortalCreate).toHaveBeenCalledWith(expect.objectContaining({ customer: 'cus_org' }));
  });

  it('lets an administrator view invoices and payment methods but not open the portal', async () => {
    rechte(true, false);

    expect((await openPortal(portalRequest())).status).toBe(403);
    expect((await listInvoices(invoiceRequest())).status).toBe(200);
    expect((await listPaymentMethods()).status).toBe(200);
    expect(mockPortalCreate).not.toHaveBeenCalled();
  });

  it('answers an employee with 403 everywhere', async () => {
    rechte(false, false);

    expect((await openPortal(portalRequest())).status).toBe(403);
    expect((await listInvoices(invoiceRequest())).status).toBe(403);
    expect((await listPaymentMethods()).status).toBe(403);
    expect(mockPortalCreate).not.toHaveBeenCalled();
    expect(mockInvoiceList).not.toHaveBeenCalled();
    expect(mockPaymentMethodList).not.toHaveBeenCalled();
  });

  it('calls Stripe for nothing when the rights cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRpc.mockResolvedValue({ data: null, error: { message: 'timeout' } });

    expect((await openPortal(portalRequest())).status).toBe(500);
    expect((await listInvoices(invoiceRequest())).status).toBe(500);
    expect((await listPaymentMethods()).status).toBe(500);
    expect(mockPortalCreate).not.toHaveBeenCalled();
    expect(mockInvoiceList).not.toHaveBeenCalled();
  });
});
