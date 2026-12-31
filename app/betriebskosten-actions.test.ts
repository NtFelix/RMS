// Unmock the module we are testing because it is globally mocked in jest.setup.js
jest.unmock('./betriebskosten-actions');
jest.unmock('@/app/betriebskosten-actions');

import {
  createNebenkosten,
  updateNebenkosten,
  deleteNebenkosten,
  getNebenkostenDetailsAction,
  bulkDeleteNebenkosten,
  deleteRechnungenByNebenkostenId,
  createRechnungenBatch,
  getAbrechnungModalDataAction,
  createAbrechnungCalculationAction
} from './betriebskosten-actions';
import { metrics, type MeterProvider } from '@opentelemetry/api';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { safeRpcCall } from '@/lib/error-handling';
import { revalidatePath } from 'next/cache';
import { logAction } from '@/lib/logging-middleware';
import { logger } from '@/utils/logger';
import { calculateTenantCosts } from '@/utils/abrechnung-calculations';

// Mock dependencies
jest.mock('@/lib/supabase-server', () => ({
  createSupabaseServerClient: jest.fn(),
}));

jest.mock('@/lib/permissions', () => ({
  hasPermission: jest.fn().mockResolvedValue(true),
  requirePermission: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/object-scope', () => ({
  getAccessibleHaeuserIds: jest.fn().mockResolvedValue(null),
  getAccessibleWohnungIds: jest.fn().mockResolvedValue(null),
  applyHaeuserScope: jest.fn((query, column, ids) => query),
}));

jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

jest.mock('@/lib/logging-middleware', () => ({
  logAction: jest.fn(),
}));

jest.mock('@/app/posthog-server.mjs', () => ({
  getPostHogServer: jest.fn().mockReturnValue({
    capture: jest.fn(),
    flush: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock('@/lib/posthog-logger', () => ({
  posthogLogger: {
    flush: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('@/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock error handling
jest.mock('@/lib/error-handling', () => ({
  safeRpcCall: jest.fn(),
  withRetry: jest.fn((fn) => fn()),
  generateUserFriendlyErrorMessage: jest.fn((err) => err.message),
}));

// Mock data types and utils that are imported but not used directly in the tests we write
jest.mock('../lib/data-fetching', () => ({
    // Mock exports if needed
}));

describe('betriebskosten-actions', () => {
  let mockSupabase: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockSupabase = {
      auth: {
        getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user123' } }, error: null }),
      },
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      single: jest.fn(),
      rpc: jest.fn().mockResolvedValue({ data: null, error: null }),
    };

    (createSupabaseServerClient as jest.Mock).mockResolvedValue(mockSupabase);
  });

  describe('createNebenkosten', () => {
    const mockFormData = {
      startdatum: '2023-01-01',
      enddatum: '2023-12-31',
      nebenkostenart: ['Grundsteuer'],
      betrag: [100],
      berechnungsart: ['pro Flaeche'],
      haeuser_id: 'house1',
    };

    it('should create nebenkosten when authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user123' } },
        error: null,
      });

      mockSupabase.single.mockResolvedValue({
        data: { id: 'nb1', ...mockFormData },
        error: null,
      });

      const result = await createNebenkosten(mockFormData);

      expect(result).toEqual({
        success: true,
        data: expect.objectContaining({ id: 'nb1' }),
      });
      expect(mockSupabase.from).toHaveBeenCalledWith('Nebenkosten');
      expect(mockSupabase.insert).toHaveBeenCalledWith([
        mockFormData
      ]);
      expect(revalidatePath).toHaveBeenCalledWith('/betriebskosten');
    });

    it('trims cost names before inserting', async () => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });

      await createNebenkosten({ ...mockFormData, nebenkostenart: [' Grundsteuer '] });

      expect(mockSupabase.insert).toHaveBeenCalledWith([
        expect.objectContaining({ nebenkostenart: ['Grundsteuer'] })
      ]);
    });

    it('stores legacy Berechnungsart spellings as their canonical value', async () => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });

      await createNebenkosten({
        ...mockFormData,
        nebenkostenart: ['Grundsteuer', 'Müll'],
        betrag: [100, 200],
        berechnungsart: ['qm', 'pro person'],
      });

      expect(mockSupabase.insert).toHaveBeenCalledWith([
        expect.objectContaining({ berechnungsart: ['pro Flaeche', 'pro Mieter'] })
      ]);
    });

    it.each([['fix'], ['']])('rejects unknown Berechnungsart "%s"', async (berechnungsart) => {
      const result = await createNebenkosten({ ...mockFormData, berechnungsart: [berechnungsart] });

      expect(result.success).toBe(false);
      expect(result.message).toContain(`Ungültige Berechnungsart "${berechnungsart}" für Kostenart "Grundsteuer"`);
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it.each([
      ['an empty list', []],
      ['no list', undefined],
    ])('rejects %s of Berechnungsart for the cost items', async (_name, berechnungsart) => {
      const result = await createNebenkosten({ ...mockFormData, berechnungsart: berechnungsart as any });

      expect(result.success).toBe(false);
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it('rejects duplicate nach Rechnung names', async () => {
      const result = await createNebenkosten({
        ...mockFormData,
        nebenkostenart: ['Reparatur', 'Reparatur '],
        betrag: [40, 90],
        berechnungsart: ['nach Rechnung', 'nach Rechnung'],
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('"Reparatur" ist mehrfach');
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it('should return error when not authenticated', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Auth error' },
      });

      const result = await createNebenkosten(mockFormData);

      expect(result).toEqual({
        success: false,
        message: 'Nicht authentifiziert',
        data: null,
      });
    });

    it('defaults to kalendertage: creating without rechenbasis does not add the field', async () => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });

      await createNebenkosten(mockFormData);

      expect(mockSupabase.insert).toHaveBeenCalledWith([mockFormData]);
    });

    it('accepts a 360-day settlement whose period is a valid 12-month window', async () => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });

      const result = await createNebenkosten({
        ...mockFormData,
        startdatum: '2023-01-01',
        enddatum: '2023-12-31',
        rechenbasis: '360_tage',
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.insert).toHaveBeenCalledWith([
        expect.objectContaining({ rechenbasis: '360_tage' })
      ]);
    });

    it('rejects a 360-day settlement whose period is not 12 whole months (02.01.-31.12.)', async () => {
      const result = await createNebenkosten({
        ...mockFormData,
        startdatum: '2023-01-02',
        enddatum: '2023-12-31',
        rechenbasis: '360_tage',
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('12 ganzen Monaten');
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it('rejects an unknown Rechenbasis value', async () => {
      const result = await createNebenkosten({
        ...mockFormData,
        rechenbasis: 'jaehrlich' as any,
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Ungültige Rechenbasis "jaehrlich"');
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it('should handle insert error', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user123' } },
        error: null,
      });

      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Insert failed' },
      });

      const result = await createNebenkosten(mockFormData);

      expect(result).toEqual({
        success: false,
        message: 'Insert failed',
        data: null,
      });
    });
  });

  describe('updateNebenkosten', () => {
    it('should update nebenkosten', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: 'nb1' },
        error: null,
      });

      const result = await updateNebenkosten('nb1', { wasserkosten: 50 });

      expect(result).toEqual({
        success: true,
        data: { id: 'nb1' },
      });
      expect(mockSupabase.update).toHaveBeenCalledWith({ wasserkosten: 50 });
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'nb1');
      expect(revalidatePath).toHaveBeenCalledWith('/betriebskosten');
    });

    it('rejects cost items without their Berechnungsart on update', async () => {
      const result = await updateNebenkosten('nb1', { nebenkostenart: ['Grundsteuer'], betrag: [100] });

      expect(result.success).toBe(false);
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('rejects unknown Berechnungsart on update', async () => {
      const result = await updateNebenkosten('nb1', { berechnungsart: ['nach verbrauch'] });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Ungültige Berechnungsart "nach verbrauch"');
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('rejects duplicate nach Rechnung names on update', async () => {
      const result = await updateNebenkosten('nb1', {
        nebenkostenart: ['Reparatur', 'Reparatur'],
        berechnungsart: ['nach Rechnung', 'nach Rechnung'],
      });

      expect(result.success).toBe(false);
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('should handle update error', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Update failed' },
      });

      const result = await updateNebenkosten('nb1', { wasserkosten: 50 });

      expect(result).toEqual({
        success: false,
        message: 'Update failed',
        data: null,
      });
    });

    it('accepts switching to the 360-day basis when the period is a valid 12-month window', async () => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });

      const result = await updateNebenkosten('nb1', {
        startdatum: '2023-01-01',
        enddatum: '2023-12-31',
        rechenbasis: '360_tage',
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.update).toHaveBeenCalledWith(expect.objectContaining({ rechenbasis: '360_tage' }));
    });

    it('rejects switching to the 360-day basis when the period is not 12 whole months', async () => {
      const result = await updateNebenkosten('nb1', {
        startdatum: '2023-01-02',
        enddatum: '2023-12-31',
        rechenbasis: '360_tage',
      });

      expect(result.success).toBe(false);
      expect(result.message).toContain('12 ganzen Monaten');
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('validates a period-only update against the stored 360-day basis', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { rechenbasis: '360_tage', startdatum: '2023-01-01', enddatum: '2023-12-31' },
        error: null,
      });

      const result = await updateNebenkosten('nb1', { enddatum: '2023-12-30' });

      expect(result.success).toBe(false);
      expect(result.message).toContain('12 ganzen Monaten');
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('validates a basis-only update against the stored period', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: { rechenbasis: 'kalendertage', startdatum: '2023-01-15', enddatum: '2024-01-14' },
        error: null,
      });

      const result = await updateNebenkosten('nb1', { rechenbasis: '360_tage' });

      expect(result.success).toBe(false);
      expect(result.message).toContain('12 ganzen Monaten');
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('allows a period-only update of a calendar-day settlement', async () => {
      mockSupabase.single
        .mockResolvedValueOnce({ data: { rechenbasis: 'kalendertage', startdatum: '2023-01-01', enddatum: '2023-12-31' }, error: null })
        .mockResolvedValue({ data: { id: 'nb1' }, error: null });

      const result = await updateNebenkosten('nb1', { enddatum: '2023-12-30' });

      expect(result.success).toBe(true);
      expect(mockSupabase.update).toHaveBeenCalledWith({ enddatum: '2023-12-30' });
    });

    it('rejects an unknown Rechenbasis value on update', async () => {
      const result = await updateNebenkosten('nb1', { rechenbasis: 'jaehrlich' as any });

      expect(result.success).toBe(false);
      expect(result.message).toContain('Ungültige Rechenbasis "jaehrlich"');
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteNebenkosten', () => {
    it('should delete nebenkosten', async () => {
      const result = await deleteNebenkosten('nb1');

      expect(result).toEqual({
        success: true,
        message: 'Nebenkosten erfolgreich gelöscht',
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('soft_delete_record', {
        p_table_name: 'Nebenkosten',
        p_record_id: 'nb1',
      });
    });

    it('should handle delete error', async () => {
      mockSupabase.rpc.mockResolvedValue({ error: { message: 'Delete failed' } });

      const result = await deleteNebenkosten('nb1');

      expect(result).toEqual({
        success: false,
        message: 'Delete failed',
      });
    });
  });

  describe('bulkDeleteNebenkosten', () => {
    it('should delete multiple nebenkosten', async () => {
      const result = await bulkDeleteNebenkosten(['id1', 'id2']);

      expect(result).toEqual({
        success: true,
        count: 2,
        message: '2 Betriebskostenabrechnungen erfolgreich gelöscht',
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('soft_delete_record', {
        p_table_name: 'Nebenkosten',
        p_record_id: 'id1',
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('soft_delete_record', {
        p_table_name: 'Nebenkosten',
        p_record_id: 'id2',
      });
    });

    it('should return error if no ids provided', async () => {
      const result = await bulkDeleteNebenkosten([]);
      expect(result).toEqual({
        success: false,
        count: 0,
        message: 'Keine IDs zum Löschen angegeben',
      });
    });
  });

  describe('createRechnungenBatch', () => {
    const mockRechnungen = [
      { nebenkosten_id: 'nb1', mieter_id: 'm1', betrag: 100, name: 'R1' },
    ];

    it('should create batch rechnungen', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user123' } },
        error: null,
      });

      mockSupabase.select.mockResolvedValue({ data: [{}], error: null });

      const result = await createRechnungenBatch(mockRechnungen);

      expect(result).toEqual({ success: true, data: [{}] });
      expect(mockSupabase.insert).toHaveBeenCalledWith(mockRechnungen);
    });

    it('trims Rechnung names before inserting', async () => {
      mockSupabase.select.mockResolvedValue({ data: [{}], error: null });

      await createRechnungenBatch([{ ...mockRechnungen[0], name: 'R1 ' }]);

      expect(mockSupabase.insert).toHaveBeenCalledWith([expect.objectContaining({ name: 'R1' })]);
    });

    it('should handle error', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user123' } },
        error: null,
      });

      mockSupabase.select.mockResolvedValue({ data: null, error: { message: 'Error' } });

      const result = await createRechnungenBatch(mockRechnungen);

      expect(result).toEqual({ success: false, message: 'Error', data: null });
    });
  });

  describe('getNebenkostenDetailsAction', () => {
    it('should return details', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
        data: { user: { id: 'user123' } },
        error: null,
      });

      const mockData = { id: 'nb1', user_id: 'user123' };
      mockSupabase.single.mockResolvedValue({ data: mockData, error: null });

      const result = await getNebenkostenDetailsAction('nb1');

      expect(result).toEqual({ success: true, data: mockData });
    });

    it('should handle error', async () => {
        mockSupabase.auth.getUser.mockResolvedValue({
            data: { user: { id: 'user123' } },
            error: null,
          });
      mockSupabase.single.mockResolvedValue({ data: null, error: { message: 'Not found' } });

      const result = await getNebenkostenDetailsAction('nb1');

      expect(result).toEqual({ success: false, message: 'Not found' });
    });

    describe('server_action.duration metric (withTiming wrapper)', () => {
      const record = jest.fn();

      beforeAll(() => {
        metrics.setGlobalMeterProvider({
          getMeter: () => ({ createCounter: () => ({ add: jest.fn() }), createHistogram: () => ({ record }) }),
        } as unknown as MeterProvider);
      });

      beforeEach(() => record.mockClear());

      afterAll(() => metrics.disable());

      it('records success for a successful call', async () => {
        mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user123' } }, error: null });
        mockSupabase.single.mockResolvedValue({ data: { id: 'nb1', user_id: 'user123' }, error: null });

        await getNebenkostenDetailsAction('nb1');

        expect(record).toHaveBeenCalledWith(expect.any(Number), { action: 'getNebenkostenDetailsAction', status: 'success' });
      });

      it('records failed for a success:false result', async () => {
        mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user123' } }, error: null });
        mockSupabase.single.mockResolvedValue({ data: null, error: { message: 'Not found' } });

        await getNebenkostenDetailsAction('nb1');

        expect(record).toHaveBeenCalledWith(expect.any(Number), { action: 'getNebenkostenDetailsAction', status: 'failed' });
      });
    });
  });

  describe('deleteRechnungenByNebenkostenId', () => {
    it('should delete rechnungen', async () => {
      mockSupabase.auth.getUser.mockResolvedValue({
          data: { user: { id: 'user123' } },
          error: null,
        });

      const result = await deleteRechnungenByNebenkostenId('nb1');

      expect(result).toEqual({ success: true });
    });
  });

  describe('zaehlerkosten runtime validation', () => {
    const baseFormData = {
      startdatum: '2023-01-01',
      enddatum: '2023-12-31',
      nebenkostenart: ['Grundsteuer'],
      betrag: [100],
      berechnungsart: ['pro Flaeche'],
      haeuser_id: 'house1',
    };
    const SECRET_LIKE_VALUE = '987654';

    beforeEach(() => {
      mockSupabase.single.mockResolvedValue({ data: { id: 'nb1' }, error: null });
    });

    it.each([
      ['positive numbers', { kaltwasser: 12.5, warmwasser: 3 }],
      ['negative numbers (credits)', { kaltwasser: -40 }],
      ['zero', { kaltwasser: 0, warmwasser: 0 }],
      ['an empty map', {}],
      ['a null-prototype object', Object.assign(Object.create(null), { kaltwasser: 10 })],
    ])('accepts a map of finite numbers (%s) and passes it to Supabase on create', async (_name, zaehlerkosten) => {
      const result = await createNebenkosten({ ...baseFormData, zaehlerkosten });

      expect(result.success).toBe(true);
      expect(mockSupabase.insert).toHaveBeenCalledWith([expect.objectContaining({ zaehlerkosten })]);
    });

    it.each([
      ['positive numbers', { kaltwasser: 12.5, warmwasser: 3 }],
      ['negative numbers (credits)', { kaltwasser: -40 }],
      ['zero', { kaltwasser: 0, warmwasser: 0 }],
      ['an empty map', {}],
    ])('accepts a map of finite numbers (%s) and passes it to Supabase on update', async (_name, zaehlerkosten) => {
      const result = await updateNebenkosten('nb1', { zaehlerkosten });

      expect(result.success).toBe(true);
      expect(mockSupabase.update).toHaveBeenCalledWith({ zaehlerkosten });
    });

    it.each([
      ['a string value', { kaltwasser: '12' }],
      ['one invalid value among valid ones', { kaltwasser: 10, warmwasser: '5' }],
      ['NaN', { kaltwasser: NaN }],
      ['Infinity', { kaltwasser: Infinity }],
      ['-Infinity', { kaltwasser: -Infinity }],
      ['null as value', { kaltwasser: null }],
      ['undefined as value', { kaltwasser: undefined }],
      ['a boolean as value', { kaltwasser: true }],
      ['an array as value', { kaltwasser: [1, 2] }],
      ['a nested object as value', { kaltwasser: { betrag: 10 } }],
      ['an array instead of an object', [1, 2]],
      ['a string instead of an object', 'kaltwasser'],
      ['a number instead of an object', 42],
      ['a boolean instead of an object', true],
      ['a Date instance', new Date()],
      ['a Map instance', new Map([['kaltwasser', 10]])],
      ['a Set instance', new Set([10])],
      ['a RegExp instance', /kaltwasser/],
      ['an empty key', { '': 10 }],
      ['a whitespace-only key', { '   ': 10 }],
      ['a constructor key', { constructor: 10 }],
      ['a toString key', { toString: 10 }],
      ['a prototype key', { prototype: 10 }],
      ['an own __proto__ key', JSON.parse('{"__proto__": 10}')],
      ['a Symbol key', { [Symbol('kaltwasser')]: 10 }],
    ])('rejects %s on create without touching Supabase', async (_name, zaehlerkosten) => {
      const result = await createNebenkosten({ ...baseFormData, zaehlerkosten: zaehlerkosten as any });

      expect(result).toEqual({
        success: false,
        message: 'Ungültige Zählerkosten: Werte müssen Zahlen sein.',
        data: null,
      });
      expect(mockSupabase.insert).not.toHaveBeenCalled();
    });

    it.each([
      ['a string value', { kaltwasser: SECRET_LIKE_VALUE as any }],
      ['NaN', { kaltwasser: NaN }],
      ['Infinity', { kaltwasser: Infinity }],
      ['an array as value', { kaltwasser: [5] }],
      ['a Date instance', new Date()],
      ['an empty key', { '': 10 }],
      ['an own __proto__ key', JSON.parse('{"__proto__": 10}')],
    ])('rejects %s on update without touching Supabase', async (_name, zaehlerkosten) => {
      const result = await updateNebenkosten('nb1', { enddatum: '2023-12-30', zaehlerkosten: zaehlerkosten as any });

      expect(result.success).toBe(false);
      expect(result.message).toBe('Ungültige Zählerkosten: Werte müssen Zahlen sein.');
      expect(mockSupabase.from).not.toHaveBeenCalled();
      expect(mockSupabase.update).not.toHaveBeenCalled();
    });

    it('does not echo the rejected input value in the message or the log', async () => {
      const createResult = await createNebenkosten({ ...baseFormData, zaehlerkosten: { kaltwasser: SECRET_LIKE_VALUE as any } });
      const updateResult = await updateNebenkosten('nb1', { zaehlerkosten: { kaltwasser: SECRET_LIKE_VALUE as any } });

      expect(createResult.message).not.toContain(SECRET_LIKE_VALUE);
      expect(updateResult.message).not.toContain(SECRET_LIKE_VALUE);
      expect(JSON.stringify((logAction as jest.Mock).mock.calls)).not.toContain(SECRET_LIKE_VALUE);
    });

    it.each([
      ['null on create', null],
      ['undefined on create', undefined],
    ])('allows %s', async (_name, zaehlerkosten) => {
      const result = await createNebenkosten({ ...baseFormData, zaehlerkosten: zaehlerkosten as any });

      expect(result.success).toBe(true);
      expect(mockSupabase.insert).toHaveBeenCalledTimes(1);
    });

    it('allows null on update (clears the map)', async () => {
      const result = await updateNebenkosten('nb1', { zaehlerkosten: null });

      expect(result.success).toBe(true);
      expect(mockSupabase.update).toHaveBeenCalledWith({ zaehlerkosten: null });
    });

    it('allows an update without zaehlerkosten key (unchanged behaviour)', async () => {
      const result = await updateNebenkosten('nb1', { wasserkosten: 50 });

      expect(result.success).toBe(true);
      expect(mockSupabase.update).toHaveBeenCalledWith({ wasserkosten: 50 });
    });
  });
});

const nebenkosten = {
  id: 'nk1',
  haeuser_id: 'h1',
  startdatum: '2023-01-01',
  enddatum: '2023-12-31',
  nebenkostenart: ['Schornstein'],
  betrag: [300], // sum of all tenants' Einzelbeträge
  berechnungsart: ['nach Rechnung'],
  vorauszahlungs_art: 'soll'
};

const tenants = [
  { id: 'a', name: 'A', einzug: '2020-01-01', auszug: null, wohnung_id: 'wa', Wohnungen: { name: 'WA', groesse: 50, haus_id: 'h1' } },
  { id: 'b', name: 'B', einzug: '2020-01-01', auszug: null, wohnung_id: 'wb', Wohnungen: { name: 'WB', groesse: 50, haus_id: 'h1' } }
];

// wa and wb are occupied, wc is vacant
const houseApartments = [{ id: 'wa', groesse: 50 }, { id: 'wb', groesse: 50 }, { id: 'wc', groesse: 70 }];
const proWohnungNebenkosten = { ...nebenkosten, berechnungsart: ['pro Wohnung'], Haeuser: { name: 'H', groesse: null } };

const rechnungen = [
  { id: 'r1', nebenkosten_id: 'nk1', mieter_id: 'a', name: 'Schornstein', betrag: 100 },
  { id: 'r2', nebenkosten_id: 'nk1', mieter_id: 'b', name: 'Schornstein', betrag: 200 }
];

/**
 * Supabase mock whose query builders resolve to a per-table result,
 * both when awaited directly and via .single().
 */
function mockSupabaseWithTables(tables: Record<string, { data: unknown; error: unknown }>) {
  const builderFor = (table: string) => {
    const result = tables[table] ?? { data: [], error: null };
    const builder: any = {};
    for (const method of ['select', 'eq', 'in', 'lte', 'gte', 'or']) {
      builder[method] = jest.fn(() => builder);
    }
    builder.single = jest.fn(() => Promise.resolve(result));
    builder.then = (resolve: any, reject: any) => Promise.resolve(result).then(resolve, reject);
    return builder;
  };

  const supabase = {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user123' } }, error: null }),
    },
    from: jest.fn((table: string) => builderFor(table)),
  };
  (createSupabaseServerClient as jest.Mock).mockResolvedValue(supabase);
  return supabase;
}

const sharesByTenant = (result: any) =>
  Object.fromEntries(
    result.data.tenantCalculations.map((t: any) => [t.tenantId, t.operatingCosts.costItems[0].tenantShare])
  );

describe('Abrechnung actions — nach Rechnung', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fails in the fallback path when Rechnungen cannot be loaded for a nach Rechnung item', async () => {
    mockSupabaseWithTables({
      Nebenkosten: { data: nebenkosten, error: null },
      Mieter: { data: tenants, error: null },
      Rechnungen: { data: null, error: { message: 'timeout' } }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: false, message: 'rpc down' });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(false);
    expect(result.message).toBe('Fehler beim Laden der Einzelrechnungen.');
  });

  it('still loads in the fallback path when Rechnungen fail but no item is nach Rechnung', async () => {
    mockSupabaseWithTables({
      Nebenkosten: { data: { ...nebenkosten, berechnungsart: ['pro Fläche'] }, error: null },
      Mieter: { data: tenants, error: null },
      Rechnungen: { data: null, error: { message: 'timeout' } }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: false, message: 'rpc down' });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(true);
    expect(result.data?.rechnungen).toEqual([]);
  });

  it('counts all house apartments incl. vacant ones in the fallback path', async () => {
    mockSupabaseWithTables({
      Nebenkosten: { data: proWohnungNebenkosten, error: null },
      Mieter: { data: tenants, error: null },
      Wohnungen: { data: houseApartments, error: null }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: false, message: 'rpc down' });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(true);
    expect(result.data?.nebenkosten_data.anzahlWohnungen).toBe(3);
    expect(result.data?.nebenkosten_data.gesamtFlaeche).toBe(170);
    expect(result.data?.houseApartments).toEqual(houseApartments);
  });

  // 3 apartments are created; a manual total below that must not raise the shares
  it.each([[5, 5], [2, 3], [null, 3]])('uses the manual total %p as %p apartments in the fallback path', async (wohnungen_gesamt, expected) => {
    mockSupabaseWithTables({
      Nebenkosten: { data: { ...proWohnungNebenkosten, Haeuser: { name: 'H', groesse: null, wohnungen_gesamt } }, error: null },
      Mieter: { data: tenants, error: null },
      Wohnungen: { data: houseApartments, error: null }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: false, message: 'rpc down' });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.data?.nebenkosten_data.anzahlWohnungen).toBe(expected);
    const costs = calculateTenantCosts(tenants[0] as any, result.data!.nebenkosten_data, tenants as any);
    expect(costs.costItems[0].tenantShare).toBeCloseTo(300 / expected, 2);
  });

  it('falls back to the tenant apartments when the house apartments cannot be loaded', async () => {
    mockSupabaseWithTables({
      Nebenkosten: { data: proWohnungNebenkosten, error: null },
      Mieter: { data: tenants, error: null },
      Wohnungen: { data: null, error: { message: 'timeout' } }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: false, message: 'rpc down' });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(true);
    expect(result.data?.nebenkosten_data.anzahlWohnungen).toBe(2);
    expect(result.data?.nebenkosten_data.gesamtFlaeche).toBe(100);
  });

  it('fills missing house totals from all house apartments in the database function path', async () => {
    // RPC without mietevo-db#48: no apartment count, no area when the house has none set
    mockSupabaseWithTables({
      Wohnungen: { data: houseApartments, error: null }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ nebenkosten_data: { ...nebenkosten, gesamtFlaeche: null }, tenants, rechnungen: [], meters: [], readings: [] }]
    });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(true);
    expect(result.data?.nebenkosten_data.anzahlWohnungen).toBe(3);
    expect(result.data?.nebenkosten_data.gesamtFlaeche).toBe(170);
  });

  it('keeps the house totals the database function returns', async () => {
    mockSupabaseWithTables({
      Wohnungen: { data: houseApartments, error: null }
    });
    (safeRpcCall as jest.Mock).mockResolvedValue({
      success: true,
      data: [{
        nebenkosten_data: { ...nebenkosten, gesamtFlaeche: 200, anzahlWohnungen: 4 },
        tenants, rechnungen: [], meters: [], readings: []
      }]
    });

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.data?.nebenkosten_data.anzahlWohnungen).toBe(4);
    expect(result.data?.nebenkosten_data.gesamtFlaeche).toBe(200);
    // The apartment list is still returned for the vacancy costs
    expect(result.data?.houseApartments).toEqual(houseApartments);
  });

  it.each([
    [
      'createAbrechnungCalculationAction',
      createAbrechnungCalculationAction,
      { nebenkosten_data: nebenkosten, tenants, rechnungen, meters: [], readings: [] }
    ]
  ])('%s bills each tenant their own Einzelbetrag', async (_name, action, rpcData) => {
    mockSupabaseWithTables({});
    (safeRpcCall as jest.Mock).mockResolvedValue({ success: true, data: [rpcData] });

    const result = await action('nk1');

    expect(result.success).toBe(true);
    expect(sharesByTenant(result)).toEqual({ a: 100, b: 200 });
  });

  it('protokolliert fehlende Vorauszahlungsdaten nur mit IDs, nicht mit Mieternamen', async () => {
    mockSupabaseWithTables({});
    (safeRpcCall as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ nebenkosten_data: nebenkosten, tenants, rechnungen, meters: [], readings: [] }],
    });

    const result = await createAbrechnungCalculationAction('nk1', { prepaymentMode: 'scheduled' });

    expect(result.success).toBe(true);
    expect(result.message).toContain('Fehlende Vorauszahlungsdaten');
    const warnAufrufe = (logger.warn as jest.Mock).mock.calls.filter(
      ([nachricht]) => typeof nachricht === 'string' && nachricht.startsWith('Prepayment schedule data missing')
    );
    expect(warnAufrufe).toHaveLength(1);
    const kontext = warnAufrufe[0][1] as { affectedTenants: Array<Record<string, unknown>> };
    expect(kontext.affectedTenants.map((t) => t.tenantId).sort()).toEqual(['a', 'b']);
    for (const eintrag of kontext.affectedTenants) {
      expect(eintrag).not.toHaveProperty('tenantName');
    }
    expect(JSON.stringify(warnAufrufe)).not.toMatch(/tenantName/);
  });
});

describe('Abrechnung actions — tenancy data that cannot be loaded', () => {
  // Flat share: a (45 m²) and b (25 m²) with own tenancies in one apartment of 70 m²
  const wg = tenants.map(t => ({ ...t, wohnung_id: 'wa', Wohnungen: { name: 'WA', groesse: 70, haus_id: 'h1' } }));
  const proFlaeche = { ...nebenkosten, berechnungsart: ['pro Fläche'], gesamtFlaeche: 70, anzahlWohnungen: 1 };
  const zuordnungen = {
    data: [
      { mieter_id: 'a', mietverhaeltnis_id: 'mv-a', gueltig_ab: '2020-01-01', gueltig_bis: null },
      { mieter_id: 'b', mietverhaeltnis_id: 'mv-b', gueltig_ab: '2020-01-01', gueltig_bis: null }
    ],
    error: null
  };
  const flaechen = { data: [{ id: 'mv-a', flaeche: 45 }, { id: 'mv-b', flaeche: 25 }], error: null };
  const fehler = { data: null, error: { code: '57014', message: 'timeout' } };

  beforeEach(() => {
    jest.clearAllMocks();
    (safeRpcCall as jest.Mock).mockResolvedValue({
      success: true,
      data: [{ nebenkosten_data: proFlaeche, tenants: wg, rechnungen: [], meters: [], readings: [] }]
    });
  });

  it('reports nothing when everything was loaded', async () => {
    mockSupabaseWithTables({ Mieter_Mietverhaeltnis_Zuordnungen: zuordnungen, Mieter_Mietverhaeltnisse: flaechen });

    const modal = await getAbrechnungModalDataAction('nk1');
    const berechnung = await createAbrechnungCalculationAction('nk1');

    expect(modal.data).not.toHaveProperty('ladefehler');
    expect(sharesByTenant(berechnung).a).toBeCloseTo(300 * 45 / 70, 2);
    expect(berechnung.message ?? '').not.toContain('konnten nicht geladen werden');
  });

  it('reports failed contract areas, which otherwise only show up as other amounts', async () => {
    mockSupabaseWithTables({ Mieter_Mietverhaeltnis_Zuordnungen: zuordnungen, Mieter_Mietverhaeltnisse: fehler });

    const modal = await getAbrechnungModalDataAction('nk1');
    const berechnung = await createAbrechnungCalculationAction('nk1');

    expect(modal.success).toBe(true);
    expect(modal.data?.ladefehler).toEqual(['FLAECHE_NICHT_GELADEN']);
    expect(sharesByTenant(berechnung).a).toBeCloseTo(150, 2);
    expect(berechnung.message).toContain('Die Vertragsflächen konnten nicht geladen werden.');
  });

  it('reports a failed assignment history', async () => {
    mockSupabaseWithTables({ Mieter_Mietverhaeltnis_Zuordnungen: fehler, Mieter_Mietverhaeltnisse: flaechen });

    expect((await getAbrechnungModalDataAction('nk1')).data?.ladefehler).toEqual(['ZUORDNUNG_NICHT_GELADEN']);
  });

  it('reports a client that cannot be created for the tenancy data', async () => {
    const supabase = mockSupabaseWithTables({});
    // The first client loads the Abrechnung, the second one the tenancy data
    (createSupabaseServerClient as jest.Mock).mockReset().mockResolvedValueOnce(supabase).mockRejectedValue(new Error('cookies'));

    const result = await getAbrechnungModalDataAction('nk1');

    expect(result.success).toBe(true);
    expect(result.data?.ladefehler).toEqual(['CLIENT']);
  });
});
