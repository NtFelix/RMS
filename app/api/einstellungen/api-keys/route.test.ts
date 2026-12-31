/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { POST } from './route';
import { GET as FREIGABE_GRENZE } from './[id]/freigabe-grenze/route';
import { POST as GENEHMIGEN } from './[id]/genehmigen/route';

/**
 * R2: Das Modul "kautionen" darf API-Schlüsseln nie zugewiesen werden. Die Oberfläche führt das Modul nicht in
 * ihrer Auswahl, die Routen validierten Modulschlüssel bisher aber nicht. Diese Tests sichern die serverseitige
 * Ablehnung ab (Anfrage und Genehmigung), bevor ein RPC aufgerufen oder ein Schlüssel erzeugt wird.
 */

const mockRpc = jest.fn();
const mockGetUser = jest.fn();

jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(() =>
    Promise.resolve({ auth: { getUser: mockGetUser }, rpc: mockRpc })
  ),
}));

const mockGenerateApiKeySecret = jest.fn(() => ({
  plaintext: 'fake-plaintext-for-test',
  key_hash: 'fake-hash',
  key_prefix: 'fake-prefix',
}));

jest.mock('@/lib/api-keys', () => ({
  generateApiKeySecret: (...args: unknown[]) => (mockGenerateApiKeySecret as (...a: unknown[]) => unknown)(...args),
}));

function createRequest(url: string, body: unknown): NextRequest {
  const req = new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  req.json = async () => body;
  return req;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
});

describe('POST /api/einstellungen/api-keys (Schlüssel beantragen)', () => {
  const url = 'http://localhost/api/einstellungen/api-keys';

  it('lehnt eine Anfrage mit dem Modul "kautionen" ab (400), ohne den RPC aufzurufen', async () => {
    const res = await POST(
      createRequest(url, {
        name: 'Test-Schlüssel',
        angefragte_berechtigungen: { module: { mieter: { ansehen: true }, kautionen: { ansehen: true } }, haeuser: null },
      })
    );

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain('Kautionen');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('lehnt das Modul auch mit Aktionsliste (Array) und bei abweichender Schreibweise ab', async () => {
    const res = await POST(
      createRequest(url, {
        name: 'Test-Schlüssel',
        angefragte_berechtigungen: { module: { KAUTIONEN: ['ansehen'] } },
      })
    );

    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('beantragt einen Schlüssel ohne "kautionen" unverändert weiterhin', async () => {
    mockRpc.mockResolvedValueOnce({ data: 'key-1', error: null });
    const angefragte = { module: { mieter: { ansehen: true } }, haeuser: null };

    const res = await POST(createRequest(url, { name: 'Test-Schlüssel', angefragte_berechtigungen: angefragte }));

    expect(res.status).toBe(201);
    expect(mockRpc).toHaveBeenCalledWith(
      'api_key_anfragen',
      expect.objectContaining({ p_name: 'Test-Schlüssel', p_angefragte_berechtigungen: angefragte })
    );
  });

  it('beantragt einen Schlüssel ohne Berechtigungsangabe weiterhin', async () => {
    mockRpc.mockResolvedValueOnce({ data: 'key-2', error: null });

    const res = await POST(createRequest(url, { name: 'Test-Schlüssel' }));

    expect(res.status).toBe(201);
    expect(mockRpc).toHaveBeenCalledWith(
      'api_key_anfragen',
      expect.objectContaining({ p_angefragte_berechtigungen: null })
    );
  });
});

describe('POST /api/einstellungen/api-keys mit direkt_freigeben', () => {
  const url = 'http://localhost/api/einstellungen/api-keys';
  const angefragte = { module: { mieter: { ansehen: true } }, haeuser: null };
  const body = { name: 'Test-Schlüssel', angefragte_berechtigungen: angefragte, direkt_freigeben: true };

  it('beantragt und genehmigt mit denselben Rechten und liefert den Klartext', async () => {
    mockRpc.mockResolvedValueOnce({ data: 'key-1', error: null }).mockResolvedValueOnce({ data: {}, error: null });

    const res = await POST(createRequest(url, body));

    expect(res.status).toBe(201);
    expect(mockRpc.mock.calls.map(([name]) => name)).toEqual(['api_key_anfragen', 'api_key_genehmigen']);
    expect(mockRpc).toHaveBeenLastCalledWith(
      'api_key_genehmigen',
      expect.objectContaining({ p_key_id: 'key-1', p_berechtigungen: angefragte })
    );
    expect(await res.json()).toMatchObject({ freigegeben: true, plaintext: 'fake-plaintext-for-test' });
  });

  it('gibt keinen Klartext heraus, wenn die Datenbank die Freigabe ablehnt', async () => {
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    mockRpc
      .mockResolvedValueOnce({ data: 'key-1', error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Keine Berechtigung' } });

    const res = await POST(createRequest(url, body));
    const json = await res.json();

    expect(json).toMatchObject({ id: 'key-1', freigegeben: false, error: 'Keine Berechtigung' });
    expect(json).not.toHaveProperty('plaintext');
  });

  it('lehnt "kautionen" auch auf diesem Weg ab, ohne einen Schlüssel zu erzeugen', async () => {
    const res = await POST(
      createRequest(url, { ...body, angefragte_berechtigungen: { module: { kautionen: { ansehen: true } } } })
    );

    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockGenerateApiKeySecret).not.toHaveBeenCalled();
  });
});

describe('POST /api/einstellungen/api-keys/[id]/genehmigen (Schlüssel genehmigen)', () => {
  const url = 'http://localhost/api/einstellungen/api-keys/key-1/genehmigen';
  const params = Promise.resolve({ id: 'key-1' });

  it('lehnt eine Genehmigung mit dem Modul "kautionen" ab (400), ohne Schlüssel zu erzeugen oder den RPC aufzurufen', async () => {
    const res = await GENEHMIGEN(
      createRequest(url, {
        berechtigungen: { module: { mieter: { ansehen: true }, kautionen: { ansehen: true, erstellen: true } }, haeuser: null },
        environment: 'live',
      }),
      { params }
    );

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain('Kautionen');
    expect(mockGenerateApiKeySecret).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('genehmigt einen Schlüssel ohne "kautionen" weiterhin und gibt den Klartext einmalig zurück', async () => {
    mockRpc.mockResolvedValueOnce({ data: { id: 'key-1', status: 'aktiv' }, error: null });
    const berechtigungen = { module: { mieter: { ansehen: true } }, haeuser: null };

    const res = await GENEHMIGEN(createRequest(url, { berechtigungen, environment: 'live' }), { params });

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith(
      'api_key_genehmigen',
      expect.objectContaining({ p_key_id: 'key-1', p_berechtigungen: berechtigungen })
    );
    const json = await res.json();
    expect(json.plaintext).toBe('fake-plaintext-for-test');
  });
});

describe('Antrag bei der Freigabe ergänzen', () => {
  const url = 'http://localhost/api/einstellungen/api-keys/key-1';
  const params = { params: Promise.resolve({ id: 'key-1' }) };
  const berechtigungen = { module: { mieter: { ansehen: true } }, haeuser: null };

  it.each([
    ['true', { erweitern: true }, true],
    ['fehlt', {}, false],
    ['nur wahr-ähnlich', { erweitern: 'false' }, false],
  ])('gibt p_erweitern nur bei ausdrücklichem true weiter (%s)', async (_name, extra, expected) => {
    mockRpc.mockResolvedValueOnce({ data: {}, error: null });
    const res = await GENEHMIGEN(createRequest(`${url}/genehmigen`, { berechtigungen, ...extra }), params);
    expect(res.status).toBe(200);
    const args = mockRpc.mock.calls[0][1];
    if (expected) expect(args.p_erweitern).toBe(true);
    else expect(args).not.toHaveProperty('p_erweitern');
  });

  it('lehnt "kautionen" auch beim Ergänzen ab', async () => {
    const body = { berechtigungen: { module: { kautionen: { ansehen: true } } }, erweitern: true };
    const res = await GENEHMIGEN(createRequest(`${url}/genehmigen`, body), params);
    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('liefert die Obergrenze aus der Datenbank und meldet deren Ablehnung', async () => {
    const grenze = { erweiterbar: true, berechtigungen: { all: true }, haeuser: null };
    mockRpc.mockResolvedValueOnce({ data: grenze, error: null });
    const res = await FREIGABE_GRENZE(new NextRequest(`${url}/freigabe-grenze`), params);
    expect(await res.json()).toEqual(grenze);
    expect(mockRpc).toHaveBeenCalledWith('api_key_freigabe_grenze', { p_key_id: 'key-1' });

    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Keine Berechtigung' } });
    expect((await FREIGABE_GRENZE(new NextRequest(`${url}/freigabe-grenze`), params)).status).toBe(400);
  });

  it('verlangt eine Anmeldung', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    expect((await FREIGABE_GRENZE(new NextRequest(`${url}/freigabe-grenze`), params)).status).toBe(401);
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
