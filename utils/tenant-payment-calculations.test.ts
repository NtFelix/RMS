
import { getLatestNebenkostenAmount, getNebenkostenAmountAt, calculateMissedPayments, upsertNebenkostenScheduleEntry, vorauszahlungVerschiebung, vorauszahlungWirksamAb } from '@/utils/tenant-payment-calculations';
import { calculatePrepayments } from "@/utils/abrechnung-calculations"
import { PAYMENT_KEYWORDS } from "@/utils/constants"

// Mock constants if needed, but they are imported directly.
// We can mock the module just to be safe or rely on real constants.
jest.mock('@/utils/constants', () => ({
    PAYMENT_KEYWORDS: {
        RENT: 'miete',
        NEBENKOSTEN: 'nebenkosten'
    }
}));

describe('Tenant Payment Calculations', () => {
    describe('getLatestNebenkostenAmount', () => {
        it('should return 0 for empty or invalid input', () => {
            expect(getLatestNebenkostenAmount(null)).toBe(0);
            expect(getLatestNebenkostenAmount([])).toBe(0);
        });

        it('should return the amount of the latest entry', () => {
            const entries = [
                { amount: 100, date: '2023-01-01' },
                { amount: 200, date: '2023-02-01' }, // Latest
                { amount: 150, date: '2023-01-15' }
            ];
            expect(getLatestNebenkostenAmount(entries)).toBe(200);
        });

        it('should handle entries without date (treat as oldest/unsorted)', () => {
            const entries = [
                { amount: 100 },
                { amount: 200, date: '2023-01-01' }
            ];
            expect(getLatestNebenkostenAmount(entries)).toBe(200);
        });

        it('should parse string amounts', () => {
            const entries = [
                { amount: "150", date: '2023-01-01' }
            ];
            expect(getLatestNebenkostenAmount(entries)).toBe(150);
        });

        it('ignores an announced increase that does not apply yet', () => {
            const entries = [
                { amount: 80, date: '2000-01-01' },
                { amount: 95, date: '2999-01-01' }
            ];
            expect(getLatestNebenkostenAmount(entries)).toBe(80);
        });
    });

    describe('getNebenkostenAmountAt', () => {
        const entries = [
            { amount: 80, date: '2025-01-01' },
            { amount: 95, date: '2026-01-01' }
        ];

        it('returns the entry that applies on the date', () => {
            expect(getNebenkostenAmountAt(entries, '2025-12-31')).toBe(80);
            expect(getNebenkostenAmountAt(entries, '2026-01-01')).toBe(95);
            expect(getNebenkostenAmountAt(entries, '2027-06-30')).toBe(95);
        });

        it('falls back to the earliest upcoming entry before the first one applies', () => {
            expect(getNebenkostenAmountAt(entries, '2024-06-30')).toBe(80);
        });

        it('compares German and timestamped dates by day', () => {
            expect(getNebenkostenAmountAt([{ amount: 70, date: '1.1.2025' }, { amount: 90, date: '2026-01-01T00:00:00Z' }], '2025-12-31')).toBe(70);
        });
    });

    describe('calculateMissedPayments', () => {
        const mockTenant = {
            name: 'Max Mustermann',
            wohnung_id: 'w1',
            einzug: '2023-01-01',
            Wohnungen: { id: 'w1', miete: 1000 },
            nebenkosten: [{ amount: 200, date: '2023-01-01' }]
        };

        const currentDate = new Date('2023-03-15');

        beforeEach(() => {
            // Freeze time for each test
            jest.useFakeTimers();
            jest.setSystemTime(currentDate);
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it('should calculate missed payments correctly when no payments exist', () => {
            // Jan, Feb, Mar (current month included)
            // 3 months rent + 3 months nk
            // Rent: 1000 * 3 = 3000
            // NK: 200 * 3 = 600
            // Total: 3600

            const result = calculateMissedPayments(mockTenant, [], true);
            expect(result.rentMonths).toBe(3);
            expect(result.nebenkostenMonths).toBe(3);
            expect(result.totalAmount).toBe(3600);
            expect(result.details).toHaveLength(6); // 3 rent + 3 nk
        });

        it('should return 0 missed payments if fully paid', () => {
            const finances = [
                // Jan
                { wohnung_id: 'w1', betrag: 1000, name: 'Miete Jan', datum: '2023-01-05', notiz: 'Miete von Max Mustermann' },
                { wohnung_id: 'w1', betrag: 200, name: 'Nebenkosten Jan', datum: '2023-01-05', notiz: 'Nebenkosten-Vorauszahlung von Max Mustermann' },
                // Feb
                { wohnung_id: 'w1', betrag: 1000, name: 'Miete Feb', datum: '2023-02-01', notiz: 'Miete von Max Mustermann' },
                { wohnung_id: 'w1', betrag: 200, name: 'Nebenkosten Feb', datum: '2023-02-01', notiz: 'Nebenkosten-Vorauszahlung von Max Mustermann' },
                // Mar
                { wohnung_id: 'w1', betrag: 1000, name: 'Miete Mar', datum: '2023-03-01', notiz: 'Miete von Max Mustermann' },
                { wohnung_id: 'w1', betrag: 200, name: 'Nebenkosten Mar', datum: '2023-03-01', notiz: 'Nebenkosten-Vorauszahlung von Max Mustermann' },
            ];

            const result = calculateMissedPayments(mockTenant, finances);
            expect(result.totalAmount).toBe(0);
            expect(result.rentMonths).toBe(0);
        });

        it('should handle partial payments', () => {
            const finances = [
                // Jan partial rent
                { wohnung_id: 'w1', betrag: 500, name: 'Miete Jan', datum: '2023-01-05', notiz: 'Miete von Max Mustermann' },
                // Feb full
                { wohnung_id: 'w1', betrag: 1000, name: 'Miete Feb', datum: '2023-02-01', notiz: 'Miete von Max Mustermann' },
            ];

            // Jan: missed 500 rent, 200 nk
            // Feb: missed 200 nk
            // Mar: missed 1000 rent, 200 nk

            // Total missed rent: 500 (Jan) + 1000 (Mar) = 1500
            // Total missed nk: 200 * 3 = 600
            // Total amount: 2100

            const result = calculateMissedPayments(mockTenant, finances);
            // Jan partial counts as missed, plus Mar is fully missed
            expect(result.rentMonths).toBe(2); // Jan and Mar
            expect(result.nebenkostenMonths).toBe(3); // Jan, Feb, Mar
            expect(result.totalAmount).toBe(2100);
        });

        it('should handle pro-rated first month', () => {
            const tenant = {
                ...mockTenant,
                einzug: '2023-01-15' // Moved in mid-Jan
            };
            // Jan has 31 days. Moved in 15th. Occupied: 31 - 15 + 1 = 17 days.
            // Factor: 17 / 31 = 0.548...
            // Rent: 1000 * (17/31) = 548.39
            // NK: 200 * (17/31) = 109.68

            // Feb, Mar: Full amount (1000 + 200) * 2 = 2400

            // Total expected: 548.39 + 109.68 + 2400 = 3058.07

            const result = calculateMissedPayments(tenant, [], true);
            expect(result.totalAmount).toBeCloseTo(3058.07, 2);
        });

        it('should filter finances correctly by notiz', () => {
            const finances = [
                // Wrong name
                { wohnung_id: 'w1', betrag: 1000, name: 'Miete Jan', datum: '2023-01-05', notiz: 'Miete von Other Person' },
            ];

            const result = calculateMissedPayments(mockTenant, finances);
            // Should treat as not paid because name didn't match
            expect(result.rentMonths).toBe(3);
        });

        it('should handle missing move-in date', () => {
            const tenant = { ...mockTenant, einzug: null };
            const result = calculateMissedPayments(tenant, []);
            expect(result.totalAmount).toBe(0);
        });
    });
});

describe('calculateMissedPayments mit Miethistorie', () => {
    // Synthetic data. Move-in Jan 2023, rent 1000, no Nebenkosten (isolates the rent logic). Today: 15 March 2023.
    const tenant = {
        name: 'Erika Beispiel',
        wohnung_id: 'w1',
        einzug: '2023-01-01',
        Wohnungen: { id: 'w1', miete: 1000 },
        nebenkosten: [],
    };
    const rentPaid = (datum: string, betrag: number, name = 'Miete') => ({
        wohnung_id: 'w1',
        betrag,
        name,
        datum,
        notiz: 'Miete von Erika Beispiel',
    });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2023-03-15'));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('liefert mit leerer Historie dasselbe Ergebnis wie ohne Parameter', () => {
        const withNk = {
            ...tenant,
            einzug: '2023-01-15',
            nebenkosten: [{ amount: 200, date: '2023-01-01' }],
        };
        const finances = [rentPaid('2023-02-01', 1000)];

        const ohne = calculateMissedPayments(withNk, finances, true);
        expect(calculateMissedPayments(withNk, finances, true, [])).toEqual(ohne);
        expect(calculateMissedPayments(withNk, finances, true, null)).toEqual(ohne);
        expect(calculateMissedPayments(withNk, finances, true, undefined)).toEqual(ohne);
    });

    it('verwendet vor gueltig_ab die alte und ab gueltig_ab die neue Miete', () => {
        const historie = [{ gueltig_ab: '2023-02-01', betrag: 1200 }];
        // Jan: old rent 1000 paid. Feb and Mar: new rent 1200, nothing paid.
        const finances = [rentPaid('2023-01-03', 1000)];

        const result = calculateMissedPayments(tenant, finances, true, historie);

        expect(result.rentMonths).toBe(2);
        expect(result.totalAmount).toBe(2400);
        expect(result.details).toEqual([
            { date: '2023-02-01', type: 'rent', amount: 1200 },
            { date: '2023-03-01', type: 'rent', amount: 1200 },
        ]);
    });

    it('verwendet fuer Monate vor dem Beginn der Historie die Wohnungsmiete', () => {
        // History starts in March, after move-in. Jan and Feb keep Wohnungen.miete (1000).
        const historie = [{ gueltig_ab: '2023-03-01', betrag: 1500 }];
        const finances = [rentPaid('2023-01-03', 1000), rentPaid('2023-02-01', 1000)];

        const result = calculateMissedPayments(tenant, finances, true, historie);

        expect(result.rentMonths).toBe(1);
        expect(result.totalAmount).toBe(1500);
        expect(result.details).toEqual([{ date: '2023-03-01', type: 'rent', amount: 1500 }]);
    });

    it('rechnet den Einzugsmonat anteilig mit der Miete dieses Monats', () => {
        // Move-in 15 Jan: 17 of 31 days. History sets 1200 from 1 Jan, so the prorated rent is 1200 * 17 / 31.
        const einzug = { ...tenant, einzug: '2023-01-15' };
        const historie = [{ gueltig_ab: '2023-01-01', betrag: 1200 }];

        const result = calculateMissedPayments(einzug, [], true, historie);

        expect(result.details?.[0]).toEqual({ date: '2023-01-15', type: 'rent', amount: 658.06 });
    });

    it('nimmt im Einzugsmonat die Miete des Einzugstags (Historie beginnt mit dem Einzug, nicht am Monatsersten)', () => {
        // Move-in 15 Jan, first history entry on the same day (as the backfill creates it): 1200 * 17 / 31, not the apartment rent.
        const einzug = { ...tenant, einzug: '2023-01-15' };
        const historie = [{ gueltig_ab: '2023-01-15', betrag: 1200 }];

        const result = calculateMissedPayments(einzug, [], true, historie);

        expect(result.details?.[0]).toEqual({ date: '2023-01-15', type: 'rent', amount: 658.06 });
        expect(result.details?.[1]).toEqual(expect.objectContaining({ type: 'rent', amount: 1200 }));
    });
});

describe('vorauszahlungWirksamAb', () => {
    it('keeps the first of a month and moves every other day to the next one', () => {
        expect(vorauszahlungWirksamAb('2026-03-01')).toBe('2026-03-01')
        expect(vorauszahlungWirksamAb('2026-03-02')).toBe('2026-04-01')
        expect(vorauszahlungWirksamAb('2026-09-30')).toBe('2026-10-01')
        expect(vorauszahlungWirksamAb('2026-12-31')).toBe('2027-01-01')
    })

    it('makes the missed-payment check and the Abrechnung expect the same amount in every month', () => {
        const nebenkosten = upsertNebenkostenScheduleEntry(
            [{ id: 'a', amount: '100', date: '2026-01-01' }],
            { amount: 120, date: vorauszahlungWirksamAb('2026-03-15') },
            'new'
        )
        const { monthlyPayments } = calculatePrepayments(
            { id: 't1', einzug: '2026-01-01', auszug: null, nebenkosten } as unknown as Parameters<typeof calculatePrepayments>[0],
            '2026-01-01',
            '2026-12-31'
        )
        expect(monthlyPayments.slice(1, 5).map(month => month.amount)).toEqual([100, 100, 120, 120])
        for (const { month, amount } of monthlyPayments) {
            expect(getNebenkostenAmountAt(nebenkosten, `${month}-01`)).toBe(amount)
        }
    })
})

describe('vorauszahlungVerschiebung', () => {
    const erster = { id: 'a', amount: '100', date: '2026-01-15' }
    const neu = (date: string, amount = '120') => ({ id: 'b', amount, date })
    const pruefe = (entry: { id: string; amount: string; date: string }, weitere: object[] = [], optionen = {}) =>
        vorauszahlungVerschiebung(entry, [erster, entry, ...weitere], { einzug: '2026-01-15', gespeichert: [erster], ...optionen })

    it('moves a change within a month to the next first, also before an amount is typed', () => {
        expect(pruefe(neu('2026-03-15'))).toEqual({ abDatum: '2026-04-01', belegt: false })
        expect(pruefe(neu('2026-12-31', ''))).toEqual({ abDatum: '2027-01-01', belegt: false })
    })

    it('keeps the first of a month, an empty date, the first entry and entries up to the move-in day', () => {
        expect(pruefe(neu('2026-04-01'))).toBeNull()
        expect(pruefe(neu(''))).toBeNull()
        expect(vorauszahlungVerschiebung(erster, [erster, neu('2026-04-01')], { einzug: null })).toBeNull()
        expect(pruefe(neu('2026-02-15'), [], { einzug: '2026-02-15' })).toBeNull()
    })

    it('keeps an entry already saved with that day, but moves it once its day changes', () => {
        const gespeichert = [erster, { id: 'b', amount: 120, date: '2026-03-15T00:00:00Z' }]
        expect(pruefe(neu('2026-03-15', '130'), [], { gespeichert })).toBeNull()
        expect(pruefe(neu('2026-03-16'), [], { gespeichert })).toEqual({ abDatum: '2026-04-01', belegt: false })
    })

    it('reports another entry up to the first it would move to', () => {
        const mit = (date: string, amount = '130') => pruefe(neu('2026-03-15'), [{ id: 'c', amount, date }])
        for (const date of ['2026-03-15', '2026-03-20', '2026-04-01']) expect(mit(date)?.belegt).toBe(true)
        expect(mit('2026-04-02')?.belegt).toBe(false)
        expect(mit('2026-03-10')?.belegt).toBe(false)
        expect(mit('2026-04-01', '')?.belegt).toBe(false)
    })
})

describe('upsertNebenkostenScheduleEntry', () => {
    it('appends a new dated entry', () => {
        expect(upsertNebenkostenScheduleEntry([{ id: 'a', amount: '80', date: '2025-01-01' }], { amount: 95, date: '2026-01-01' }, 'new'))
            .toEqual([{ id: 'a', amount: '80', date: '2025-01-01' }, { id: 'new', amount: '95', date: '2026-01-01' }])
    })

    it('replaces the amount of an entry with the same day', () => {
        expect(upsertNebenkostenScheduleEntry([{ id: 'a', amount: 80, date: '2026-01-01T00:00:00Z' }], { amount: 95, date: '2026-01-01' }, 'new'))
            .toEqual([{ id: 'a', amount: '95', date: '2026-01-01T00:00:00Z' }])
    })

    it('starts a schedule for a tenant without one', () => {
        expect(upsertNebenkostenScheduleEntry(null, { amount: 60, date: '2026-01-01' }, 'new'))
            .toEqual([{ id: 'new', amount: '60', date: '2026-01-01' }])
    })
})

describe('calculateMissedPayments mit geänderter Vorauszahlung (GH-23)', () => {
    const tenant = {
        name: 'Erika Beispiel',
        wohnung_id: 'w1',
        einzug: '2026-01-01',
        Wohnungen: { id: 'w1', miete: 0 },
        nebenkosten: [{ amount: '200', date: '2026-01-01' }, { amount: '250', date: '2027-01-01' }],
    };
    const paid = (monat: string, betrag: number) => ({ wohnung_id: 'w1', betrag, name: 'Nebenkosten', datum: `${monat}-03`, notiz: null });
    const jahr2026 = Array.from({ length: 12 }, (_, i) => paid(`2026-${String(i + 1).padStart(2, '0')}`, 200));

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2027-02-15T12:00:00Z'));
    });
    afterEach(() => jest.useRealTimers());

    it('macht bezahlte Monate vor der Erhöhung nicht zu Rückständen', () => {
        const result = calculateMissedPayments(tenant, [...jahr2026, paid('2027-01', 250), paid('2027-02', 250)], true);
        expect(result).toEqual({ rentMonths: 0, nebenkostenMonths: 0, totalAmount: 0, details: [] });
    });

    it('verlangt ab der Erhöhung den neuen Betrag', () => {
        const result = calculateMissedPayments(tenant, [...jahr2026, paid('2027-01', 200)], true);
        expect(result.details).toEqual([
            { date: '2027-01-01', type: 'nebenkosten', amount: 50 },
            { date: '2027-02-01', type: 'nebenkosten', amount: 250 },
        ]);
    });
});
