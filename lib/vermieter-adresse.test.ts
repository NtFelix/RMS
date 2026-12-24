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

  it('reports an error after three failed attempts', async () => {
    fetchMock.mockResolvedValue(antwort(500));
    expect(await lade()).toEqual({ status: 'fehler' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
