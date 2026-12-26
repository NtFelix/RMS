import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { NO_CACHE_HEADERS } from '@/lib/constants/http';

// Create mock supabase client
const mockSupabaseClient: any = {
  auth: {
    getUser: jest.fn()
  },
  from: jest.fn(),
  rpc: jest.fn(),
};

const mockCreateSupabaseServerClient = jest.fn(() => Promise.resolve(mockSupabaseClient));

// Mock the createSupabaseServerClient from server BEFORE any route imports
jest.mock('@/lib/supabase-server', () => ({
  __esModule: true,
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

// Mock resolveUserAndOrg so it doesn't interfere
jest.mock('@/lib/auth-utils', () => ({
  __esModule: true,
  ensureAuth: jest.fn(),
  resolveUserAndOrg: jest.fn(),
}));

const mockCheckPermission = jest.fn<(modul: string, aktion: string) => Promise<string>>();
jest.mock('@/lib/permissions', () => ({
  __esModule: true,
  checkPermission: (modul: string, aktion: string) => mockCheckPermission(modul, aktion),
  checkOrgAdminOrOwner: jest.fn(),
}));

// Now import routes (jest.mock is hoisted so this runs after mock setup)
let GET: any, POST: any;
let GET_BY_ID: any, PUT_BY_ID: any, DELETE_BY_ID: any;

beforeAll(async () => {
  const templateRoutes = await import('../templates/route');
  GET = templateRoutes.GET;
  POST = templateRoutes.POST;

  const templateByIdRoutes = await import('../templates/[id]/route');
  GET_BY_ID = templateByIdRoutes.GET;
  PUT_BY_ID = templateByIdRoutes.PUT;
  DELETE_BY_ID = templateByIdRoutes.DELETE;
});

const validContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Hallo Welt' }],
    },
  ],
};

const validPayload = {
  titel: '  Meine Vorlage  ',
  inhalt: validContent,
  kategorie: 'Mail',
  kontext_anforderungen: ['mieter'],
};

function createJsonRequest(body: unknown, method: string = 'POST'): Request {
  const rawBody = JSON.stringify(body);
  const req = new Request('http://localhost/api/templates', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: rawBody,
  });
  (req as any).json = () => Promise.resolve(JSON.parse(rawBody));
  return req;
}

function createInvalidJsonRequest(method: string = 'POST'): Request {
  const req = new Request('http://localhost/api/templates', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json',
  });
  (req as any).json = () => Promise.reject(new SyntaxError('Unexpected token i in JSON'));
  return req;
}

function expectNoCacheHeaders(response: Response) {
  for (const [key, value] of Object.entries(NO_CACHE_HEADERS)) {
    expect(response.headers.get(key)).toBe(value);
  }
}

describe('/api/templates', () => {
  const mockUser = {
    id: 'user-123',
    email: 'test@example.com'
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckPermission.mockResolvedValue('allowed');
    mockSupabaseClient.auth.getUser.mockResolvedValue({
      data: { user: mockUser },
      error: null
    });
  });

  describe('Modulrecht vorlagen', () => {
    const params = { params: Promise.resolve({ id: 'template-1' }) };
    const aufrufe: [string, string, () => Promise<Response>][] = [
      ['GET Liste', 'ansehen', () => GET()],
      ['GET einzeln', 'ansehen', () => GET_BY_ID(new Request('http://localhost/api/templates/template-1'), params)],
      ['POST', 'erstellen', () => POST(createJsonRequest(validPayload))],
      ['PUT', 'bearbeiten', () => PUT_BY_ID(createJsonRequest(validPayload, 'PUT'), params)],
      ['DELETE', 'loeschen', () => DELETE_BY_ID(new Request('http://localhost/api/templates/template-1'), params)],
    ];

    it.each(aufrufe)('%s verlangt %s und fragt ohne das Recht keine Daten ab', async (_name, aktion, aufruf) => {
      mockCheckPermission.mockImplementation(async (modul, a) => (modul === 'vorlagen' && a === aktion ? 'denied' : 'allowed'));
      const response = await aufruf();
      expect(response.status).toBe(403);
      expect((await response.json()).code).toBe('ACCESS_DENIED');
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
      expect(mockSupabaseClient.rpc).not.toHaveBeenCalled();
      expectNoCacheHeaders(response);
    });

    it('antwortet mit 503, wenn die Prüfung selbst scheitert', async () => {
      mockCheckPermission.mockResolvedValue('error');
      const response = await GET();
      expect(response.status).toBe(503);
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/templates', () => {
    it('should return templates for authenticated user', async () => {
      const mockTemplates = [
        {
          id: '1',
          titel: 'Test Template',
          inhalt: { type: 'doc', content: [] },
          kategorie: 'Mail',
          user_id: 'user-123'
        }
      ];

      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          order: jest.fn(() => ({
            data: mockTemplates,
            error: null
          }))
        }))
      });

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual(mockTemplates);
      expect(mockSupabaseClient.from).toHaveBeenCalledWith('Vorlagen');
      expectNoCacheHeaders(response);
    });

    it('should return 401 for unauthenticated user', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Not authenticated')
      });

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHORIZED');
      expectNoCacheHeaders(response);
    });

    it('should return 403 on PGRST301 error', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          order: jest.fn(() => ({
            data: null,
            error: { code: 'PGRST301', message: 'Forbidden' }
          }))
        }))
      });

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(403);
      expect(data.code).toBe('ACCESS_DENIED');
      expectNoCacheHeaders(response);
    });

    it('should handle database errors', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          order: jest.fn(() => ({
            data: null,
            error: { message: 'Database error' }
          }))
        }))
      });

      const response = await GET();
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.code).toBe('DATABASE_ERROR');
      expect(data.details).toBe('Database error');
      expectNoCacheHeaders(response);
    });
  });

  describe('POST /api/templates', () => {
    it('should create a template with sanitized payload', async () => {
      const createdTemplate = {
        id: 'tpl-1',
        titel: 'Meine Vorlage',
        inhalt: validContent,
        kategorie: 'Mail',
        kontext_anforderungen: ['mieter'],
      };
      const insertMock = jest.fn<any>(() => ({
        select: jest.fn(() => ({
          single: jest.fn(() => ({
            data: createdTemplate,
            error: null,
          })),
        })),
      }));
      mockSupabaseClient.from.mockReturnValue({ insert: insertMock });

      const response = await POST(createJsonRequest(validPayload, 'POST'));
      const data = await response.json();

      expect(response.status).toBe(201);
      expect(data).toEqual(createdTemplate);
      expect(insertMock).toHaveBeenCalledWith({
        titel: 'Meine Vorlage',
        inhalt: validContent,
        kategorie: 'Mail',
        kontext_anforderungen: ['mieter'],
      });
      expectNoCacheHeaders(response);
    });

    it('should return 401 when unauthenticated', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Not authenticated'),
      });

      const response = await POST(createJsonRequest(validPayload, 'POST'));
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHORIZED');
      expectNoCacheHeaders(response);
    });

    it('should return 400 INVALID_JSON on malformed JSON', async () => {
      const response = await POST(createInvalidJsonRequest('POST'));
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('INVALID_JSON');
      expectNoCacheHeaders(response);
    });

    it.each([null, 'string', 42, true, ['array']])(
      'should return 400 INVALID_JSON on non-object JSON body: %p',
      async (body) => {
        const response = await POST(createJsonRequest(body, 'POST'));
        const data = await response.json();

        expect(response.status).toBe(400);
        expect(data.code).toBe('INVALID_JSON');
        expectNoCacheHeaders(response);
      }
    );

    it('should return 400 VALIDATION_ERROR with details array for invalid fields', async () => {
      const response = await POST(
        createJsonRequest(
          {
            titel: '  ab  ',
            inhalt: { type: 'doc', content: [{ type: 'paragraph' }] },
            kategorie: 'Unbekannt',
            kontext_anforderungen: 'not-an-array',
          },
          'POST'
        )
      );
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(data.details)).toBe(true);
      expect(data.details).toEqual(
        expect.arrayContaining([
          'Titel muss mindestens 3 Zeichen lang sein',
          'Inhalt darf nicht leer sein',
          'Ungültige Kategorie',
          'Kontext-Anforderungen müssen ein Array sein',
        ])
      );
      expectNoCacheHeaders(response);
    });

    it('should return 400 VALIDATION_ERROR for non-string titel and kategorie', async () => {
      const response = await POST(
        createJsonRequest(
          {
            titel: 12345,
            inhalt: validContent,
            kategorie: 99,
          },
          'POST'
        )
      );
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(data.details).toEqual(
        expect.arrayContaining([
          'Titel muss ein Text sein',
          'Kategorie muss ein Text sein',
        ])
      );
      expectNoCacheHeaders(response);
    });

    it.each([
      ['PGRST301', 403, 'ACCESS_DENIED'],
      ['23505', 409, 'DUPLICATE_TITLE'],
      ['23514', 400, 'CONSTRAINT_VIOLATION'],
      ['99999', 500, 'DATABASE_ERROR'],
    ])('should map database error %s to %i %s', async (pgCode, expectedStatus, expectedCode) => {
      mockSupabaseClient.from.mockReturnValue({
        insert: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn(() => ({
              data: null,
              error: { code: pgCode, message: `Error ${pgCode}` },
            })),
          })),
        })),
      });

      const response = await POST(createJsonRequest(validPayload, 'POST'));
      const data = await response.json();

      expect(response.status).toBe(expectedStatus);
      expect(data.code).toBe(expectedCode);
      expectNoCacheHeaders(response);
    });
  });

  describe('GET /api/templates/[id]', () => {
    it('should return 400 INVALID_ID before checking auth', async () => {
      const response = await GET_BY_ID(new Request('http://localhost/api/templates/'), {
        params: Promise.resolve({ id: '' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('INVALID_ID');
      expect(mockCreateSupabaseServerClient).not.toHaveBeenCalled();
      expectNoCacheHeaders(response);
    });

    it('should return 401 when unauthenticated', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Not authenticated'),
      });

      const response = await GET_BY_ID(new Request('http://localhost/api/templates/tpl-1'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHORIZED');
      expectNoCacheHeaders(response);
    });

    it('should return template on success', async () => {
      const mockTemplate = { id: 'tpl-1', titel: 'Test', inhalt: validContent, kategorie: 'Mail' };
      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => ({
              data: mockTemplate,
              error: null,
            })),
          })),
        })),
      });

      const response = await GET_BY_ID(new Request('http://localhost/api/templates/tpl-1'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual(mockTemplate);
      expectNoCacheHeaders(response);
    });

    it.each([
      ['PGRST116', 404, 'NOT_FOUND'],
      ['PGRST301', 403, 'ACCESS_DENIED'],
      ['50000', 500, 'DATABASE_ERROR'],
    ])('should map database error %s to %i %s', async (pgCode, expectedStatus, expectedCode) => {
      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => ({
              data: null,
              error: { code: pgCode, message: `Error ${pgCode}` },
            })),
          })),
        })),
      });

      const response = await GET_BY_ID(new Request('http://localhost/api/templates/tpl-1'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(expectedStatus);
      expect(data.code).toBe(expectedCode);
      expectNoCacheHeaders(response);
    });
  });

  describe('PUT /api/templates/[id]', () => {
    it('should return 400 INVALID_ID before checking auth', async () => {
      const response = await PUT_BY_ID(createJsonRequest(validPayload, 'PUT'), {
        params: Promise.resolve({ id: '' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('INVALID_ID');
      expect(mockCreateSupabaseServerClient).not.toHaveBeenCalled();
      expectNoCacheHeaders(response);
    });

    it('should return 401 when unauthenticated', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Not authenticated'),
      });

      const response = await PUT_BY_ID(createJsonRequest(validPayload, 'PUT'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHORIZED');
      expectNoCacheHeaders(response);
    });

    it('should return 400 INVALID_JSON on malformed JSON', async () => {
      const response = await PUT_BY_ID(createInvalidJsonRequest('PUT'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('INVALID_JSON');
      expectNoCacheHeaders(response);
    });

    it('should return 400 VALIDATION_ERROR on invalid payload', async () => {
      const response = await PUT_BY_ID(
        createJsonRequest({ titel: 'ab', inhalt: null, kategorie: 'Mail' }, 'PUT'),
        { params: Promise.resolve({ id: 'tpl-1' }) }
      );
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('VALIDATION_ERROR');
      expect(data.details).toEqual(
        expect.arrayContaining([
          'Titel muss mindestens 3 Zeichen lang sein',
          'Inhalt ist erforderlich',
        ])
      );
      expectNoCacheHeaders(response);
    });

    it('should update template with sanitized data and aktualisiert_am timestamp', async () => {
      const updatedTemplate = {
        id: 'tpl-1',
        titel: 'Meine Vorlage',
        inhalt: validContent,
        kategorie: 'Mail',
        kontext_anforderungen: ['mieter'],
      };
      const updateMock = jest.fn<any>(() => ({
        eq: jest.fn(() => ({
          select: jest.fn(() => ({
            single: jest.fn(() => ({
              data: updatedTemplate,
              error: null,
            })),
          })),
        })),
      }));
      mockSupabaseClient.from.mockReturnValue({ update: updateMock });

      const response = await PUT_BY_ID(createJsonRequest(validPayload, 'PUT'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual(updatedTemplate);
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          titel: 'Meine Vorlage',
          inhalt: validContent,
          kategorie: 'Mail',
          kontext_anforderungen: ['mieter'],
          aktualisiert_am: expect.any(String),
        })
      );
      expectNoCacheHeaders(response);
    });

    it.each([
      ['PGRST116', 404, 'NOT_FOUND'],
      ['PGRST301', 403, 'ACCESS_DENIED'],
      ['23505', 409, 'DUPLICATE_TITLE'],
      ['23514', 400, 'CONSTRAINT_VIOLATION'],
      ['50000', 500, 'DATABASE_ERROR'],
    ])('should map database error %s to %i %s', async (pgCode, expectedStatus, expectedCode) => {
      mockSupabaseClient.from.mockReturnValue({
        update: jest.fn(() => ({
          eq: jest.fn(() => ({
            select: jest.fn(() => ({
              single: jest.fn(() => ({
                data: null,
                error: { code: pgCode, message: `Error ${pgCode}` },
              })),
            })),
          })),
        })),
      });

      const response = await PUT_BY_ID(createJsonRequest(validPayload, 'PUT'), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(expectedStatus);
      expect(data.code).toBe(expectedCode);
      expectNoCacheHeaders(response);
    });
  });

  describe('DELETE /api/templates/[id]', () => {
    it('should return 400 INVALID_ID with NO_CACHE_HEADERS before checking auth', async () => {
      const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/', { method: 'DELETE' }), {
        params: Promise.resolve({ id: '' }),
      });
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.code).toBe('INVALID_ID');
      expect(mockCreateSupabaseServerClient).not.toHaveBeenCalled();
      expectNoCacheHeaders(response);
    });

    it('should return 401 UNAUTHORIZED with NO_CACHE_HEADERS when unauthenticated', async () => {
      mockSupabaseClient.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: new Error('Not authenticated'),
      });

      const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/tpl-1', { method: 'DELETE' }), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(401);
      expect(data.code).toBe('UNAUTHORIZED');
      expectNoCacheHeaders(response);
    });

    it.each([
      ['PGRST116', 404, 'NOT_FOUND'],
      ['PGRST301', 403, 'ACCESS_DENIED'],
      ['50000', 500, 'DATABASE_ERROR'],
    ])(
      'should map existence check error %s to %i %s with NO_CACHE_HEADERS',
      async (pgCode, expectedStatus, expectedCode) => {
        mockSupabaseClient.from.mockReturnValue({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() => ({
                data: null,
                error: { code: pgCode, message: `Check error ${pgCode}` },
              })),
            })),
          })),
        });

        const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/tpl-1', { method: 'DELETE' }), {
          params: Promise.resolve({ id: 'tpl-1' }),
        });
        const data = await response.json();

        expect(response.status).toBe(expectedStatus);
        expect(data.code).toBe(expectedCode);
        expectNoCacheHeaders(response);
      }
    );

    it.each([
      ['PGRST301', 403, 'ACCESS_DENIED'],
      ['23503', 409, 'FOREIGN_KEY_CONSTRAINT'],
      ['50000', 500, 'DATABASE_ERROR'],
    ])(
      'should map soft_delete_record RPC error %s to %i %s with NO_CACHE_HEADERS',
      async (pgCode, expectedStatus, expectedCode) => {
        mockSupabaseClient.from.mockReturnValue({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() => ({
                data: { id: 'tpl-1', titel: 'Alt' },
                error: null,
              })),
            })),
          })),
        });
        mockSupabaseClient.rpc.mockResolvedValue({
          error: { code: pgCode, message: `RPC error ${pgCode}` },
        });

        const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/tpl-1', { method: 'DELETE' }), {
          params: Promise.resolve({ id: 'tpl-1' }),
        });
        const data = await response.json();

        expect(response.status).toBe(expectedStatus);
        expect(data.code).toBe(expectedCode);
        expectNoCacheHeaders(response);
      }
    );

    it('should soft delete template via RPC and return 200 with NO_CACHE_HEADERS', async () => {
      mockSupabaseClient.from.mockReturnValue({
        select: jest.fn(() => ({
          eq: jest.fn(() => ({
            single: jest.fn(() => ({
              data: { id: 'tpl-1', titel: 'Meine Vorlage' },
              error: null,
            })),
          })),
        })),
      });
      mockSupabaseClient.rpc.mockResolvedValue({ error: null });

      const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/tpl-1', { method: 'DELETE' }), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data).toEqual({
        message: 'Vorlage erfolgreich gelöscht.',
        deletedTemplate: {
          id: 'tpl-1',
          titel: 'Meine Vorlage',
        },
      });
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith('soft_delete_record', {
        p_table_name: 'Vorlagen',
        p_record_id: 'tpl-1',
      });
      expectNoCacheHeaders(response);
    });

    it('should return 500 INTERNAL_SERVER_ERROR with NO_CACHE_HEADERS on unexpected throw', async () => {
      mockSupabaseClient.from.mockImplementation(() => {
        throw new Error('Unexpected crash');
      });

      const response = await DELETE_BY_ID(new Request('http://localhost/api/templates/tpl-1', { method: 'DELETE' }), {
        params: Promise.resolve({ id: 'tpl-1' }),
      });
      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.code).toBe('INTERNAL_SERVER_ERROR');
      expectNoCacheHeaders(response);
    });
  });
});
