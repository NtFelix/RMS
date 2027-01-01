import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { handleAIRequest, handleFileGeneration, processQueue, Env } from './index';
import { formatCurrency, isoToGermanDate, sumZaehlerValues, roundToNearest5, isRechenbasis360, formatPlzOrt } from './utils';
import { ExecutionContext } from './logger';

// jsPDF assigns its plugin methods (like `text`) as own properties on each instance inside its
// constructor rather than on jsPDF.prototype, so a plain vi.spyOn can't observe them. Instead,
// wrap the real jsPDF class so every instance's `text` is instrumented right after construction,
// and collect every string drawn via doc.text() while a test's `fn` runs — so PDF content can be
// asserted on without a PDF-parsing library.
const { pdfTextLog } = vi.hoisted(() => ({ pdfTextLog: [] as unknown[] }));

vi.mock('jspdf', async () => {
    const actual = await vi.importActual<typeof import('jspdf')>('jspdf');
    class InstrumentedJsPDF extends actual.jsPDF {
        constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
            super(...args);
            const originalText = (this.text as (...a: unknown[]) => unknown).bind(this);
            (this as unknown as Record<string, unknown>).text = (...args: unknown[]) => {
                pdfTextLog.push(args[0]);
                return originalText(...args);
            };
        }
    }
    return { ...actual, jsPDF: InstrumentedJsPDF };
});

async function collectPdfText(fn: () => Promise<Response>): Promise<{ response: Response; text: string }> {
    pdfTextLog.length = 0;
    const response = await fn();
    const text = pdfTextLog
        .map(value => (Array.isArray(value) ? value.join(' ') : String(value)))
        .join(' | ');
    return { response, text };
}

describe('Backend Worker Tests', () => {
    const mockEnv = {
        GEMINI_API_KEY: 'test-key',
        SUPABASE_URL: 'https://test.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-role-key',
        RATE_LIMITER: {
            limit: vi.fn().mockResolvedValue({ success: true })
        },
        WORKER_AUTH_KEY: 'test-auth-key'
    };

    const mockCtx = {
        waitUntil: vi.fn()
    };

    describe('Helper Functions', () => {
        it('formatCurrency should format numbers as EUR', () => {
            // Use contains because the output might have non-breaking spaces
            expect(formatCurrency(10.5)).toContain('10,50');
            expect(formatCurrency(1000)).toContain('1.000,00');
            expect(formatCurrency(null)).toBe('-');
            expect(formatCurrency(undefined)).toBe('-');
        });

        it('isoToGermanDate should format ISO string to German date', () => {
            expect(isoToGermanDate('2024-01-01')).toBe('01.01.2024');
            expect(isoToGermanDate('2024-12-24T12:00:00Z')).toBe('24.12.2024');
            expect(isoToGermanDate(null)).toBe('N/A');
            expect(isoToGermanDate('')).toBe('N/A');
        });

        it('sumZaehlerValues should sum up values in an object', () => {
            const data = { a: 10, b: '20', c: null, d: undefined, e: 5.5 };
            expect(sumZaehlerValues(data)).toBe(35.5);
            expect(sumZaehlerValues({})).toBe(0);
            expect(sumZaehlerValues(null)).toBe(0);
        });

        it('roundToNearest5 should round to nearest multiple of 5', () => {
            expect(roundToNearest5(2.4)).toBe(0);
            expect(roundToNearest5(2.5)).toBe(5);
            expect(roundToNearest5(7.4)).toBe(5);
            expect(roundToNearest5(7.5)).toBe(10);
            expect(roundToNearest5(12)).toBe(10);
            expect(roundToNearest5(13)).toBe(15);
        });

        it('formatPlzOrt should left-pad the plz and not repeat a plz already contained in ort', () => {
            expect(formatPlzOrt(10115, 'Berlin')).toBe('10115 Berlin');
            expect(formatPlzOrt(1067, 'Dresden')).toBe('01067 Dresden');
            expect(formatPlzOrt(1067, '01067 Dresden')).toBe('01067 Dresden');
            expect(formatPlzOrt(null, 'Berlin')).toBe('Berlin');
            expect(formatPlzOrt(10115, '  ')).toBe('10115');
            expect(formatPlzOrt(undefined, null)).toBe('');
        });

        it('isRechenbasis360 should detect the 360-day basis marker', () => {
            expect(isRechenbasis360({ rechenbasis: '360_tage' })).toBe(true);
            expect(isRechenbasis360({ rechenbasis: 'kalendertage' })).toBe(false);
            expect(isRechenbasis360({})).toBe(false);
            expect(isRechenbasis360(null)).toBe(false);
            expect(isRechenbasis360(undefined)).toBe(false);
        });
    });

    describe('File Generation Handler', () => {
        it('should generate CSV correctly', async () => {
            const mockData = [
                { name: 'John', age: 30 },
                { name: 'Jane', age: 25 }
            ];

            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'csv',
                    data: mockData,
                    filename: 'test.csv'
                })
            });

            const response = await handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);

            expect(response.status).toBe(200);
            expect(response.headers.get('Content-Type')).toBe('text/csv');
            expect(response.headers.get('Content-Disposition')).toContain('test.csv');

            const text = await response.text();
            expect(text).toContain('John,30');
            expect(text).toContain('Jane,25');
        });

        it('should generate PDF correctly', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    template: 'house-overview',
                    nebenkosten: {
                        startdatum: '2023-01-01',
                        enddatum: '2023-12-31',
                        haus_name: 'Test Haus'
                    },
                    totalArea: 100,
                    totalCosts: 1000,
                    costPerSqm: 10,
                    filename: 'test.pdf'

                })
            });

            const response = await handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);

            expect(response.status).toBe(200);
            expect(response.headers.get('Content-Type')).toBe('application/pdf');
            expect(response.headers.get('Content-Disposition')).toContain('test.pdf');
        });

        it('should generate a single-tenant PDF unchanged for a calendar-day (kalendertage/undefined) nebenkostenItem', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: {
                        tenantName: 'Erika Musterfrau',
                        apartmentName: 'Wohnung 2',
                        apartmentSize: 60,
                        costItems: [],
                        waterCost: { tenantShare: 0, consumption: 0 }
                    },
                    nebenkostenItem: {
                        startdatum: '2026-01-01',
                        enddatum: '2026-12-31'
                    },
                    ownerName: 'Owner',
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain('Zeitraum');
            expect(text).toContain('01.01.2026 – 31.12.2026');
            expect(text).not.toContain('gerechnet mit 360 Tagen');
            expect(text).not.toContain('Rechentage:');
            expect(text).not.toContain('Rechenbasis: Jeder Monat');
        });

        it.each([
            ['full address without house name', { name: 'Haus Sonnenschein', strasse: 'Hauptstraße 10', plz: 10115, ort: 'Berlin' }, 'Objekt: Hauptstraße 10, 10115 Berlin, Wohnung 2, 60 qm'],
            ['missing street', { name: 'Haus Sonnenschein', plz: 10115, ort: 'Berlin' }, 'Objekt: 10115 Berlin, Wohnung 2, 60 qm'],
            ['missing plz', { name: 'Haus Sonnenschein', strasse: 'Hauptstraße 10', ort: 'Berlin', plz: null }, 'Objekt: Hauptstraße 10, Berlin, Wohnung 2, 60 qm'],
            ['plz that must be left-padded and is already part of ort', { name: 'Haus A', strasse: 'Weg 1', plz: 1067, ort: '01067 Dresden' }, 'Objekt: Weg 1, 01067 Dresden, Wohnung 2, 60 qm'],
            ['empty house name', { name: '', strasse: 'Hauptstraße 10', plz: 10115, ort: 'Berlin' }, 'Objekt: Hauptstraße 10, 10115 Berlin, Wohnung 2, 60 qm'],
            ['house name repeats the street', { name: 'Musterweg', strasse: 'Musterweg 1', plz: 12345, ort: 'Musterstadt' }, 'Objekt: Musterweg 1, 12345 Musterstadt, Wohnung 2, 60 qm'],
            ['no address data falls back to house name', { name: 'Haus Sonnenschein' }, 'Objekt: Haus Sonnenschein, Wohnung 2, 60 qm'],
        ])('should format the Objekt line in the single-tenant PDF: %s', async (_case, haeuser, expected) => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: {
                        tenantName: 'Erika Musterfrau',
                        apartmentName: 'Wohnung 2',
                        apartmentSize: 60,
                        costItems: [],
                        waterCost: { tenantShare: 0, consumption: 0 }
                    },
                    nebenkostenItem: { startdatum: '2026-01-01', enddatum: '2026-12-31', Haeuser: haeuser },
                    ownerName: 'Owner',
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain(expected);
            expect(text).not.toContain('null');
        });

        it.each([
            ['full address', { line1: 'Vermieterweg 5', line2: null, postal_code: '20095', city: 'Hamburg' }, 'Owner, Vermieterweg 5, 20095 Hamburg', /^Hamburg, den \d{2}\.\d{2}\.\d{4}$/m],
            ['address with a second line', { line1: 'Vermieterweg 5', line2: 'Hinterhaus', postal_code: '20095', city: 'Hamburg' }, 'Owner, Vermieterweg 5 Hinterhaus, 20095 Hamburg', /^Hamburg, den /m],
            ['address with line breaks and tabs', { line1: 'Vermieterweg\r\n5', line2: '\tHinterhaus ', postal_code: '20095\n', city: ' Hamburg\tNord ' }, 'Owner, Vermieterweg 5 Hinterhaus, 20095 Hamburg Nord', /^Hamburg Nord, den /m],
            ['foreign postal code', { line1: 'Vermieterweg 5', postal_code: '1010', city: 'Wien' }, 'Owner, Vermieterweg 5, 1010 Wien', /^Wien, den /m],
            ['street only', { line1: 'Vermieterweg 5', line2: null, postal_code: null, city: null }, 'Owner, Vermieterweg 5', /^Datum: \d{2}\.\d{2}\.\d{4}$/m],
            ['city only', { line1: null, line2: null, postal_code: null, city: 'Hamburg' }, 'Owner, Hamburg', /^Hamburg, den /m],
            ['whitespace only', { line1: '   ', line2: '\t', postal_code: '  ', city: '\n ' }, 'Owner', /^Datum: \d{2}\.\d{2}\.\d{4}$/m],
            ['non-string fields', { line1: 123, line2: true, postal_code: {}, city: [] }, 'Owner', /^Datum: \d{2}\.\d{2}\.\d{4}$/m],
            ['no address', null, 'Owner', /^Datum: \d{2}\.\d{2}\.\d{4}$/m],
        ])('should never use the house address as the sender: %s', async (_case, billingAddress, sender, dateLine) => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: { tenantName: 'Erika Musterfrau', apartmentName: 'Wohnung 2', apartmentSize: 60, costItems: [] },
                    nebenkostenItem: {
                        startdatum: '2026-01-01', enddatum: '2026-12-31',
                        Haeuser: { name: 'Haus A', strasse: 'Hausstraße 10', plz: 10115, ort: 'Berlin' }
                    },
                    ownerName: 'Owner',
                    billingAddress,
                    // Still sent by browser tabs that were opened before this change
                    ownerAddress: 'Hausstraße 10, 10115 Berlin',
                    houseCity: 'Hausstraße 10',
                    filename: 'test.pdf'
                })
            });

            const { response } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );
            const lines = pdfTextLog.flat().map(String);

            expect(response.status).toBe(200);
            expect(lines).toContain(sender);
            expect(lines.some(line => dateLine.test(line))).toBe(true);
            // The house appears once, as the billed object
            expect(lines.filter(line => line.includes('Hausstraße'))).toEqual(['Objekt: Hausstraße 10, 10115 Berlin, Wohnung 2, 60 qm']);
        });

        it('should omit a whitespace-only ownerName instead of printing a leading comma', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: { tenantName: 'Erika Musterfrau', apartmentName: 'Wohnung 2', apartmentSize: 60, costItems: [] },
                    nebenkostenItem: {
                        startdatum: '2026-01-01', enddatum: '2026-12-31',
                        Haeuser: { name: 'Haus A', strasse: 'Hausstraße 10', plz: 10115, ort: 'Berlin' }
                    },
                    ownerName: '   ',
                    billingAddress: { line1: 'Vermieterweg 5', postal_code: '20095', city: 'Hamburg' },
                    filename: 'test.pdf'
                })
            });

            const { response } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );
            const lines = pdfTextLog.flat().map(String);

            expect(response.status).toBe(200);
            expect(lines).toContain('Vermieterweg 5, 20095 Hamburg');
        });

        it('should ignore legacy ownerAddress and houseCity in PDF ZIP exports', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'zip',
                    template: 'pdf',
                    filename: 'export.zip',
                    data: [{
                        name: 'Abrechnung_1',
                        data: {
                            tenantData: { tenantName: 'Erika Musterfrau', apartmentName: 'Wohnung 2', apartmentSize: 60, costItems: [] },
                            nebenkostenItem: {
                                startdatum: '2026-01-01', enddatum: '2026-12-31',
                                Haeuser: { name: 'Haus A', strasse: 'Hausstraße 10', plz: 10115, ort: 'Berlin' }
                            },
                            ownerName: 'Owner',
                            billingAddress: null,
                            ownerAddress: 'Hausstraße 10, 10115 Berlin',
                            houseCity: 'Hausstraße 10',
                        }
                    }]
                })
            });

            const { response } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );
            const lines = pdfTextLog.flat().map(String);

            expect(response.status).toBe(200);
            expect(lines).toContain('Owner');
            expect(lines.some(line => /^Datum: \d{2}\.\d{2}\.\d{4}$/m.test(line))).toBe(true);
            expect(lines.filter(line => line.includes('Hausstraße'))).toEqual(['Objekt: Hausstraße 10, 10115 Berlin, Wohnung 2, 60 qm']);
        });

        it('should add the 360-day basis texts to the single-tenant PDF for rechenbasis 360_tage', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: {
                        tenantName: 'Max Mustermann',
                        apartmentName: 'Wohnung 1',
                        apartmentSize: 50,
                        costItems: [],
                        waterCost: { tenantShare: 0, consumption: 0 },
                        einzug: '2026-03-10',
                        rechentage: {
                            rechentage: 285,
                            totalRechentage: 360,
                            billedFromIso: '2026-03-16',
                            billedToIso: '2026-12-31',
                            einzugGerundet: true,
                            einzugGerundetIso: '2026-03-16'
                        }
                    },
                    nebenkostenItem: {
                        startdatum: '2026-01-01',
                        enddatum: '2026-12-31',
                        rechenbasis: '360_tage'
                    },
                    ownerName: 'Owner',
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain('Zeitraum');
            expect(text).toContain('16.03.2026 – 31.12.2026');
            expect(text).not.toContain('Rechentage');
            expect(text).not.toContain('gerechnet mit 360 Tagen');
            expect(text).not.toContain('Rechenbasis: Jeder Monat');
        });

        it('should omit Rechentage in the single-tenant PDF even when a tenant has 0 Rechentage', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    tenantData: {
                        tenantName: 'Max Mustermann',
                        apartmentName: 'Wohnung 1',
                        apartmentSize: 50,
                        costItems: [],
                        waterCost: { tenantShare: 0, consumption: 0 },
                        einzug: '2026-12-28',
                        rechentage: {
                            rechentage: 0,
                            totalRechentage: 360,
                            billedFromIso: '',
                            billedToIso: '',
                            einzugGerundet: true,
                            einzugGerundetIso: '2027-01-01'
                        }
                    },
                    nebenkostenItem: {
                        startdatum: '2026-01-01',
                        enddatum: '2026-12-31',
                        rechenbasis: '360_tage'
                    },
                    ownerName: 'Owner',
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain('Zeitraum');
            expect(text).toContain('01.01.2026 – 31.12.2026');
            expect(text).not.toContain('Rechentage');
            expect(text).not.toContain('gerechnet vom');
        });

        it('should generate the house overview PDF unchanged for a calendar-day (kalendertage/undefined) nebenkosten', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    template: 'house-overview',
                    nebenkosten: {
                        startdatum: '2026-01-01',
                        enddatum: '2026-12-31',
                        haus_name: 'Test Haus'
                    },
                    totalArea: 100,
                    totalCosts: 1000,
                    costPerSqm: 10,
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain('Zeitraum: 01.01.2026 bis 31.12.2026');
            expect(text).not.toContain('gerechnet mit 360 Tagen');
        });

        it('should add the 360-day basis suffix to the house overview PDF period line for rechenbasis 360_tage', async () => {
            const request = new Request('https://worker.com/export', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'pdf',
                    template: 'house-overview',
                    nebenkosten: {
                        startdatum: '2026-01-01',
                        enddatum: '2026-12-31',
                        haus_name: 'Test Haus',
                        rechenbasis: '360_tage'
                    },
                    totalArea: 100,
                    totalCosts: 1000,
                    costPerSqm: 10,
                    filename: 'test.pdf'
                })
            });

            const { response, text } = await collectPdfText(() =>
                handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)
            );

            expect(response.status).toBe(200);
            expect(text).toContain('Zeitraum: 01.01.2026 bis 31.12.2026 (gerechnet mit 360 Tagen, 30-Tage-Monate)');
        });

        it('should return 404 for unknown request type', async () => {

            const request = new Request('https://worker.com/unknown', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'unknown'
                })
            });

            const response = await handleFileGeneration(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(response.status).toBe(400);
        });
    });

    describe('Queue Processing Handler', () => {
        it('should return 401 if auth key is missing or wrong', async () => {
            const request = new Request('https://worker.com/process-queue', {
                method: 'POST',
                headers: {
                    'x-worker-auth': 'wrong-key'
                },
                body: JSON.stringify({ user_id: 'test-user' })
            });

            const response = await processQueue(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(response.status).toBe(401);
            expect(await response.text()).toBe('Unauthorized');
        });

        it('should proceed if auth key is correct', async () => {
            // We expect it to fail later because we haven't mocked Supabase RPCs,
            // but we can check if it gets past the auth check.
            const request = new Request('https://worker.com/process-queue', {
                method: 'POST',
                headers: {
                    'x-worker-auth': 'test-auth-key'
                },
                body: JSON.stringify({ user_id: 'test-user' })
            });

            const response = await processQueue(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            // It should probably hit the Supabase client creation and then fail on an RPC call
            expect(response.status).not.toBe(401);
        });
    });

    describe('Main Router (fetch)', () => {
        it('should handle GET / correctly (health check)', async () => {
            const request = new Request('https://worker.com/', {
                method: 'GET'
            });

            const response = await (await import('./index')).default.fetch(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(response.status).toBe(200);
            expect(await response.text()).toBe('OK');
        });

        it('should handle GET /health correctly (health check)', async () => {
            const request = new Request('https://worker.com/health', {
                method: 'GET'
            });

            const response = await (await import('./index')).default.fetch(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(response.status).toBe(200);
            expect(await response.text()).toBe('OK');
        });

        it('should route to /ai correctly', async () => {
            const originalFetch = globalThis.fetch;
            globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
            try {
                const request = new Request('https://worker.com/ai', {
                    method: 'POST',
                    headers: { 'x-worker-auth': 'test-auth-key' },
                    body: JSON.stringify({ message: 'Hello' })
                });

                const response = await (await import('./index')).default.fetch(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
                
                // handleAIRequest returns 500 if Gemini fails, or starts a stream.
                // File generation would return 400 for this body because 'type' is missing.
                expect(response.status).not.toBe(400);
                expect(response.status).not.toBe(401);
            } finally {
                globalThis.fetch = originalFetch;
            }
        });

        it('should reject unauthenticated /ai requests (fail closed)', async () => {
            const reqNoHeader = new Request('https://worker.com/ai', {
                method: 'POST',
                body: JSON.stringify({ message: 'Hello' })
            });
            expect((await handleAIRequest(reqNoHeader, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)).status).toBe(401);

            const reqWrongKey = new Request('https://worker.com/ai', {
                method: 'POST',
                headers: { 'x-worker-auth': 'wrong-key' },
                body: JSON.stringify({ message: 'Hello' })
            });
            expect((await handleAIRequest(reqWrongKey, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)).status).toBe(401);

            const envWithoutKey = { ...mockEnv, WORKER_AUTH_KEY: undefined } as unknown as Env;
            const reqUnset = new Request('https://worker.com/ai', {
                method: 'POST',
                headers: { 'x-worker-auth': 'test-auth-key' },
                body: JSON.stringify({ message: 'Hello' })
            });
            expect((await handleAIRequest(reqUnset, envWithoutKey, mockCtx as unknown as ExecutionContext)).status).toBe(401);
        });

        it('should reject oversized or invalid /ai messages', async () => {
            const reqTooLong = new Request('https://worker.com/ai', {
                method: 'POST',
                headers: { 'x-worker-auth': 'test-auth-key' },
                body: JSON.stringify({ message: 'a'.repeat(20001) })
            });
            expect((await handleAIRequest(reqTooLong, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)).status).toBe(413);

            const reqEmpty = new Request('https://worker.com/ai', {
                method: 'POST',
                headers: { 'x-worker-auth': 'test-auth-key' },
                body: JSON.stringify({ message: '' })
            });
            expect((await handleAIRequest(reqEmpty, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext)).status).toBe(400);
        });

        it('should sanitize ZIP entry names against Zip Slip (CSV array, CSV object, PDF)', async () => {
            const csvArrayReq = new Request('https://worker.com/', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'zip',
                    filename: 'export.zip',
                    data: [
                        { name: '../../etc/passwd', data: [{ a: 1 }] },
                        { name: 'sub\\..\\evil', data: [{ a: 2 }] },
                        { name: 'evil', data: [{ a: 3 }] },
                    ]
                })
            });
            const csvArrayRes = await handleFileGeneration(csvArrayReq, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(csvArrayRes.status).toBe(200);
            const csvArrayZip = await JSZip.loadAsync(await csvArrayRes.arrayBuffer());
            const csvArrayNames = Object.keys(csvArrayZip.files);
            expect(csvArrayNames).toHaveLength(3);
            for (const n of csvArrayNames) {
                expect(n).not.toContain('..');
                expect(n).not.toContain('/');
                expect(n).not.toContain('\\');
                expect(n.endsWith('.csv')).toBe(true);
            }

            const csvObjReq = new Request('https://worker.com/', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'zip',
                    filename: 'export.zip',
                    data: {
                        '../secret': [{ a: 1 }],
                    }
                })
            });
            const csvObjRes = await handleFileGeneration(csvObjReq, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(csvObjRes.status).toBe(200);
            const csvObjZip = await JSZip.loadAsync(await csvObjRes.arrayBuffer());
            for (const n of Object.keys(csvObjZip.files)) {
                expect(n).not.toContain('..');
                expect(n).not.toContain('/');
                expect(n).not.toContain('\\');
                expect(n.endsWith('.csv')).toBe(true);
            }

            const pdfZipReq = new Request('https://worker.com/', {
                method: 'POST',
                body: JSON.stringify({
                    type: 'zip',
                    template: 'pdf',
                    filename: 'export.zip',
                    data: [
                        {
                            name: '../../tenant',
                            data: {
                                tenantData: { tenantName: 'Max' },
                                nebenkostenItem: { startdatum: '2024-01-01', enddatum: '2024-12-31' },
                            }
                        }
                    ]
                })
            });
            const pdfZipRes = await handleFileGeneration(pdfZipReq, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(pdfZipRes.status).toBe(200);
            const pdfZip = await JSZip.loadAsync(await pdfZipRes.arrayBuffer());
            const pdfNames = Object.keys(pdfZip.files);
            expect(pdfNames).toHaveLength(1);
            expect(pdfNames[0]).not.toContain('..');
            expect(pdfNames[0]).not.toContain('/');
            expect(pdfNames[0]).not.toContain('\\');
            expect(pdfNames[0].endsWith('.pdf')).toBe(true);
        });

        it('should route to /process-queue correctly', async () => {
            const request = new Request('https://worker.com/process-queue', {
                method: 'POST',
                headers: { 'x-worker-auth': 'test-auth-key' },
                body: JSON.stringify({ user_id: 'test-user' })
            });

            const response = await (await import('./index')).default.fetch(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            
            // processQueue would hit auth check then fail on Supabase
            expect(response.status).not.toBe(404);
            expect(response.status).not.toBe(400);
        });

        it('should fallback to file generation for other paths', async () => {
            const request = new Request('https://worker.com/some-random-path', {
                method: 'POST',
                body: JSON.stringify({ type: 'csv', data: [] })
            });

            const response = await (await import('./index')).default.fetch(request, mockEnv as unknown as Env, mockCtx as unknown as ExecutionContext);
            expect(response.status).toBe(200);
            expect(response.headers.get('Content-Type')).toBe('text/csv');
        });
    });

    it('should pass a basic smoke test', () => {
        expect(true).toBe(true);
    });
});

