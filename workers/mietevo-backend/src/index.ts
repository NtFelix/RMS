import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import Papa from 'papaparse';
import { GoogleGenAI } from '@google/genai';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { WorkerLogger, ExecutionContext, getPostHogApiKey } from './logger';
import { initTracing, startSpan, endSpan, flushSpans, withSpan, runWithTrace, generateTraceId, SPAN_KINDS, STATUS_CODES } from './tracing';
import { ungzip } from 'pako';
import { PostHog } from 'posthog-node';

// --- Type Definitions ---

export interface Env {
    GEMINI_API_KEY: string;
    SUPABASE_URL: string;
    SUPABASE_SERVICE_ROLE_KEY: string;
    POSTHOG_API_KEY?: string;
    NEXT_PUBLIC_POSTHOG_KEY?: string;
    POSTHOG_HOST?: string;
    RATE_LIMITER: unknown; // Using 'unknown' instead of 'any'
    WORKER_AUTH_KEY?: string;
    [key: string]: unknown;
}

interface AIRequest {
    message: string;
    sessionId?: string;
    context?: unknown; // Use 'unknown' instead of 'any'
}

interface QueueTask {
    msg_id: number;
    read_ct: number;
    enqueued_at: string;
    vt: string;
    message: {
        mail_id: string;
        user_id: string;
        created_at: string;
        dateipfad?: string | null;
    };
}


import { formatCurrency, formatNumberDe, isoToGermanDate, isRechenbasis360, formatPlzOrt } from './utils';

// --- Constants ---
const QUEUE_VISIBILITY_TIMEOUT = 60;
const MAX_AI_MESSAGE_LENGTH = 20_000;
const MAX_AI_CONTEXT_LENGTH = 50_000;

// --- PDF Generation Functions (Preserved) ---

// How a tenant's Rechentage came about on the 360-day basis ("30/360"), for the settlement's
// explanation of its distribution key (BGH VIII ZR 84/07). Mirrors (a subset of) the app's
// RechentageDetails (types/optimized-betriebskosten.ts); this worker cannot import app types.
interface TenantDataRechentage {
    rechentage: number;
    totalRechentage: number;
    billedFromIso: string;
    billedToIso: string;
    einzugGerundet?: boolean;
    auszugGerundet?: boolean;
    einzugGerundetIso?: string;
    auszugGerundetIso?: string;
}

interface TenantData {
    apartmentName?: string;
    apartmentSize?: number;
    tenantName?: string;
    costItems?: {
        costName: string;
        totalCostForItem: number;
        verteiler?: string;
        pricePerSqm?: number;
        tenantShare: number;
    }[];
    waterCost?: {
        tenantShare: number;
        consumption: number;
    };
    vorauszahlungNextYear?: number;
    vorauszahlungen?: number;
    finalSettlement?: number;
    recommendedPrepayment?: number;
    /** Tenant's raw move-in / move-out date, only needed to explain 360-basis rounding */
    einzug?: string | null;
    auszug?: string | null;
    /** Set on the 360-day basis ('360_tage'); daysOccupied above is then Rechentage */
    rechentage?: TenantDataRechentage;
}

interface NebenkostenItem {
    startdatum: string;
    enddatum: string;
    Haeuser?: {
        name: string;
        strasse?: string | null;
        plz?: number | string | null;
        ort?: string | null;
    };
    zaehlerkosten?: Record<string, number>;
    zaehlerverbrauch?: Record<string, number>;
    /** '360_tage' switches the settlement to the 30/360 basis; see isRechenbasis360 */
    rechenbasis?: 'kalendertage' | '360_tage';
}

export interface SingleTenantPayload {
    tenantData: TenantData;
    nebenkostenItem: NebenkostenItem;
    ownerName?: string;
    billingAddress?: {
        line1?: string | null;
        line2?: string | null;
        city?: string | null;
        postal_code?: string | null;
    } | null;
}

export function generateSingleTenantPDF(doc: jsPDF, payload: SingleTenantPayload) {
    const { tenantData, nebenkostenItem, ownerName, billingAddress } = payload;
    let startY = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const tableWidth = pageWidth - 40;

    // Only the landlord's own address may appear as the sender. Without one, the address and the
    // place stay empty: the address of the house (`Haeuser`) is the billed object, not the sender.
    const adresse = billingAddress && typeof billingAddress === 'object' && !Array.isArray(billingAddress)
        ? billingAddress
        : null;
    const bereinigeZeile = (wert: unknown): string =>
        typeof wert === 'string' ? wert.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
    const strasse = [adresse?.line1, adresse?.line2].map(bereinigeZeile).filter(Boolean).join(' ');
    const ort = bereinigeZeile(adresse?.city);
    const plzOrt = [bereinigeZeile(adresse?.postal_code), ort].filter(Boolean).join(' ');

    // 1. Absender einzeilig links oben mit mehr Raum zum Atmen
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(40, 40, 40);
    const senderLine = [bereinigeZeile(ownerName), strasse, plzOrt].filter(Boolean).join(', ');
    doc.text(senderLine, 20, startY);
    startY += 18;

    // 2. Zentrierter Titelblock (Überschrift + Zeitraum)
    doc.setFontSize(17);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("Jahresabrechnung", pageWidth / 2, startY, { align: "center" });
    startY += 8.5;

    doc.setFontSize(14);
    doc.setFont("helvetica", "normal");
    doc.text("Zeitraum", pageWidth / 2, startY, { align: "center" });
    startY += 6.5;

    doc.setFontSize(12);
    const startDate = (tenantData.rechentage?.billedFromIso && tenantData.rechentage.billedFromIso.trim() !== '')
        ? tenantData.rechentage.billedFromIso
        : nebenkostenItem.startdatum;
    const endDate = (tenantData.rechentage?.billedToIso && tenantData.rechentage.billedToIso.trim() !== '')
        ? tenantData.rechentage.billedToIso
        : nebenkostenItem.enddatum;
    const zeitraumDates = `${isoToGermanDate(startDate)} – ${isoToGermanDate(endDate)}`;
    doc.text(zeitraumDates, pageWidth / 2, startY, { align: "center" });
    startY += 12;

    // 3. Objekt & Mieter
    // Address only (street, PLZ Ort); the internal house name is irrelevant for the billing
    // and often repeats the street. It is only used as a fallback when no address data exists.
    const haus = nebenkostenItem.Haeuser;
    const objekt = [haus?.strasse?.trim(), formatPlzOrt(haus?.plz, haus?.ort)]
        .filter(Boolean).join(', ') || haus?.name?.trim() || 'N/A';
    const addressParts = [
        objekt,
        tenantData.apartmentName,
        tenantData.apartmentSize != null
            ? `${tenantData.apartmentSize.toLocaleString('de-DE', { maximumFractionDigits: 2 })} qm`
            : '',
    ].filter(Boolean);

    const propertyDetails = `Objekt: ${addressParts.join(', ')}`;
    const propertyLines = doc.splitTextToSize(propertyDetails, tableWidth);
    doc.text(propertyLines, 20, startY);
    startY += propertyLines.length * 5.5;

    const tenantDetails = `Mieter: ${tenantData.tenantName}`;
    doc.text(tenantDetails, 20, startY);
    startY += 10;

    // 4. Tabelle
    const tableColumn = ["Leistungsart", "Gesamtkosten\nIn €", "Verteiler\nEinheit/ qm", "Kosten\nPro qm", "Kostenanteil\nIn €"];
    const tableRows: unknown[][] = [];

    if (tenantData.costItems) {
        tenantData.costItems.forEach((item: {
            costName: string;
            totalCostForItem: number;
            verteiler?: string;
            pricePerSqm?: number;
            tenantShare: number;
        }) => {
            let verteilerVal = item.verteiler ? String(item.verteiler).replace(/m²|qm/gi, '').trim() : '';
            if (!verteilerVal || verteilerVal === '-') {
                verteilerVal = 'Rechnung';
            }

            tableRows.push([
                item.costName,
                formatCurrency(item.totalCostForItem),
                verteilerVal,
                item.pricePerSqm ? formatNumberDe(item.pricePerSqm, 2) : '',
                formatCurrency(item.tenantShare)
            ]);
        });
    }

    autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: startY,
        theme: 'plain',
        headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
            lineWidth: { bottom: 0.3 },
            lineColor: [0, 0, 0],
            cellPadding: { top: 2.5, bottom: 3, left: 1, right: 1 }
        },
        styles: {
            fontSize: 9,
            cellPadding: { top: 2, bottom: 2, left: 1, right: 1 },
            lineWidth: 0,
            textColor: [0, 0, 0]
        },
        bodyStyles: {
            lineWidth: { bottom: 0.1 },
            lineColor: [0, 0, 0]
        },
        columnStyles: {
            0: { halign: 'left' },
            1: { halign: 'right' },
            2: { halign: 'right' },
            3: { halign: 'right' },
            4: { halign: 'right' }
        },
        willDrawCell: function (data: unknown) {
            const d = data as { section: string; column: { index: number }; cell: { styles: { halign: string } } };
            if (d.section === 'head' && d.column.index >= 1) {
                d.cell.styles.halign = 'right';
            }
        },
        tableWidth: tableWidth,
        margin: { left: 20, right: 20 }
    });

    const tableFinalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY;
    startY = typeof tableFinalY === 'number' ? tableFinalY + 6 : startY + 10;

    const sumOfTotalCostForItem = tenantData.costItems ? tenantData.costItems.reduce((sum: number, item: { totalCostForItem: number }) => sum + item.totalCostForItem, 0) : 0;
    const sumOfTenantSharesFromCostItems = tenantData.costItems ? tenantData.costItems.reduce((sum: number, item: { tenantShare: number }) => sum + item.tenantShare, 0) : 0;

    const leftMargin = 20;
    const col1Start = leftMargin;
    const col3Start = leftMargin + (tableWidth * 0.45);
    const col4Start = leftMargin + (tableWidth * 0.65);
    const col5End = leftMargin + tableWidth;

    // 5. Betriebskosten gesamt (ohne Doppelpunkt)
    startY += 4;
    doc.setFontSize(9.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);

    doc.text("Betriebskosten gesamt", col1Start, startY, { align: 'left' });
    doc.text(formatCurrency(sumOfTotalCostForItem), col3Start + 15.65, startY, { align: 'right' });
    doc.text(formatCurrency(sumOfTenantSharesFromCostItems), col5End, startY, { align: 'right' });

    // 6. Wasserverbrauch / Wasserkosten
    startY += 10;
    const tenantWaterShare = tenantData.waterCost?.tenantShare || 0;
    const tenantWaterConsumption = tenantData.waterCost?.consumption || 0;
    const pricePerCubicMeterCalc = tenantWaterConsumption > 0 ? tenantWaterShare / tenantWaterConsumption : 0;

    doc.setFont("helvetica", "normal");
    doc.text("Wasserverbrauch m³", col1Start, startY, { align: 'left' });
    doc.text(formatNumberDe(tenantWaterConsumption, 2), col3Start + 15.65, startY, { align: 'right' });
    doc.text(`${formatNumberDe(pricePerCubicMeterCalc, 2)}/ m3`, col4Start + 15, startY, { align: 'right' });
    doc.text(formatCurrency(tenantWaterShare), col5End, startY, { align: 'right' });

    // 7. Gesamt, bereits geleistete Zahlungen, Nachzahlung / Guthaben
    startY += 14;
    const totalTenantCosts = sumOfTenantSharesFromCostItems + tenantWaterShare;
    doc.setFont("helvetica", "bold");
    doc.text("Gesamt", col1Start, startY, { align: 'left' });
    doc.text(formatCurrency(totalTenantCosts), col5End, startY, { align: 'right' });

    startY += 8;
    doc.setFont("helvetica", "normal");
    doc.text("bereits geleistete Zahlungen", col1Start, startY, { align: 'left' });
    doc.text(formatCurrency(tenantData.vorauszahlungen || 0), col5End, startY, { align: 'right' });

    startY += 8;
    const isPositiveSettlement = (tenantData.finalSettlement || 0) >= 0;
    const settlementLabel = isPositiveSettlement ? "Nachzahlung" : "Guthaben";
    const settlementAmount = Math.abs(tenantData.finalSettlement || 0);
    doc.setFont("helvetica", "bold");
    doc.text(settlementLabel, col1Start, startY, { align: 'left' });
    doc.text(formatCurrency(settlementAmount), col5End, startY, { align: 'right' });

    // 8. Datum unten
    startY += 26;
    const today = new Date();
    const formattedToday = today.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    doc.setFont("helvetica", "normal");
    doc.text(ort ? `${ort}, den ${formattedToday}` : `Datum: ${formattedToday}`, col1Start, startY);
}

const ZAEHLER_CONFIG = {
    wasser_kalt: { label: 'Kaltwasser', einheit: 'm³' },
    wasser_warm: { label: 'Warmwasser', einheit: 'm³' },
    strom: { label: 'Strom', einheit: 'kWh' },
    gas: { label: 'Gas', einheit: 'kWh' },
    heizung: { label: 'Heizung', einheit: 'kWh' },
};

export interface HouseOverviewPayload {
    nebenkosten: {
        startdatum: string;
        enddatum: string;
        haus_name?: string;
        anzahlWohnungen?: number;
        anzahlMieter?: number;
        nebenkostenart?: string[];
        betrag?: (number | null)[];
        zaehlerkosten?: Record<string, number>;
        zaehlerverbrauch?: Record<string, number>;
        /** '360_tage' switches the settlement to the 30/360 basis; see isRechenbasis360 */
        rechenbasis?: 'kalendertage' | '360_tage';
    };
    totalArea: number;
    totalCosts: number;
    costPerSqm: number;
}

function generateHouseOverviewPDF(doc: jsPDF, payload: HouseOverviewPayload) {
    const { nebenkosten, totalArea, totalCosts, costPerSqm } = payload;
    let startY = 20;
    const is360 = isRechenbasis360(nebenkosten);

    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Kostenaufstellung - Betriebskosten", 20, startY);
    startY += 10;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    if (is360) {
        const zeitraumText = `Zeitraum: ${isoToGermanDate(nebenkosten.startdatum)} bis ${isoToGermanDate(nebenkosten.enddatum)} (gerechnet mit 360 Tagen, 30-Tage-Monate)`;
        const maxTextWidth = doc.internal.pageSize.getWidth() - 40;
        const zeitraumLines = doc.splitTextToSize(zeitraumText, maxTextWidth);
        doc.text(zeitraumLines, 20, startY);
        startY += zeitraumLines.length * 6;
    } else {
        doc.text(`Zeitraum: ${isoToGermanDate(nebenkosten.startdatum)} bis ${isoToGermanDate(nebenkosten.enddatum)}`, 20, startY);
        startY += 6;
    }
    if (nebenkosten.haus_name) {
        doc.text(`Haus: ${nebenkosten.haus_name}`, 20, startY);
        startY += 6;
    }
    startY += 10;

    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Übersicht", 20, startY);
    startY += 8;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Gesamtfläche: ${totalArea} m²`, 20, startY);
    startY += 6;
    doc.text(`Anzahl Wohnungen: ${nebenkosten.anzahlWohnungen || 0}`, 20, startY);
    startY += 6;
    doc.text(`Anzahl Mieter: ${nebenkosten.anzahlMieter || 0}`, 20, startY);
    startY += 6;
    doc.text(`Gesamtkosten: ${formatCurrency(totalCosts)}`, 20, startY);
    startY += 6;
    doc.text(`Kosten pro m²: ${formatCurrency(costPerSqm)}`, 20, startY);
    startY += 15;

    const tableData = nebenkosten.nebenkostenart?.map((art: string, index: number) => [
        (index + 1).toString(),
        art || '-',
        formatCurrency(nebenkosten.betrag?.[index] || null),
        nebenkosten.betrag?.[index] && totalArea > 0
            ? formatCurrency((nebenkosten.betrag[index] || 0) / totalArea)
            : '-'
    ]) || [];

    tableData.push([
        '',
        'Gesamtkosten',
        formatCurrency(totalCosts),
        formatCurrency(costPerSqm)
    ]);

    autoTable(doc, {
        head: [['Pos.', 'Leistungsart', 'Gesamtkosten', 'Kosten pro m²']],
        body: tableData,
        startY: startY,
        theme: 'plain',
        headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
            lineWidth: { bottom: 0.3 },
            lineColor: [0, 0, 0]
        },
        styles: {
            fontSize: 9,
            cellPadding: 3,
            lineWidth: 0
        },
        bodyStyles: {
            lineWidth: { bottom: 0.1 },
            lineColor: [0, 0, 0]
        },
        columnStyles: {
            0: { halign: 'left' },
            1: { halign: 'left' },
            2: { halign: 'right' },
            3: { halign: 'right' },
        },
        tableWidth: doc.internal.pageSize.getWidth() - 40,
        margin: { left: 20, right: 20 },
        didParseCell: function (data: unknown) {
            const d = data as {
                row: { index: number };
                section: string;
                column: { index: number };
                cell: { styles: { fontStyle: string; fillColor: number[]; halign: string } };
            };
            if (d.row.index === tableData.length - 1) {
                d.cell.styles.fontStyle = 'bold';
                d.cell.styles.fillColor = [248, 248, 248];
            }
            if (d.section === 'head') {
                if (d.column.index === 2 || d.column.index === 3) {
                    d.cell.styles.halign = 'right';
                } else {
                    d.cell.styles.halign = 'left';
                }
            }
        }
    });

    if (nebenkosten.zaehlerkosten && Object.keys(nebenkosten.zaehlerkosten).length > 0) {
        let meterY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY + 15;

        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("Zählerkosten", 20, meterY);
        meterY += 8;

        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");

        Object.entries(nebenkosten.zaehlerkosten).forEach(([typ, kosten]) => {
            const config = (ZAEHLER_CONFIG as Record<string, { label: string; einheit: string }>)[typ] || { label: typ, einheit: 'm³' };
            const label = config.label;
            const einheit = config.einheit;
            const verbrauch = nebenkosten.zaehlerverbrauch?.[typ];

            doc.text(`${label}: ${formatCurrency(kosten as number)}`, 20, meterY);
            meterY += 5;
            if (typeof verbrauch === 'number') {
                doc.text(`  Verbrauch: ${verbrauch} ${einheit}`, 20, meterY);
                meterY += 5;
                if (verbrauch > 0) {
                    doc.text(`  Kosten pro ${einheit}: ${formatCurrency((kosten as number) / verbrauch)}`, 20, meterY);
                    meterY += 5;
                }
            }
            meterY += 2;
        });
    }
}

// --- Kautionsabrechnung (Phase 4) ---

export type KautionAbrechnungArt = 'zwischen' | 'end';

export interface KautionAbrechnungBewegung {
    wertstellung?: string | null;
    bewegungsart?: string | null;
    betrag?: number | null;
    kategorie?: string | null;
    grund?: string | null;
    zinszeitraum_von?: string | null;
    zinszeitraum_bis?: string | null;
    saldo_nach_buchung?: number | null;
}

/** Form of `get_kaution_abrechnung` (contract, phase 4). Every text in it is untrusted. */
export interface KautionAbrechnungPayload {
    art: KautionAbrechnungArt;
    regelwerk_version?: number;
    stichtag?: string | null;
    organisation?: { name?: string | null } | null;
    mieter?: { name?: string | null; auszug?: string | null } | null;
    objekt?: { haus?: string | null; wohnung?: string | null } | null;
    kaution?: {
        kautionsart?: string | null;
        soll_betrag?: number | null;
        zinsmethode?: string | null;
        getrennt_angelegt?: boolean | null;
    } | null;
    konto?: {
        summe_einzahlungen?: number | null;
        summe_zinsgutschriften?: number | null;
        summe_auszahlungen?: number | null;
        summe_abzuege?: number | null;
        kontostand?: number | null;
    } | null;
    abzuege?: { kategorie?: string | null; anzahl?: number | null; summe?: number | null }[] | null;
    zinsen_offen?: { moeglich?: boolean | null; betrag?: number | null; grund?: string | null } | null;
    betrag_inkl_zinsen?: number | null;
    einbehalt?: { grund?: string | null; seit?: string | null; liegedauer_tage?: number | null } | null;
    bewegungen: KautionAbrechnungBewegung[];
    storniert_anzahl?: number | null;
}

export type KautionAbrechnungParseErgebnis =
    | { ok: true; payload: KautionAbrechnungPayload }
    | { ok: false; error: string };

const KAUTION_ABRECHNUNG_MAX_BEWEGUNGEN = 2000;
const KAUTION_ABRECHNUNG_ART_LABELS: Record<string, string> = { barkaution: 'Barkaution', sparbuch: 'Sparbuch' };
const KAUTION_ABRECHNUNG_ABZUG_LABELS: Record<string, string> = {
    schaden: 'Schäden',
    mietrueckstand: 'Mietrückstand',
    nebenkosten: 'Nebenkosten',
    sonstiges: 'Sonstiges',
};
const KAUTION_ABRECHNUNG_ZINSMETHODE_LABELS: Record<string, string> = {
    act_365: 'act/365',
    act_360: 'act/360',
    '30_360': '30/360',
};

// Die eingebaute Helvetica von jsPDF kann nur WinAnsi (cp1252): ASCII, Latin-1 und die Sonderzeichen unten. Alles andere würde
// verfälscht oder gar nicht gezeichnet.
const WINANSI_SONDERZEICHEN = new Set(Array.from('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'));
// Buchstaben ohne Zerlegung in Grundbuchstabe und Akzent (NFD hilft dort nicht)
const ERSATZ_BUCHSTABEN: Record<string, string> = {
    'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ħ': 'h', 'Ħ': 'H', 'ı': 'i', 'İ': 'I', 'ŧ': 't', 'Ŧ': 'T',
    'ĳ': 'ij', 'Ĳ': 'IJ', 'ŀ': 'l', 'Ŀ': 'L', 'ŉ': 'n', 'ſ': 's', 'ŋ': 'n', 'Ŋ': 'N',
};

// Macht einen Text mit WinAnsi darstellbar: Akzente werden entfernt (ć -> c, ş -> s, ğ -> g), einzelne Buchstaben ersetzt (ł -> l),
// alles Übrige (z. B. kyrillisch) wird zu '?'. Lieber ein lesbarer Ersatz als ein verfälschter Name in einem Dokument.
function machePdfDarstellbar(text: string): string {
    return Array.from(text).map(zeichen => {
        if (/\p{M}/u.test(zeichen)) return '';
        const code = zeichen.codePointAt(0) ?? 0;
        if (code <= 0xFF || WINANSI_SONDERZEICHEN.has(zeichen)) return zeichen;
        const ersatz = ERSATZ_BUCHSTABEN[zeichen];
        if (ersatz !== undefined) return ersatz;
        const ohneAkzent = zeichen.normalize('NFD').replace(/\p{M}/gu, '');
        return ohneAkzent !== zeichen && /^[\u0020-\u007E]+$/.test(ohneAkzent) ? ohneAkzent : '?';
    }).join('');
}

// Entfernt Steuerzeichen, macht Zeilenumbrüche zu Leerzeichen, fasst Leerzeichen zusammen, macht den Text darstellbar und kürzt.
// Nicht-Strings ergeben einen leeren Text. Der Text wird nie als Markup interpretiert.
function bereinigeText(wert: unknown, maxLaenge: number): string {
    if (typeof wert !== 'string') return '';
    const bereinigt = wert
        .replace(/[\r\n\t\v\f\u0085\u2028\u2029]/g, ' ')
        .replace(/[\u0000-\u0008\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    return Array.from(machePdfDarstellbar(bereinigt)).slice(0, maxLaenge).join('');
}

// Wählt das Anzeigelabel für einen bekannten Schlüssel; unbekannte Werte werden als Text angezeigt.
function bereinigteAuswahl(wert: unknown, labels: Record<string, string>, maxLaenge: number): string {
    const schluessel = bereinigeText(wert, maxLaenge);
    if (schluessel && Object.prototype.hasOwnProperty.call(labels, schluessel)) return labels[schluessel];
    return schluessel || '-';
}

function bereinigeZahl(wert: unknown): number | null {
    return typeof wert === 'number' && Number.isFinite(wert) ? wert : null;
}

function formatiereGeld(wert: unknown): string {
    return formatCurrency(bereinigeZahl(wert));
}

// Zugang '+', Abgang '-'. Der Betrag kommt ohne Vorzeichen aus der Nutzlast, das Vorzeichen folgt aus bewegungsart.
// zugang = null: ohne Vorzeichen.
function formatiereBewegungsbetrag(wert: unknown, zugang: boolean | null): string {
    const zahl = bereinigeZahl(wert);
    if (zahl === null) return '-';
    if (zugang === null) return formatCurrency(zahl);
    return `${zugang ? '+' : '-'}${formatCurrency(Math.abs(zahl))}`;
}

// YYYY-MM-DD wird zu TT.MM.JJJJ. Alles andere, auch ungültige Kalenderdaten, ergibt '-'.
function formatiereDatum(wert: unknown): string {
    if (typeof wert !== 'string') return '-';
    const treffer = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert.trim());
    if (!treffer) return '-';
    const [, jahr, monat, tag] = treffer;
    const datum = new Date(Date.UTC(Number(jahr), Number(monat) - 1, Number(tag)));
    if (datum.getUTCMonth() !== Number(monat) - 1 || datum.getUTCDate() !== Number(tag)) return '-';
    return `${tag}.${monat}.${jahr}`;
}

// Ende eines Zinszeitraums für die Anzeige: die Datenbank liefert es exklusiv (Zeitraum [von, bis), der Tag "bis" zählt nicht),
// die App zeigt es einschließend (bis minus 1 Tag). Das PDF muss denselben Zeitraum nennen wie die App. Ungültig ergibt '-'.
function formatiereZeitraumEnde(bisExklusiv: unknown): string {
    if (typeof bisExklusiv !== 'string') return '-';
    const treffer = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bisExklusiv.trim());
    if (!treffer) return '-';
    const datum = new Date(Date.UTC(Number(treffer[1]), Number(treffer[2]) - 1, Number(treffer[3])));
    if (datum.getUTCMonth() !== Number(treffer[2]) - 1 || datum.getUTCDate() !== Number(treffer[3])) return '-';
    datum.setUTCDate(datum.getUTCDate() - 1);
    return formatiereDatum(datum.toISOString().slice(0, 10));
}

// Prüft die Form der Nutzlast. Texte und Zahlen werden erst beim Rendern bereinigt.
export function parseKautionAbrechnungPayload(data: unknown): KautionAbrechnungParseErgebnis {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        return { ok: false, error: 'Ungültige Nutzlast: erwartet ein Objekt' };
    }
    const obj = data as Record<string, unknown>;
    if (obj.art !== 'zwischen' && obj.art !== 'end') {
        return { ok: false, error: "Ungültige Nutzlast: 'art' muss 'zwischen' oder 'end' sein" };
    }
    if (!Array.isArray(obj.bewegungen)) {
        return { ok: false, error: "Ungültige Nutzlast: 'bewegungen' muss ein Array sein" };
    }
    if (obj.bewegungen.length > KAUTION_ABRECHNUNG_MAX_BEWEGUNGEN) {
        return { ok: false, error: `Ungültige Nutzlast: höchstens ${KAUTION_ABRECHNUNG_MAX_BEWEGUNGEN} Bewegungen erlaubt` };
    }
    if (!obj.bewegungen.every((b: unknown) => typeof b === 'object' && b !== null && !Array.isArray(b))) {
        return { ok: false, error: 'Ungültige Nutzlast: jede Bewegung muss ein Objekt sein' };
    }
    return { ok: true, payload: obj as unknown as KautionAbrechnungPayload };
}

export function generateKautionAbrechnungPDF(doc: jsPDF, payload: KautionAbrechnungPayload) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const tableWidth = pageWidth - 40;
    const inhaltUnten = pageHeight - 25;
    const istEnd = payload.art === 'end';

    const organisation: NonNullable<KautionAbrechnungPayload['organisation']> = payload.organisation ?? {};
    const mieter: NonNullable<KautionAbrechnungPayload['mieter']> = payload.mieter ?? {};
    const objekt: NonNullable<KautionAbrechnungPayload['objekt']> = payload.objekt ?? {};
    const kaution: NonNullable<KautionAbrechnungPayload['kaution']> = payload.kaution ?? {};
    const konto: NonNullable<KautionAbrechnungPayload['konto']> = payload.konto ?? {};
    const zinsen: NonNullable<KautionAbrechnungPayload['zinsen_offen']> = payload.zinsen_offen ?? {};
    const einbehalt = payload.einbehalt ?? null;
    const zinsenBetrag = bereinigeZahl(zinsen.betrag) ?? 0;
    const zinsenMoeglich = zinsen.moeglich === true && zinsenBetrag > 0;

    // Seitenumbruch, wenn der nächste Block (Höhe in mm) nicht mehr auf die Seite passt.
    const platzFuer = (y: number, hoehe: number): number => {
        if (y + hoehe <= inhaltUnten) return y;
        doc.addPage();
        return 20;
    };

    let y = 20;
    const schreibeAbsatz = (text: string) => {
        const zeilen = doc.splitTextToSize(text, tableWidth) as string[];
        doc.text(zeilen, 20, y);
        y += zeilen.length * 5.5;
    };

    // 1. Titel und Kopf
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text(istEnd ? 'Endabrechnung Mietkaution' : 'Zwischenabrechnung Mietkaution', 20, y);
    y += 10;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    const objektText = [bereinigeText(objekt.haus, 200), bereinigeText(objekt.wohnung, 200)].filter(Boolean).join(', ');
    const kopfZeilen: string[] = [
        `Vermieter/Verwaltung: ${bereinigeText(organisation.name, 200) || '-'}`,
        `Mieter: ${bereinigeText(mieter.name, 200) || '-'}`,
        `Objekt: ${objektText || '-'}`,
    ];
    const auszug = formatiereDatum(mieter.auszug);
    if (auszug !== '-') kopfZeilen.push(`Auszug: ${auszug}`);
    kopfZeilen.push(
        `Stichtag: ${formatiereDatum(payload.stichtag)}`,
        `Kautionsart: ${bereinigteAuswahl(kaution.kautionsart, KAUTION_ABRECHNUNG_ART_LABELS, 40)}`,
        `Soll-Betrag: ${formatiereGeld(kaution.soll_betrag)}`,
        `Zinsmethode: ${bereinigteAuswahl(kaution.zinsmethode, KAUTION_ABRECHNUNG_ZINSMETHODE_LABELS, 20)}`,
    );
    kopfZeilen.forEach(zeile => schreibeAbsatz(zeile));

    // 2. Kontoauszug
    y += 6;
    y = platzFuer(y, 30);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Kontoauszug', 20, y);
    y += 4;

    const kontoauszugZeile = (b: KautionAbrechnungBewegung): string[] => {
        const art = bereinigeText(b.bewegungsart, 40);
        let bezeichnung: string;
        let zugang: boolean | null;
        if (art === 'einzahlung') {
            bezeichnung = 'Einzahlung';
            zugang = true;
        } else if (art === 'zinsgutschrift') {
            const von = formatiereDatum(b.zinszeitraum_von);
            const bis = formatiereZeitraumEnde(b.zinszeitraum_bis);
            bezeichnung = von !== '-' && bis !== '-' ? `Zinsgutschrift (${von} – ${bis})` : 'Zinsgutschrift';
            zugang = true;
        } else if (art === 'auszahlung') {
            bezeichnung = 'Auszahlung';
            zugang = false;
        } else if (art === 'abzug') {
            const kategorie = bereinigteAuswahl(b.kategorie, KAUTION_ABRECHNUNG_ABZUG_LABELS, 40);
            bezeichnung = kategorie !== '-' ? `Abzug (${kategorie})` : 'Abzug';
            zugang = false;
        } else {
            bezeichnung = art || '-';
            zugang = null;
        }
        return [
            formatiereDatum(b.wertstellung),
            bezeichnung,
            formatiereBewegungsbetrag(b.betrag, zugang),
            formatiereGeld(b.saldo_nach_buchung),
            bereinigeText(b.grund, 500) || '-',
        ];
    };

    const kontoauszugZeilen = payload.bewegungen.map(kontoauszugZeile);
    autoTable(doc, {
        head: [['Datum', 'Art', 'Betrag', 'Saldo', 'Grund']],
        body: kontoauszugZeilen.length > 0 ? kontoauszugZeilen : [['', 'Keine Buchungen vorhanden', '', '', '']],
        startY: y,
        theme: 'plain',
        headStyles: {
            fillColor: [255, 255, 255],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
            lineWidth: { bottom: 0.3 },
            lineColor: [0, 0, 0],
            cellPadding: { top: 2.5, bottom: 3, left: 1, right: 1 }
        },
        styles: {
            fontSize: 9,
            cellPadding: { top: 2, bottom: 2, left: 1, right: 1 },
            lineWidth: 0,
            textColor: [0, 0, 0]
        },
        bodyStyles: {
            lineWidth: { bottom: 0.1 },
            lineColor: [0, 0, 0]
        },
        columnStyles: {
            0: { cellWidth: 22, halign: 'left' },
            1: { cellWidth: 40, halign: 'left' },
            2: { cellWidth: 24, halign: 'right' },
            3: { cellWidth: 24, halign: 'right' },
            4: { halign: 'left' },
        },
        tableWidth: tableWidth,
        margin: { left: 20, right: 20, bottom: 25 }
    });

    const kontoauszugEnde = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY;
    y = typeof kontoauszugEnde === 'number' ? kontoauszugEnde + 10 : y + 10;

    // 3. Zusammenfassung (nicht am Seitenende zerreißen)
    const zeileZusammenfassung = (label: string, wert: string, fett: boolean) => {
        doc.setFont('helvetica', fett ? 'bold' : 'normal');
        const labelZeilen = doc.splitTextToSize(label, tableWidth - 35) as string[];
        doc.text(labelZeilen, 20, y);
        doc.text(wert, pageWidth - 20, y, { align: 'right' });
        y += labelZeilen.length * 5.5;
    };

    const zusammenfassung: { label: string; wert: string; fett: boolean }[] = [
        { label: 'Einzahlungen', wert: formatiereGeld(konto.summe_einzahlungen), fett: false },
        { label: 'Zinsgutschriften', wert: formatiereGeld(konto.summe_zinsgutschriften), fett: false },
    ];
    const abzuege = Array.isArray(payload.abzuege) ? payload.abzuege : [];
    abzuege.forEach(abzug => {
        const kategorie = bereinigteAuswahl(abzug?.kategorie, KAUTION_ABRECHNUNG_ABZUG_LABELS, 40);
        const anzahl = bereinigeZahl(abzug?.anzahl);
        const anzahlText = anzahl !== null ? ` (${anzahl} ${anzahl === 1 ? 'Buchung' : 'Buchungen'})` : '';
        zusammenfassung.push({
            label: `Abzüge ${kategorie === '-' ? 'ohne Kategorie' : kategorie}${anzahlText}`,
            wert: formatiereGeld(abzug?.summe),
            fett: false,
        });
    });
    zusammenfassung.push(
        { label: 'Abzüge gesamt', wert: formatiereGeld(konto.summe_abzuege), fett: false },
        { label: 'Auszahlungen', wert: formatiereGeld(konto.summe_auszahlungen), fett: false },
        { label: 'Noch auf dem Kautionskonto', wert: formatiereGeld(konto.kontostand), fett: true },
    );

    const zusammenfassungHinweise: string[] = [];
    if (zinsenMoeglich) {
        zusammenfassung.push(
            { label: 'Noch nicht gutgeschriebene Zinsen bis zum Stichtag (Berechnung, brutto)', wert: formatiereGeld(zinsenBetrag), fett: false },
            { label: 'Betrag inkl. Zinsen', wert: formatiereGeld(payload.betrag_inkl_zinsen), fett: false },
        );
        zusammenfassungHinweise.push('Zinsen brutto berechnet, ohne Steuern und Gebühren.');
    } else if (zinsen.moeglich === false && zinsen.grund === 'ZEITRAUM_ZU_LANG') {
        zusammenfassungHinweise.push('Hinweis: Der Zinszeitraum ist länger als 3660 Tage (etwa zehn Jahre). Zinsen bis zum Stichtag wurden nicht berechnet und sind in den Beträgen nicht enthalten.');
    } else if (zinsen.moeglich === false) {
        zusammenfassungHinweise.push('Hinweis: Für diese Kaution ist kein Zinssatz hinterlegt. Zinsen bis zum Stichtag wurden nicht berechnet.');
    }

    y = platzFuer(y, 14 + (zusammenfassung.length + zusammenfassungHinweise.length) * 6);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Zusammenfassung', 20, y);
    y += 8;
    doc.setFontSize(10);
    zusammenfassung.forEach(z => zeileZusammenfassung(z.label, z.wert, z.fett));
    doc.setFont('helvetica', 'normal');
    zusammenfassungHinweise.forEach(hinweis => schreibeAbsatz(hinweis));

    // 4. Einbehalt (beide Arten; die Datenbank liefert ihn nur bei Guthaben) oder auszuzahlender Restbetrag (Endabrechnung ohne Einbehalt)
    const kontostand = bereinigeZahl(konto.kontostand) ?? 0;
    if (einbehalt) {
        const grundText = `Grund: ${bereinigeText(einbehalt.grund, 500) || '-'}`;
        const grundZeilen = doc.splitTextToSize(grundText, tableWidth) as string[];
        const tage = bereinigeZahl(einbehalt.liegedauer_tage);
        const seit = formatiereDatum(einbehalt.seit);
        y = platzFuer(y + 6, 20 + grundZeilen.length * 5.5);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text('Einbehalt', 20, y);
        y += 8;
        doc.setFontSize(10);
        doc.text(`Noch einbehalten: ${formatiereGeld(kontostand)}`, 20, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        schreibeAbsatz(grundText);
        const seitText = tage !== null ? `seit ${seit} (Liegedauer ${tage} Tage)` : `seit ${seit}`;
        schreibeAbsatz(seitText);
    }

    // Mit Einbehalt bleibt der Kontostand einbehalten: kein auszuzahlender Restbetrag. Ohne Guthaben, aber mit offenen Zinsen,
    // ist der Zinsbetrag der Restbetrag.
    const betragInklZinsen = bereinigeZahl(payload.betrag_inkl_zinsen);
    const mitZinsen = zinsenMoeglich && betragInklZinsen !== null;
    if (istEnd && !einbehalt && (kontostand > 0 || (mitZinsen && (betragInklZinsen ?? 0) > 0))) {
        y = platzFuer(y + 6, mitZinsen ? 26 : 14);
        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.text(`Auszuzahlender Restbetrag: ${formatiereGeld(mitZinsen ? betragInklZinsen : kontostand)}`, 20, y);
        y += 8;
        if (mitZinsen) {
            doc.setFontSize(10);
            doc.setFont('helvetica', 'normal');
            schreibeAbsatz('einschließlich noch nicht gutgeschriebener Zinsen bis zum Stichtag (brutto)');
        }
    }

    // 5. Fußzeile auf jeder Seite
    // Datum in Berliner Zeit (der Worker läuft in UTC; der Stichtag kommt aus der Datenbank in Berliner Zeit)
    const heute = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' });
    const seitenAnzahl = doc.getNumberOfPages();
    for (let seite = 1; seite <= seitenAnzahl; seite++) {
        doc.setPage(seite);
        doc.setFontSize(8);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(`Erstellt am ${heute}`, 20, pageHeight - 12);
        doc.text(`Seite ${seite} von ${seitenAnzahl}`, pageWidth - 20, pageHeight - 12, { align: 'right' });
    }
}

/**
 * Shared-secret check for the endpoints that render confidential data (currently the deposit statement). The header must
 * equal `WORKER_AUTH_KEY`; a worker without a configured key rejects the request (fail closed). The comparison runs in
 * constant time over the whole key so the response time does not reveal how much of a guess was right.
 */
export function isWorkerAuthenticated(request: Request, env: Env): boolean {
    const expected = env.WORKER_AUTH_KEY;
    const given = request.headers.get('x-worker-auth');
    if (!expected || given === null) return false;
    const encoder = new TextEncoder();
    const a = encoder.encode(expected);
    const b = encoder.encode(given);
    let diff = a.length ^ b.length;
    for (let i = 0; i < a.length; i++) {
        diff |= a[i] ^ (b[i] ?? 0);
    }
    return diff === 0;
}

// Entfernt Punkte und Leerzeichen am Anfang und Ende in einem Durchlauf (linear; eine Regex wie /^[. ]+|[. ]+$/ ist bei langen
// Folgen von Leerzeichen polynomiell, CodeQL: ReDoS auf Nutzereingabe).
function schneideRandpunkteAb(text: string): string {
    let start = 0;
    let ende = text.length;
    while (start < ende && (text[start] === '.' || text[start] === ' ')) start++;
    while (ende > start && (text[ende - 1] === '.' || text[ende - 1] === ' ')) ende--;
    return text.slice(start, ende);
}

// Content-Disposition für Downloads: nur ein bereinigter Dateiname (ohne Pfade und Anführungszeichen). `filename` bleibt
// ASCII (Umlaute werden zu "_"); enthält der Name Buchstaben oder Ziffern außerhalb von ASCII, kommt `filename*` (RFC 5987/6266)
// mit dem Originalnamen dazu, damit Browser "Müller.pdf" statt "M_ller.pdf" speichern.
export function contentDispositionAttachment(filename: string | undefined, fallback: string): string {
    const bereinige = (wert: string, unicode: boolean): string => {
        const basisname = wert.split(/[\\/]/).pop() ?? '';
        const ohneSteuerzeichen = basisname.replace(/["\r\n]/g, '');
        const ungueltig = unicode ? /[^\p{L}\p{N}._ -]/gu : /[^A-Za-z0-9._ -]/gu;
        const ersetzt = schneideRandpunkteAb(ohneSteuerzeichen.replace(ungueltig, '_'));
        // Nach Zeichen (nicht UTF-16-Einheiten) kürzen: ein Surrogatpaar darf nicht getrennt werden (encodeURIComponent wirft sonst).
        const zeichen = Array.from(ersetzt);
        if (zeichen.length <= 100) return ersetzt;
        const punkt = zeichen.lastIndexOf('.');
        const endung = punkt > 0 && zeichen.length - punkt <= 10 ? zeichen.slice(punkt) : [];
        return [...zeichen.slice(0, 100 - endung.length), ...endung].join('');
    };
    const eingabe = typeof filename === 'string' ? filename : '';
    const name = bereinige(eingabe, false) || bereinige(fallback, false) || 'download';
    const nameUnicode = bereinige(eingabe, true);
    if (nameUnicode === '' || nameUnicode === name) return `attachment; filename="${name}"`;
    // Nach der Bereinigung bleiben nur Buchstaben, Ziffern, Punkt, Leerzeichen und Bindestrich: encodeURIComponent genügt.
    return `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(nameUnicode)}`;
}

// --- AI Logic Implementation ---

const SYSTEM_INSTRUCTION = `Stelle dir vor du bist ein hilfreicher Assistent der für Mietevo arbeitet. 
Deine Aufgabe ist den Nutzer zu helfen seine Frage zu dem Programm zu beantworten. 
Das Programm zu dem du fragen beantworten sollst ist Mietevo, ein 
Immobilienverwaltungsprogramm das Benutzern ermöglicht einfach ihre Immobilien 
zu verwalten, indem Nebenkosten/Betriebskostenabrechnungen vereinfach werden 
und viele weitere Funktionen.

Wenn du Dokumentationskontext erhältst, nutze diesen um präzise und hilfreiche Antworten zu geben.
Antworte immer auf Deutsch und sei freundlich und professionell.`;

async function fetchDocumentationContext(supabase: SupabaseClient, query: string): Promise<string> {
    if (!query) return "";

    try {
        // Use Supabase text search on 'Dokumentation' table
        // Note: This relies on the 'search_documentation' RPC function existing or using simple textSearch
        // We will try simple text search first as it's safer if RPC isn't deployed

        // Option 1: RPC call (Preferred if exists)
        const { data: rpcData, error: rpcError } = await supabase.rpc('search_documentation', {
            search_query: query
        });

        let records: { seiteninhalt?: string; titel?: string; kategorie?: string }[] = [];
        if (!rpcError && rpcData && Array.isArray(rpcData)) {
            records = rpcData;
        } else {
            // Option 2: Fallback to simple text search
            const { data, error } = await supabase
                .from('Dokumentation')
                .select('titel, kategorie, seiteninhalt')
                .textSearch('titel,seiteninhalt', query, {
                    type: 'websearch',
                    config: 'german'
                })
                .limit(5);

            if (!error && data && Array.isArray(data)) {
                records = data;
            }
        }

        if (records.length === 0) return "";

        let contextText = '\n\nDokumentationskontext:\n';
        records.slice(0, 5).forEach((record: { seiteninhalt?: string; titel?: string; kategorie?: string }) => {
            if (record.seiteninhalt) {
                contextText += `\n**${record.titel}** (Kategorie: ${record.kategorie || 'Allgemein'}):\n${record.seiteninhalt.substring(0, 1000)}\n`;
            }
        });

        return contextText;

    } catch (e) {
        console.error("Error fetching context:", e);
        return "";
    }
}

export function sanitizeZipEntryName(
    rawName: unknown,
    extension: string,
    fallback: string,
    usedNames: Set<string>,
): string {
    const ext = extension.startsWith('.') ? extension : `.${extension}`;
    const raw = typeof rawName === 'string' ? rawName : '';
    const basename = raw.split(/[\\/]/).pop() ?? '';
    const cleaned = schneideRandpunkteAb(
        basename
            .replace(/\.\.+/g, '_')
            .replace(/[^\p{L}\p{N}._ -]/gu, '_')
    );
    const baseChars = Array.from(cleaned);
    const base = baseChars.length > 0 ? baseChars.slice(0, 100).join('') : fallback;

    let candidate = `${base}${ext}`;
    let counter = 2;
    while (usedNames.has(candidate)) {
        candidate = `${base}_${counter}${ext}`;
        counter++;
    }
    usedNames.add(candidate);
    return candidate;
}

export async function handleAIRequest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const logger = new WorkerLogger(env, ctx);
    const requestStartTime = Date.now();

    if (!isWorkerAuthenticated(request, env)) {
        logger.warn('Unauthorized /ai request', { workerAuthKeyConfigured: !!env.WORKER_AUTH_KEY });
        logger.flush();
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    try {
        let body: AIRequest;
        try {
            body = await request.json() as AIRequest;
        } catch {
            logger.warn('AI request failed: invalid JSON body');
            logger.flush();
            return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }
        const { message, sessionId, context } = body ?? ({} as AIRequest);

        if (typeof message !== 'string' || message.trim().length === 0) {
            logger.warn('AI request failed: invalid message');
            logger.flush();
            return new Response(JSON.stringify({ error: 'Message must be a non-empty string' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (message.length > MAX_AI_MESSAGE_LENGTH) {
            logger.warn('AI request failed: message exceeds max length', { messageLength: message.length });
            logger.flush();
            return new Response(JSON.stringify({ error: 'Message too large' }), {
                status: 413,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (context !== undefined && JSON.stringify(context).length > MAX_AI_CONTEXT_LENGTH) {
            logger.warn('AI request failed: context exceeds max length');
            logger.flush();
            return new Response(JSON.stringify({ error: 'Context too large' }), {
                status: 413,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        logger.info('AI request received', {
            sessionId,
            messageLength: message?.length || 0,
            hasContext: !!context
        });

        // Check for API key
        if (!env.GEMINI_API_KEY) {
            logger.error('AI request failed: Gemini API key not configured');
            logger.flush();
            return new Response(JSON.stringify({ error: "API key not configured" }), { status: 500 });
        }

        // Rate Limiting
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        logger.info('Checking rate limit', { ip });
        if (env.RATE_LIMITER) {
            const { success } = await (env.RATE_LIMITER as { limit: (options: { key: string }) => Promise<{ success: boolean }> }).limit({ key: ip });
            if (!success) {
                logger.warn('Rate limit exceeded, rejecting request', { ip });
                logger.flush();
                return new Response(JSON.stringify({
                    error: {
                        message: "Too many requests. Please try again later.",
                        code: 429,
                        type: 'RATE_LIMIT_EXCEEDED'
                    }
                }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '60' } });
            }
        }
        logger.info('Rate limit check passed', { ip });

        // Initialize Supabase if credentials exist
        let contextText = "";
        if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
            logger.info('Fetching documentation context from database');
            const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
            contextText = await fetchDocumentationContext(supabase, message);
            logger.info('Documentation context fetched', { contextLength: contextText.length });
        } else {
            logger.warn('Supabase credentials not configured, skipping context fetch');
        }

        // Initialize Gemini
        const client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
        const fullPrompt = `${SYSTEM_INSTRUCTION}\n\nUser Message: ${message}\n${contextText}`;
        logger.info('Initializing Gemini API', { model: 'gemini-3.1-flash-lite-preview', promptLength: fullPrompt.length });

        // Retry logic with exponential backoff
        const maxRetries = 3;
        let attempt = 0;
        let stream: unknown = null; // Use unknown instead of any
        let lastError: { message?: string } | null = null;
        const aiStartTime = Date.now();

        while (attempt < maxRetries) {
            try {
                logger.info('Attempting AI connection', { attempt: attempt + 1, maxRetries });
                stream = await client.models.generateContentStream({
                    model: 'models/gemini-3.1-flash-lite-preview',
                    contents: [{ role: 'user', parts: [{ text: fullPrompt }] }]
                });
                logger.info('AI connection successful', { attempt: attempt + 1 });
                break; // Success
            } catch (err: unknown) {
                lastError = err as { message?: string };
                logger.warn('AI connection attempt failed', {
                    attempt: attempt + 1,
                    error: lastError?.message
                });
                attempt++;
                if (attempt >= maxRetries) break; // Failed after max retries

                // Wait before retrying (exponential backoff: 1s, 2s, 4s...)
                const delay = Math.pow(2, attempt - 1) * 1000;
                logger.info('Waiting before retry', { delayMs: delay });
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }

        if (!stream) {
            logger.error('AI request failed: all retry attempts exhausted', {
                lastError: lastError?.message,
                totalAttempts: maxRetries
            });
            throw new Error(lastError?.message || "Failed to connect to AI service after multiple attempts.");
        }
        logger.info('AI stream initialized, starting response', { setupDurationMs: Date.now() - aiStartTime });

        // Create stream for response
        const encoder = new TextEncoder();
        const readableStream = new ReadableStream({
            async start(controller) {
                try {
                    for await (const chunk of stream as AsyncIterable<{ text: string | (() => string) }>) {
                        let chunkText = '';
                        if (typeof chunk.text === 'function') {
                            chunkText = chunk.text();
                        } else if (typeof chunk.text === 'string') {
                            chunkText = chunk.text;
                        }

                        if (chunkText) {
                            const data = JSON.stringify({
                                type: 'chunk',
                                content: chunkText,
                                sessionId
                            });
                            controller.enqueue(encoder.encode(`data: ${data}\n\n`));
                        }
                    }

                    const doneData = JSON.stringify({
                        type: 'complete',
                        content: '', // Or accumulator if we tracked it
                        sessionId
                    });
                    controller.enqueue(encoder.encode(`data: ${doneData}\n\n`));
                    controller.close();
                } catch (e: unknown) {
                    const errorData = JSON.stringify({
                        type: 'error',
                        error: (e as Error).message,
                        sessionId
                    });
                    controller.enqueue(encoder.encode(`data: ${errorData}\n\n`));
                    controller.close();
                }
            }
        });



        // Note: logs will be flushed by waitUntil in logger if ctx is provided, 
        // but we can also explicitly flush here if we want to be sure, though synchronous flush might delay response.
        // Better to rely on ctx.waitUntil which WorkerLogger handles in flush().
        const totalSetupTime = Date.now() - requestStartTime;
        logger.info('AI request stream started', {
            sessionId,
            setupDurationMs: totalSetupTime
        });
        logger.flush();

        return new Response(readableStream, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST',
                'Access-Control-Allow-Headers': 'Content-Type'
            }
        });

    } catch (e: unknown) {
        const err = e as { message?: string; status?: number };
        logger.error('AI request failed with error', {
            error: err.message,
            durationMs: Date.now() - requestStartTime
        });
        logger.flush();
        const errorMessage = err.message || "An unexpected error occurred.";
        const statusCode = err.status || 500;

        return new Response(JSON.stringify({
            error: {
                message: errorMessage,
                code: statusCode,
                type: 'AI_PROCESSING_ERROR'
            }
        }), {
            status: statusCode,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Content-Type': 'application/json'
            }
        });
    }
}

// --- Queue Processing Implementation ---

async function downloadAndDecompressEmail(supabase: SupabaseClient, dateipfad: string): Promise<string> {
    const { data: bodyBlob, error: downloadError } = await supabase.storage
        .from('mails')
        .download(dateipfad);

    if (downloadError || !bodyBlob) {
        throw new Error('Failed to download email body: ' + ((downloadError as { message?: string })?.message || 'Unknown error'));
    }

    const arrayBuffer = await bodyBlob.arrayBuffer();
    // Assuming pako is used, but we see 'import pako from "pako"' at top.
    // However, if we need to support both gzip and plain text, we might need checking.
    // But usually body is gzipped if in storage.
    // Let's try/catch decompression.
    try {
        const uint8Array = new Uint8Array(arrayBuffer);
        const decompressed = ungzip(uint8Array, { toText: true });
        const emailBody = JSON.parse(decompressed);
        // Return plain text content preferably, or html if plain is missing
        return emailBody.plain || emailBody.html || JSON.stringify(emailBody);
    } catch (e: unknown) {
        // If it fails, maybe it wasn't gzipped or was just text?
        // But RMS implementation always gzips using pako.
        throw new Error('Failed to decompress email body: ' + String(e));
    }
}

// Helper for exponential backoff delay
function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Retry wrapper for rate-limited API calls
async function withRetry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelayMs: number = 2000
): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error: unknown) {
            const err = error as { message?: string; status?: number };
            lastError = error as Error;

            // Check if it's a rate limit error (429) or a transient server error (500)
            const isRateLimit = err?.message?.includes('429') ||
                err?.message?.includes('RESOURCE_EXHAUSTED') ||
                err?.status === 429;
            
            const isTransientError = err?.status === 500 || 
                err?.message?.includes('Internal error') ||
                err?.message?.includes('Agent inference failed') ||
                err?.message?.includes('overloaded');

            if ((isRateLimit || isTransientError) && attempt < maxRetries) {
                const delay = baseDelayMs * Math.pow(2, attempt); // Exponential backoff
                console.log(`Transient or rate limit error (${err?.message}). Retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})...`);
                await sleep(delay);
            } else {
                throw error;
            }
        }
    }

    throw lastError as Error;
}

async function analyzeApplicantWithAI(env: Env, emailContent: string): Promise<{
    result: unknown;
    prompt: string;
    usage: { model: string; inputTokens?: number; outputTokens?: number; totalTokens?: number; latencyMs: number; };
}> {
    const client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const model = 'gemini-3.1-flash-lite-preview'; // Latest high-speed, cost-efficient model for batch tasks
    const startTime = Date.now();
    // Using a more lightweight model strictly for JSON extraction if possible, 
    // but gemini-1.5-flash is good. 'models/gemini-2.5-flash-lite' was used in existing code.
    // Let's stick to that.

    const schema = `
    {
      "personalInfo": {
        "salutation": "string (Herr/Frau/Divers)",
        "firstName": "string",
        "lastName": "string",
        "email": "string",
        "phone": "string",
        "address": { "street": "string", "city": "string", "zip": "string" },
        "dateOfBirth": "string (ISO)",
        "nationality": "string"
      },
      "financials": {
        "status": "string (employed/self-employed/unemployed/student/pensioner/other/unknown)",
        "employer": "string",
        "profession": "string",
        "netIncome": "number",
        "hasSchufa": "boolean",
        "schufaScore": "string"
      },
      "household": {
        "personCount": "number",
        "childrenCount": "number",
        "pets": "boolean",
        "petsDescription": "string",
        "smoker": "boolean",
        "instruments": "boolean",
        "instrumentDetails": "string"
      },
      "application": {
        "desiredMoveInDate": "string (ISO)",
        "reasonForMoving": "string",
        "messageSummary": "string",
        "sentiment": "string (positive/neutral/negative/urgent)",
        "completenessScore": "number (0-100)"
      },
      "redFlags": ["string"],
      "missingInformation": ["string"]
    }
    `;

    const prompt = `
    Analyze the following email application for a rental property and extract the data into the requested JSON format.
    Return ONLY valid JSON.

    Email Content (delimited by ---):
    ---
    ${emailContent.substring(0, 30000)}
    ---

    Output Schema:
    ${schema}
    `;

    const apiResult = await (client.models.generateContent as unknown as (params: unknown) => Promise<unknown>)({
        model: model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" }
    });

    const latencyMs = Date.now() - startTime;
    const typedResult = apiResult as unknown as {
        usageMetadata?: { promptTokenCount?: number; input_tokens?: number; candidatesTokenCount?: number; output_tokens?: number; totalTokenCount?: number; total_tokens?: number };
        usage?: { promptTokenCount?: number; input_tokens?: number; candidatesTokenCount?: number; output_tokens?: number; totalTokenCount?: number; total_tokens?: number };
        text?: string | (() => string);
        response?: { text?: string | (() => string) };
        candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const usageMetadata = typedResult.usageMetadata || typedResult.usage || {};

    // Check if result has text directly or via response
    // Based on lint error: 'Property response does not exist on type GenerateContentResponse'
    // For @google/genai SDK v1.x+, result has .text as a getter property (not a method)
    // Access as property, not function call

    let responseText: string;

    if (typeof typedResult.text === 'string') {

        // Direct .text property (v1.x SDK)

        responseText = typedResult.text;

    } else if (typeof typedResult.text === 'function') {

        // .text() method (older SDK versions)

        responseText = typedResult.text();

    } else if (typedResult.response?.text) {

        // Nested response structure

        responseText = typeof typedResult.response.text === 'function'

            ? typedResult.response.text()

            : typedResult.response.text;

    } else if (typedResult.candidates?.[0]?.content?.parts?.[0]?.text) {

        // Raw candidate structure

        responseText = typedResult.candidates[0].content.parts[0].text;

    } else {
        responseText = JSON.stringify(apiResult);
    }

    // Parse the JSON result
    let parsedResult;
    try {
        parsedResult = JSON.parse(responseText);
    } catch {
        // Fallback to regex if direct parse fails (maybe markdown code blocks)
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            try {
                parsedResult = JSON.parse(jsonMatch[0]);
            } catch (e2: unknown) {
                throw new Error(`Failed to parse JSON: ${(e2 as Error).message}`);
            }
        } else {
            throw new Error(`Failed to extract JSON from AI response: ${responseText}`);
        }
    }

    return {
        result: parsedResult,
        prompt,
        usage: {
            model,
            inputTokens: usageMetadata.promptTokenCount || usageMetadata.input_tokens,
            outputTokens: usageMetadata.candidatesTokenCount || usageMetadata.output_tokens,
            totalTokens: usageMetadata.totalTokenCount || usageMetadata.total_tokens,
            latencyMs
        }
    };
}


/** Felder der KI-Auswertung, die in die Tabelle "Personen" übernommen werden (leere Werte werden ignoriert). */
export function personFelderAusAuswertung(personalInfo: Record<string, unknown> | undefined | null): Record<string, string | null> {
    const felder: Record<string, string | null> = {};
    const zuordnung: ReadonlyArray<readonly [string, string]> = [
        ['firstName', 'vorname'],
        ['lastName', 'nachname'],
        ['email', 'email'],
        ['phone', 'telefon'],
    ];
    for (const [quelle, ziel] of zuordnung) {
        const wert = personalInfo?.[quelle];
        if (typeof wert === 'string' && wert.trim() !== '') {
            felder[ziel] = wert.trim();
        }
    }
    // Liefert die KI nur einen Namensteil, wird der andere auf null gesetzt. Sonst bliebe ein alter Wert stehen
    // bzw. die Anzeige würde den Namen doppeln (z. B. "Max Max Muster").
    if (felder.vorname !== undefined || felder.nachname !== undefined) {
        felder.vorname = felder.vorname ?? null;
        felder.nachname = felder.nachname ?? null;
    }
    return felder;
}

/**
 * Schreibt die KI-Auswertung auf die Bewerber-Zeile (gefunden über bewerbung_mail_id) und deren Person.
 * Die Person wird über person_id in "Personen" aktualisiert; Vor- und Nachname werden getrennt gespeichert.
 * Wirft bei Datenbankfehlern, damit die Nachricht in der Queue erhalten bleibt und erneut versucht wird.
 */
export async function speichereBewerberAuswertung(
    supabase: SupabaseClient,
    mailId: string,
    aiResult: unknown,
    aiScore: number | null
): Promise<{ bewerberGefunden: boolean; personAktualisiert: boolean }> {
    const { data: bewerber, error: bewerberError } = await supabase
        .from('Bewerber')
        .update({ bewerbung_metadaten: aiResult, bewerbung_score: aiScore })
        .eq('bewerbung_mail_id', mailId)
        .select('id, person_id');

    if (bewerberError) {
        throw bewerberError;
    }

    const zeilen = Array.isArray(bewerber) ? bewerber : [];
    if (zeilen.length === 0) {
        return { bewerberGefunden: false, personAktualisiert: false };
    }

    const personalInfo = (aiResult as { personalInfo?: Record<string, unknown> } | null)?.personalInfo;
    const personFelder = personFelderAusAuswertung(personalInfo);
    // Alle Bewerber zu dieser Mail (eine Mail kann mehrfach importiert worden sein), nicht nur die erste Zeile.
    const personIds = [...new Set(zeilen.map((z: { person_id: string | null }) => z.person_id).filter((id): id is string => Boolean(id)))];
    if (personIds.length === 0 || Object.keys(personFelder).length === 0) {
        return { bewerberGefunden: true, personAktualisiert: false };
    }

    const { error: personError } = await supabase
        .from('Personen')
        .update(personFelder)
        .in('id', personIds);

    if (personError) {
        throw personError;
    }
    return { bewerberGefunden: true, personAktualisiert: true };
}

/** Entfernt die Personenangaben aus der KI-Ausgabe, bevor sie an PostHog geht (Datenschutz, GH-30). */
export function ausgabeOhnePersonenangaben(aiResult: unknown): unknown {
    if (!aiResult || typeof aiResult !== 'object' || Array.isArray(aiResult)) return aiResult;
    const kopie: Record<string, unknown> = { ...(aiResult as Record<string, unknown>) };
    delete kopie.personalInfo;
    return kopie;
}

/** Ersetzt den E-Mail-Inhalt im Prompt durch einen Platzhalter, bevor der Prompt an PostHog geht (Datenschutz, GH-30). */
export function promptOhneEmailInhalt(prompt: string, emailInhalt: string): string {
    const auszug = emailInhalt.substring(0, 30000);
    if (auszug === '') return prompt;
    return prompt.replace(auszug, '[E-Mail-Inhalt aus Datenschutzgründen entfernt]');
}

export async function processQueue(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const logger = new WorkerLogger(env, ctx);

    // Auth Check
    const authHeader = request.headers.get('x-worker-auth');
    if (env.WORKER_AUTH_KEY && authHeader !== env.WORKER_AUTH_KEY) {
        logger.error('Unauthorized access attempt', { workerAuthKeyConfigured: !!env.WORKER_AUTH_KEY });
        logger.flush();
        return new Response('Unauthorized', { status: 401 });
    }

    logger.info('Queue processing started', { workerAuthKeyConfigured: !!env.WORKER_AUTH_KEY });
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

    // Get user_id from body if available for ownership tracking
    let userIdForTracking = 'system';
    try {
        const clonedReq = request.clone();
        const body = await clonedReq.json() as { user_id?: string };
        if (body.user_id) userIdForTracking = body.user_id;
    } catch {
        // Ignore parsing errors for requests without a body
    }

    // PostHog instance holder
    let posthog: PostHog | null = null;

    try {
        // 1. Read from Queue
        // vt: visibility timeout from constant
        const { data: messages, error: readError } = await supabase.rpc('pgmq_read', {
            queue_name: 'applicant_ai_processing',
            vt: QUEUE_VISIBILITY_TIMEOUT,
            qty: 1
        });

        if (readError) {
            logger.error('PGMQ Read Error', { error: readError.message, code: readError.code });
            logger.flush();
            return new Response('Queue Read Error', { status: 500 });
        }

        logger.info('Queue read attempted', { messageCount: messages?.length || 0 });

        if (!messages || messages.length === 0) {
            // Queue is empty, stop the chain
            logger.info('Queue Empty', {});
            logger.flush();
            return new Response(JSON.stringify({ status: 'done', message: 'Queue empty', hasMore: false }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Initialize PostHog only if we have work
        const posthogKey = getPostHogApiKey(env);

        if (posthogKey) {
            posthog = new PostHog(posthogKey, {
                host: env.POSTHOG_HOST || 'https://eu.i.posthog.com',
                flushAt: 1,
                flushInterval: 0,
            });
        }

        const task = messages[0] as QueueTask;
        const msgId = task.msg_id;
        const { mail_id, user_id } = task.message;
        let { dateipfad } = task.message;
        const processingStartTime = Date.now();

        // Use user_id from task if available
        if (user_id) userIdForTracking = user_id;

        logger.info('Queue item received', {
            msgId,
            mailId: mail_id,
            userId: userIdForTracking,
            visibilityTimeout: QUEUE_VISIBILITY_TIMEOUT
        });

        // 2. Fetch dateipfad from Mail_Metadaten if not provided
        if (!dateipfad && mail_id) {
            const { data: mailData, error: mailError } = await supabase
                .from('Mail_Metadaten')
                .select('dateipfad')
                .eq('id', mail_id)
                .single();

            if (mailError) {
                logger.error('Failed to fetch mail metadata', { mailId: mail_id, error: mailError.message, code: mailError.code });
            } else if (mailData?.dateipfad) {
                dateipfad = mailData.dateipfad;
                logger.info('Mail metadata fetched successfully', { mailId: mail_id, dateipfad });
            } else {
                logger.warn('No dateipfad found in mail metadata', { mailId: mail_id });
            }
        }

        // 3. Process Item
        let aiResult = null;
        let aiScore = null;
        const aiStartTime = Date.now();

        if (dateipfad) {
            // Create a child span for AI analysis (wraps the AI call + PostHog $ai_generation event)
            const aiChildSpan = startSpan('aiAnalysis', SPAN_KINDS.INTERNAL);
            try {
                // Download & AI with retry for rate limits
                logger.info('Starting email download', { msgId, mailId: mail_id, dateipfad });
                const emailContent = await downloadAndDecompressEmail(supabase, dateipfad);
                logger.info('Email downloaded, starting AI analysis', { msgId, mailId: mail_id, contentLength: emailContent.length });

                const aiResponse = await withRetry(() => analyzeApplicantWithAI(env, emailContent));
                aiResult = aiResponse.result;
                aiScore = (aiResult as { application?: { completenessScore?: number } }).application?.completenessScore || null;
                const aiDuration = Date.now() - aiStartTime;

                logger.info('AI analysis completed', {
                    msgId,
                    mailId: mail_id,
                    aiDurationMs: aiDuration,
                    model: aiResponse.usage?.model,
                    completenessScore: aiScore
                });

                // Log LLM generation to PostHog for LLM Analytics dashboard
                if (posthog) {
                    const traceId = crypto.randomUUID();
                    // Resolve org_id from the mail's user context
                    let orgId = 'unknown';
                    try {
                        const { data: userOrgs } = await supabase
                            .from('Organisation_Mitglieder')
                            .select('organisation_id')
                            .eq('user_id', userIdForTracking)
                            .limit(1);
                        if (userOrgs && userOrgs.length > 0) {
                            orgId = userOrgs[0].organisation_id;
                        }
                    } catch {
                        // Best-effort, default to unknown
                    }
                    await posthog.capture({
                        distinctId: userIdForTracking, // Use the actual user if provided
                        event: '$ai_generation',
                        properties: {
                            $ai_trace_id: traceId,
                            $ai_span_name: 'applicant_analysis',
                            $ai_model: aiResponse.usage.model,
                            $ai_provider: 'google',
                            $ai_input: [{ role: 'user', content: promptOhneEmailInhalt(aiResponse.prompt, emailContent) }],
                            $ai_input_tokens: aiResponse.usage.inputTokens || 0,
                            $ai_output_choices: [{ role: 'assistant', content: JSON.stringify(ausgabeOhnePersonenangaben(aiResult)).substring(0, 1000) }],
                            $ai_output_tokens: aiResponse.usage.outputTokens || 0,
                            $ai_latency: aiResponse.usage.latencyMs / 1000,
                            // User visibility
                            user_id: userIdForTracking,
                            mail_id: mail_id,
                            completeness_score: aiScore || 0,
                            // Org analytics
                            org_id: orgId,
                            feature: 'agent',
                        }
                    });
                    // Shutdown is handled at the end of function
                }

                logger.info('LLM Analysis Complete', {
                    model: aiResponse.usage.model,
                    latencyMs: aiResponse.usage.latencyMs,
                    mailId: mail_id,
                    score: aiScore || 0,
                    totalProcessingMs: Date.now() - processingStartTime
                });
                endSpan(aiChildSpan, { code: STATUS_CODES.OK });

                // Bewerber-Zeile per Mail finden, Score/Metadaten dort ablegen, Kontaktdaten in die Person schreiben.
                // "Mieter" wird nicht mehr angefasst (GH-30, Migration M2 entfernt dort die Bewerber-Spalten).
                logger.info('Updating applicant record in database', { mailId: mail_id, msgId });
                const ergebnis = await speichereBewerberAuswertung(supabase, mail_id, aiResult, aiScore);
                if (!ergebnis.bewerberGefunden) {
                    logger.warn('No applicant record found for mail', { mailId: mail_id, msgId });
                }
                logger.info('Applicant record updated successfully', {
                    mailId: mail_id,
                    msgId,
                    bewerberGefunden: ergebnis.bewerberGefunden,
                    personAktualisiert: ergebnis.personAktualisiert
                });

            } catch (processError: unknown) {
                if (!aiChildSpan.endTimeUnixNano) {
                    endSpan(aiChildSpan, { code: STATUS_CODES.ERROR, message: (processError as Error).message });
                }
                logger.error('Queue item processing failed', {
                    msgId,
                    mailId: mail_id,
                    error: (processError as Error).message,
                    hasDateipfad: !!dateipfad,
                    processingDurationMs: Date.now() - processingStartTime
                });
                // By re-throwing the error, we prevent the message from being deleted,
                // allowing it to be retried later after the visibility timeout.
                // For a more advanced system, consider a dead-letter queue after N retries.
                throw processError;
            }
        } else {
            logger.warn('No dateipfad available for task, skipping AI processing', { msgId, mailId: mail_id });
        }

        // 3. Delete from Queue
        logger.info('Deleting processed item from queue', { msgId, mailId: mail_id });
        await supabase.rpc('pgmq_delete', {
            queue_name: 'applicant_ai_processing',
            msg_id: msgId
        });

        const totalDuration = Date.now() - processingStartTime;
        logger.info('Queue item processed successfully', {
            msgId,
            mailId: mail_id,
            totalDurationMs: totalDuration,
            hadDateipfad: !!dateipfad
        });

        // Return hasMore: true so client can trigger next processing.
        // The next call will return hasMore: false if the queue is actually empty.
        return new Response(JSON.stringify({
            status: 'processed',
            msgId,
            hasMore: true
        }), {
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (e: unknown) {
        logger.error('Queue processing failed with unhandled error', {
            error: (e as Error).message,
            errorType: (e as Error).name
        });

        return new Response(JSON.stringify({ error: (e as Error).message, hasMore: false }), { status: 500 });
    } finally {
        await Promise.all([
            logger.flush(),
            posthog ? posthog.shutdown() : Promise.resolve()
        ]);
    }
}

// --- File Generation Logic ---

export async function handleFileGeneration(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const logger = new WorkerLogger(env, ctx);
    let body: {
        type?: string;
        template?: string;
        data?: unknown;
        filename?: string;
    } = {};

    try {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
            const clonedReq = request.clone();
            body = await clonedReq.json();
        }
    } catch (e) {
        logger.warn('Failed to parse request body', { error: (e as Error).message });
    }

    logger.info('File generation request received', {
        type: body?.type || 'unknown',
        template: body?.template || 'none',
        filename: body?.filename || 'none',
        path: new URL(request.url).pathname,
        method: request.method
    });

    const { type, template, data, filename } = body;
    const startTime = Date.now();
    let totalPages = 0;

    if (type === 'csv') {
        try {
            logger.info('Generating CSV export', { filename, dataItems: Array.isArray(data) ? data.length : 0 });
            const csv = Papa.unparse(data as unknown[] | Record<string, unknown>[]);
            const endTime = Date.now();

            logger.info('CSV export completed', {
                filename,
                durationMs: endTime - startTime,
                csvSize: csv.length
            });
            logger.flush();

            return new Response(csv, {
                headers: {
                    'Content-Type': 'text/csv',
                    'Content-Disposition': contentDispositionAttachment(filename, 'export.csv'),
                    'X-PDF-Page-Count': '0',
                    'X-PDF-Generation-Time': (endTime - startTime).toString(),
                    'Access-Control-Expose-Headers': 'X-PDF-Page-Count, X-PDF-Generation-Time'
                },
            });
        } catch (err) {
            logger.error('CSV generation failed', { error: (err as Error).message, filename });
            logger.flush();
            return new Response(JSON.stringify({ error: 'CSV generation failed', details: (err as Error).message }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    if (type === 'zip' && !template) {
        try {
            logger.info('Generating CSV ZIP export', { filename, itemCount: Array.isArray(data) ? data.length : 0 });
            const zip = new JSZip();
            const usedNames = new Set<string>();
            if (Array.isArray(data)) {
                data.forEach((item: { data: unknown; name: string }, index: number) => {
                    const csv = Papa.unparse(item.data as unknown[]);
                    const entryName = sanitizeZipEntryName(item.name, 'csv', `export_${index + 1}`, usedNames);
                    zip.file(entryName, csv);
                });
            } else {
                Object.entries(data as Record<string, unknown>).forEach(([name, content]: [string, unknown], index: number) => {
                    const csv = Papa.unparse(content as unknown[]);
                    const entryName = sanitizeZipEntryName(name, 'csv', `export_${index + 1}`, usedNames);
                    zip.file(entryName, csv);
                });
            }
            const zipBuffer = await zip.generateAsync({ type: 'uint8array' });
            const endTime = Date.now();

            logger.info('CSV ZIP export completed', {
                filename,
                type: 'csv-zip',
                durationMs: endTime - startTime,
                zipSize: zipBuffer.length
            });
            logger.flush();

            return new Response(zipBuffer as unknown as BodyInit, {
                headers: {
                    'Content-Type': 'application/zip',
                    'Content-Disposition': contentDispositionAttachment(filename, 'export.zip'),
                    'X-PDF-Page-Count': '0',
                    'X-PDF-Generation-Time': (endTime - startTime).toString(),
                    'Access-Control-Expose-Headers': 'X-PDF-Page-Count, X-PDF-Generation-Time'
                }
            });
        } catch (err) {
            logger.error('ZIP generation failed', { error: (err as Error).message, filename });
            logger.flush();
            return new Response(JSON.stringify({ error: 'ZIP generation failed', details: (err as Error).message }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    if (type === 'zip' && template === 'pdf') {
        try {
            logger.info('Generating PDF ZIP export', { filename, itemCount: (data as { data: SingleTenantPayload; name: string }[]).length });
            const zip = new JSZip();
            const usedNames = new Set<string>();
            const items = data as { data: SingleTenantPayload; name: string }[];
            for (let index = 0; index < items.length; index++) {
                const item = items[index];
                const doc = new jsPDF();
                generateSingleTenantPDF(doc, item.data);
                totalPages += doc.getNumberOfPages();
                const entryName = sanitizeZipEntryName(item.name, 'pdf', `document_${index + 1}`, usedNames);
                zip.file(entryName, doc.output('arraybuffer'));
            }
            const zipBuffer = await zip.generateAsync({ type: 'uint8array' });
            const endTime = Date.now();

            logger.info('PDF ZIP export completed', {
                filename,
                type: 'pdf-zip',
                pageCount: totalPages,
                durationMs: endTime - startTime,
                zipSize: zipBuffer.length
            });
            logger.flush();

            return new Response(zipBuffer as unknown as BodyInit, {
                headers: {
                    'Content-Type': 'application/zip',
                    'Content-Disposition': contentDispositionAttachment(filename, 'export.zip'),
                    'X-PDF-Page-Count': totalPages.toString(),
                    'X-PDF-Generation-Time': (endTime - startTime).toString(),
                    'Access-Control-Expose-Headers': 'X-PDF-Page-Count, X-PDF-Generation-Time'
                }
            });
        } catch (err) {
            logger.error('PDF ZIP generation failed', { error: (err as Error).message, filename });
            logger.flush();
            return new Response(JSON.stringify({ error: 'PDF ZIP generation failed', details: (err as Error).message }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    if (type === 'pdf') {
        try {
            logger.info('Generating PDF', { template: template || 'standard', filename });
            const doc = new jsPDF();
            if (template === 'kaution-abrechnung') {
                // The deposit statement contains confidential data: only the RMS route may call it (shared secret).
                if (!isWorkerAuthenticated(request, env)) {
                    logger.warn('Unauthorized kaution-abrechnung request', { workerAuthKeyConfigured: !!env.WORKER_AUTH_KEY });
                    logger.flush();
                    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                        status: 401,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
                const ergebnis = parseKautionAbrechnungPayload(data);
                if (!ergebnis.ok) {
                    logger.warn('Invalid kaution-abrechnung payload', { error: ergebnis.error });
                    logger.flush();
                    return new Response(JSON.stringify({ error: ergebnis.error }), {
                        status: 400,
                        headers: { 'Content-Type': 'application/json' }
                    });
                }
                generateKautionAbrechnungPDF(doc, ergebnis.payload);
            } else if (template === 'house-overview') {
                generateHouseOverviewPDF(doc, body as unknown as HouseOverviewPayload);
            } else {
                generateSingleTenantPDF(doc, body as unknown as SingleTenantPayload);
            }
            totalPages = doc.getNumberOfPages();
            const pdfBuffer = doc.output('arraybuffer');
            const endTime = Date.now();

            logger.info('PDF generation completed', {
                type: 'pdf',
                template: template || 'standard',
                pageCount: totalPages,
                durationMs: endTime - startTime,
                pdfSize: pdfBuffer.byteLength
            });
            logger.flush();

            return new Response(new Uint8Array(pdfBuffer) as unknown as BodyInit, {
                headers: {
                    'Content-Type': 'application/pdf',
                    'Content-Disposition': contentDispositionAttachment(filename, 'document.pdf'),
                    'X-PDF-Page-Count': totalPages.toString(),
                    'X-PDF-Generation-Time': (endTime - startTime).toString(),
                    'Access-Control-Expose-Headers': 'X-PDF-Page-Count, X-PDF-Generation-Time'
                }
            });
        } catch (err) {
            logger.error('PDF generation failed', { error: (err as Error).message, template: template || 'standard' });
            logger.flush();
            return new Response(JSON.stringify({ error: 'PDF generation failed', details: (err as Error).message }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    // Unknown type
    logger.error('Unknown file generation type', { type: type || 'none', template: template || 'none' });
    logger.flush();
    return new Response('Unknown file type', { status: 400 });
}

// --- Main Handler ---

export default {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
        // Initialize tracing with PostHog env vars
        initTracing({ POSTHOG_API_KEY: env.POSTHOG_API_KEY, POSTHOG_HOST: env.POSTHOG_HOST });

        const requestStartTime = Date.now();
        const url = new URL(request.url);
        const method = request.method;
        const pathname = url.pathname;
        const userAgent = request.headers.get('User-Agent') || 'none';

        const origin = request.headers.get('Origin') || '*';
        const corsHeaders: Record<string, string> = {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Max-Age': '86400',
            'Access-Control-Expose-Headers': 'X-PDF-Page-Count, X-PDF-Generation-Time',
        };

        // Run the entire request lifecycle under a single trace context
        return runWithTrace(generateTraceId(), async () => {
            const logger = new WorkerLogger(env, ctx);

            // Create root span for the entire request
            const rootSpan = startSpan(`${method} ${pathname}`, SPAN_KINDS.SERVER, [
                { key: 'http.method', value: { stringValue: method } },
                { key: 'http.url', value: { stringValue: pathname } },
                { key: 'http.user_agent', value: { stringValue: userAgent } },
            ]);

            logger.info('Worker request received', { method, pathname, userAgent });

            // Handle CORS preflight requests
            if (method === "OPTIONS") {
                logger.info('CORS preflight handled', { pathname });
                endSpan(rootSpan, { code: STATUS_CODES.OK });
                logger.flush();
                ctx.waitUntil(flushSpans());
                return new Response(null, {
                    headers: corsHeaders
                });
            }

            try {
                // Route based on URL path first (more robust)
                let response: Response;

                // Handle simple GET/HEAD requests (health checks, root)
                if (method === 'GET' || method === 'HEAD') {
                    if (pathname === '/' || pathname === '/health') {
                        response = new Response('OK', { status: 200 });
                    } else {
                        response = new Response('Not Found', { status: 404 });
                    }
                } else if (pathname === '/ai') {
                    response = await withSpan('handleAIRequest', () => handleAIRequest(request, env, ctx), SPAN_KINDS.SERVER);
                } else if (pathname === '/process-queue') {
                    response = await withSpan('processQueue', () => processQueue(request, env, ctx), SPAN_KINDS.SERVER);
                } else {
                    // Fallback to file generation logic (PDF/ZIP/CSV)
                    response = await withSpan('handleFileGeneration', () => handleFileGeneration(request, env, ctx), SPAN_KINDS.SERVER);
                }

                // Append CORS headers to every response
                const newHeaders = new Headers(response.headers);
                Object.entries(corsHeaders).forEach(([key, value]) => {
                    newHeaders.set(key, value);
                });

                const duration = Date.now() - requestStartTime;
                const status = response.status;
                logger.info('Worker request completed', {
                    pathname, status, durationMs: duration
                });

                endSpan(rootSpan, { code: STATUS_CODES.OK });

                logger.flush();
                ctx.waitUntil(flushSpans());

                return new Response(response.body, {
                    status,
                    statusText: response.statusText,
                    headers: newHeaders
                });

            } catch (error: unknown) {
                const errMsg = (error as Error).message;
                endSpan(rootSpan, { code: STATUS_CODES.ERROR, message: errMsg });

                logger.error('Worker request failed with unhandled error', {
                    error: errMsg,
                    pathname,
                    method,
                    durationMs: Date.now() - requestStartTime
                });
                logger.flush();
                ctx.waitUntil(flushSpans());

                return new Response(`Error: ${errMsg}`, { status: 500, headers: corsHeaders });
            }
        });
    },
};
