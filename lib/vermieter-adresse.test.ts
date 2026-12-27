import { ladeVermieterAdresse } from './vermieter-adresse';

// Synthetic placeholder data only
const adresse = { line1: 'Musterstraße 1', line2: null, city: 'Musterstadt', postal_code: '12345' };
const antwort = (status: number, body: unknown = {}) => ({ ok: status < 400, status, json: async () => body }) as Response;

describe('ladeVermieterAdresse', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  const lade = async () => {
    const ergebnis = ladeVermieterAdresse();
    await jest.runAllTimersAsync();
    return ergebnis;
  };

  it('returns the address', async () => {
    fetchMock.mockResolvedValue(antwort(200, { customer: { address: adresse } }));
    expect(await lade()).toEqual({ status: 'ok', adresse });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/stripe/customer',
      expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) })
    );
  });

  it.each([
    ['no Stripe customer', antwort(404)],
    ['a customer without an address', antwort(200, { customer: { address: null } })],
  ])('treats %s as a missing address, without a retry', async (_fall, response) => {
    fetchMock.mockResolvedValue(response);
    expect(await lade()).toEqual({ status: 'ok', adresse: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries after an error', async () => {
    fetchMock
      .mockResolvedValueOnce(antwort(500))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(antwort(200, { customer: { address: adresse } }));
    expect(await lade()).toEqual({ status: 'ok', adresse });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([408, 429, 500, 503])('retries transient status %i and reports an error after three attempts', async (status) => {
    fetchMock.mockResolvedValue(antwort(status));
    expect(await lade()).toEqual({ status: 'fehler' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reports a missing permission without retrying', async () => {
    fetchMock.mockResolvedValue(antwort(403));
    expect(await lade()).toEqual({ status: 'keine-berechtigung' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([400, 401])('fails closed without retrying permanent status %i', async (status) => {
    fetchMock.mockResolvedValue(antwort(status));
    expect(await lade()).toEqual({ status: 'fehler' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['null body', null],
    ['empty object', {}],
    ['null customer', { customer: null }],
    ['non-object address', { customer: { address: 'Hausstraße 10' } }],
    ['array address', { customer: { address: ['Hausstraße 10'] } }],
  ])('fails closed on malformed 200 payload: %s', async (_fall, body) => {
    fetchMock.mockResolvedValue(antwort(200, body));
    expect(await lade()).toEqual({ status: 'fehler' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('aborts a stalled request and retries until giving up', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      })
    );
    expect(await lade()).toEqual({ status: 'fehler' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
