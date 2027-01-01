import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { handleFileGeneration, SingleTenantPayload, Env } from './index';

// Same jsPDF instrumentation as index.test.ts, but recording where each string lands (page and
// baseline), so a footer drawn below the page edge can be caught without parsing the PDF.
const { textLog } = vi.hoisted(() => ({ textLog: [] as { text: string; y: number; page: number }[] }));

vi.mock('jspdf', async () => {
    const actual = await vi.importActual<typeof import('jspdf')>('jspdf');
    class InstrumentedJsPDF extends actual.jsPDF {
        constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
            super(...args);
            const originalText = (this.text as (...a: unknown[]) => unknown).bind(this);
            (this as unknown as Record<string, unknown>).text = (...args: unknown[]) => {
                textLog.push({
                    text: Array.isArray(args[0]) ? args[0].join(' ') : String(args[0]),
                    y: args[2] as number,
                    page: (this as unknown as { internal: { getCurrentPageInfo(): { pageNumber: number } } })
                        .internal.getCurrentPageInfo().pageNumber,
                });
                return originalText(...args);
            };
        }
    }
    return { ...actual, jsPDF: InstrumentedJsPDF };
});

const PAGE_HEIGHT = 297;
const BOTTOM_MARGIN = 10;

const FOOTER_LABELS = [
    'Betriebskosten gesamt',
    'Wasserverbrauch m³',
    'Gesamt',
    'bereits geleistete Zahlungen',
    'Nachzahlung',
];

const env = {} as Env;
const ctx = { waitUntil: vi.fn() };

function payload(positions: number, costName = (i: number) => `Kostenposition ${i}`): SingleTenantPayload {
    return {
        tenantData: {
            tenantName: 'Erika Beispiel',
            apartmentName: 'Wohnung 1',
            apartmentSize: 72,
            costItems: Array.from({ length: positions }, (_, i) => ({
                costName: costName(i + 1),
                totalCostForItem: 500,
                verteiler: '360 qm',
                pricePerSqm: 1.39,
                tenantShare: 100,
            })),
            vorauszahlungen: 900,
            finalSettlement: 800,
        },
        nebenkostenItem: {
            startdatum: '2025-01-01',
            enddatum: '2025-12-31',
            Haeuser: { name: 'Beispielhaus', strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt' },
        },
        ownerName: 'Max Muster',
        billingAddress: { line1: 'Beispielstraße 2', postal_code: '12345', city: 'Musterstadt' },
    };
}

function request(body: unknown) {
    return new Request('http://localhost/generate', { method: 'POST', body: JSON.stringify(body) });
}

async function renderSingle(data: SingleTenantPayload) {
    textLog.length = 0;
    const response = await handleFileGeneration(request({ type: 'pdf', ...data }), env, ctx);
    expect(response.status).toBe(200);
    return { pageCount: Number(response.headers.get('X-PDF-Page-Count')), log: [...textLog] };
}

function footerOf(log: typeof textLog) {
    const start = log.findIndex(entry => entry.text === 'Betriebskosten gesamt');
    return log.slice(start);
}

function expectFooterOnOnePage(log: typeof textLog, pageCount: number) {
    const footer = footerOf(log);
    for (const label of FOOTER_LABELS) {
        expect(footer.map(entry => entry.text)).toContain(label);
    }
    expect(footer.at(-1)?.text).toMatch(/^Musterstadt, den /);
    expect(new Set(footer.map(entry => entry.page))).toEqual(new Set([pageCount]));
    expect(Math.max(...footer.map(entry => entry.y))).toBeLessThanOrEqual(PAGE_HEIGHT - BOTTOM_MARGIN);
}

describe('Einzelabrechnung: Fußblock nach der Kostentabelle', () => {
    it('bleibt bei wenigen Positionen direkt unter der Tabelle auf Seite 1', async () => {
        const { pageCount, log } = await renderSingle(payload(10));

        expect(pageCount).toBe(1);
        expectFooterOnOnePage(log, 1);
    });

    it('bricht erst um, wenn der Fuß nicht mehr passt (15 passt, 16 nicht)', async () => {
        expect((await renderSingle(payload(15))).pageCount).toBe(1);
        expect((await renderSingle(payload(16))).pageCount).toBe(2);
    });

    it('wandert bei 17 Positionen vollständig auf eine neue Seite', async () => {
        const { pageCount, log } = await renderSingle(payload(17));

        expect(pageCount).toBe(2);
        expectFooterOnOnePage(log, 2);
    });

    it('liegt bei jeder Positionszahl vollständig innerhalb einer Seite', async () => {
        for (let positions = 0; positions <= 60; positions++) {
            const { pageCount, log } = await renderSingle(payload(positions));
            expectFooterOnOnePage(log, pageCount);
        }
    });

    it('bricht auch bei langen, umbrechenden Positionsnamen um', async () => {
        const longName = (i: number) =>
            `Position ${i}: Wartung und Prüfung der gemeinschaftlich genutzten Anlagen einschließlich Nebenarbeiten`;

        for (let positions = 1; positions <= 30; positions++) {
            const { pageCount, log } = await renderSingle(payload(positions, longName));
            expectFooterOnOnePage(log, pageCount);
        }
    });

    it('gilt auch für jede PDF im ZIP-Export', async () => {
        textLog.length = 0;
        const response = await handleFileGeneration(
            request({
                type: 'zip',
                template: 'pdf',
                data: [{ name: 'lang', data: payload(17) }, { name: 'kurz', data: payload(10) }],
            }),
            env,
            ctx,
        );

        expect(response.status).toBe(200);
        expect(response.headers.get('X-PDF-Page-Count')).toBe('3');

        const secondDocumentStart = textLog.findLastIndex(entry => entry.text === 'Jahresabrechnung');
        const firstDocumentEnd = textLog.findIndex(entry => entry.text.startsWith('Musterstadt, den ')) + 1;
        expectFooterOnOnePage(textLog.slice(0, firstDocumentEnd), 2);
        expectFooterOnOnePage(textLog.slice(secondDocumentStart), 1);

        const zip = await JSZip.loadAsync(await response.arrayBuffer());
        expect(Object.keys(zip.files).sort()).toEqual(['kurz.pdf', 'lang.pdf']);
    });
});
