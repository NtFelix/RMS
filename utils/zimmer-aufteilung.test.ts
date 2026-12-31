/**
 * Unit tests of the room suggestion (GH-33): order of the reasons, key date rules, rounding by largest remainder and
 * invalid input. The end-to-end numbers (rooms -> contract area -> Abrechnung) are in abrechnung-golden-wg-zimmer.test.ts.
 * Expected values are worked out by hand, all data is synthetic.
 */
import type { Zimmer, ZimmerVertrag, ZimmerZuordnung } from '@/types/Zimmer';
import { berechneZimmerVorschlag, KEIN_VORSCHLAG_TEXTE, type ZimmerVorschlagEingabe } from './zimmer-aufteilung';

const STICHTAG = '2025-03-01';

const raum = (id: string, flaeche: number, typ: Zimmer['typ'] = 'einzeln'): Zimmer => ({ id, name: id, flaeche, typ });
const vertrag = (id: string, beginn = '2024-01-01', ende: string | null = null): ZimmerVertrag => ({ id, beginn, ende, flaeche: null });
const zuordnung = (zimmerId: string, mietverhaeltnisId: string, ab = '2024-01-01', bis: string | null = null): ZimmerZuordnung => ({
  id: `zu-${zimmerId}-${mietverhaeltnisId}-${ab}`,
  zimmer_id: zimmerId,
  mietverhaeltnis_id: mietverhaeltnisId,
  gueltig_ab: ab,
  gueltig_bis: bis,
});

/** 70 m² flat share: A 30, B 10 (single), common 30. Tenancies a and b run, each has its room. */
const standard = (aenderungen: Partial<ZimmerVorschlagEingabe> = {}): ZimmerVorschlagEingabe => ({
  wohnungsgroesse: 70,
  zimmer: [raum('a', 30), raum('b', 10), raum('k', 30, 'gemeinschaft')],
  zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-b')],
  vertraege: [vertrag('mv-a'), vertrag('mv-b')],
  stichtag: STICHTAG,
  verteilung: 'gleich',
  ...aenderungen,
});

const kein = (grund: string, differenz?: number) =>
  differenz === undefined ? { status: 'kein_vorschlag', grund } : { status: 'kein_vorschlag', grund, differenz };

describe('berechneZimmerVorschlag', () => {
  describe('suggestion', () => {
    it('gleich: A 30 + 15 = 45 m², B 10 + 15 = 25 m², no vacancy', () => {
      expect(berechneZimmerVorschlag(standard())).toEqual({
        status: 'vorschlag',
        vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }, { mietverhaeltnisId: 'mv-b', flaeche: 25 }],
        leerstand: 0,
      });
    });

    it('groesse: A 30 × 70/40 = 52.5 m², B 10 × 70/40 = 17.5 m²', () => {
      expect(berechneZimmerVorschlag(standard({ verteilung: 'groesse' }))).toEqual({
        status: 'vorschlag',
        vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 52.5 }, { mietverhaeltnisId: 'mv-b', flaeche: 17.5 }],
        leerstand: 0,
      });
    });

    it('keeps the order of the tenancies and lists only the running ones', () => {
      const result = berechneZimmerVorschlag(standard({
        vertraege: [vertrag('mv-b'), vertrag('mv-alt', '2020-01-01', '2024-12-31'), vertrag('mv-a')],
      }));
      expect(result).toEqual({
        status: 'vorschlag',
        vertraege: [{ mietverhaeltnisId: 'mv-b', flaeche: 25 }, { mietverhaeltnisId: 'mv-a', flaeche: 45 }],
        leerstand: 0,
      });
    });

    it('a tenancy with two rooms gets the sum of both effective areas', () => {
      // rooms 20, 15, 15, common 20: gleich 26.67 + 21.67 = 48.34 and 21.66; groesse 28 + 21 = 49 and 21
      const zimmer = [raum('r1', 20), raum('r2', 15), raum('r3', 15), raum('k', 20, 'gemeinschaft')];
      const zuordnungen = [zuordnung('r1', 'mv-a'), zuordnung('r2', 'mv-a'), zuordnung('r3', 'mv-b')];
      const flaechen = (verteilung: 'gleich' | 'groesse') => {
        const v = berechneZimmerVorschlag(standard({ zimmer, zuordnungen, verteilung }));
        return v.status === 'vorschlag' ? v.vertraege.map(x => x.flaeche) : v;
      };
      expect(flaechen('gleich')).toEqual([48.34, 21.66]);
      expect(flaechen('groesse')).toEqual([49, 21]);
    });

    it('the same room assigned twice to the same tenancy counts once', () => {
      const result = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('a', 'mv-a', '2025-01-01'), zuordnung('b', 'mv-b')],
      }));
      expect(result).toMatchObject({ status: 'vorschlag', vertraege: [{ flaeche: 45 }, { flaeche: 25 }] });
    });

    it('an empty room stays vacancy with its effective area (gleich 25 m², groesse 17.5 m²)', () => {
      const ohneB = { zuordnungen: [zuordnung('a', 'mv-a')], vertraege: [vertrag('mv-a')] };
      expect(berechneZimmerVorschlag(standard({ ...ohneB, verteilung: 'gleich' }))).toEqual({
        status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }], leerstand: 25,
      });
      expect(berechneZimmerVorschlag(standard({ ...ohneB, verteilung: 'groesse' }))).toEqual({
        status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 52.5 }], leerstand: 17.5,
      });
    });

    it('works without common area: effective area = room area', () => {
      const result = berechneZimmerVorschlag(standard({ wohnungsgroesse: 40, zimmer: [raum('a', 30), raum('b', 10)] }));
      expect(result).toMatchObject({ status: 'vorschlag', vertraege: [{ flaeche: 30 }, { flaeche: 10 }], leerstand: 0 });
    });
  });

  describe('rounding by largest remainder', () => {
    const drei = (verteilung: 'gleich' | 'groesse', flaechen: number[], gemeinschaft: number) => {
      const zimmer = [...flaechen.map((f, i) => raum(`r${i}`, f)), raum('k', gemeinschaft, 'gemeinschaft')];
      const groesse = flaechen.reduce((a, b) => a + b, 0) + gemeinschaft;
      const v = berechneZimmerVorschlag({
        wohnungsgroesse: groesse,
        zimmer,
        zuordnungen: flaechen.map((_, i) => zuordnung(`r${i}`, `mv-${i}`)),
        vertraege: flaechen.map((_, i) => vertrag(`mv-${i}`)),
        stichtag: STICHTAG,
        verteilung,
      });
      if (v.status !== 'vorschlag') throw new Error(v.grund);
      return v.vertraege.map(x => x.flaeche);
    };

    it('ties: the missing hundredth goes to the first room (3 × 20 m² + 10 m²)', () => {
      expect(drei('gleich', [20, 20, 20], 10)).toEqual([23.34, 23.33, 23.33]);
      expect(drei('groesse', [20, 20, 20], 10)).toEqual([23.34, 23.33, 23.33]);
    });

    it('the largest remainder wins over the order: rooms 1 / 1 / 2 m² and 0.01 m² common area (groesse)', () => {
      // hundredths: rooms 100, 100, 200, common 1, apartment 401. exact = room × 401/400: 100.25, 100.25, 200.5
      // floors 100, 100, 200 (sum 400), one hundredth missing: remainders .25, .25, .5 -> the third room, not the first
      expect(drei('groesse', [1, 1, 2], 0.01)).toEqual([1, 1, 2.01]);
    });

    it('gleich: every hundredth is handed out, the sum is exactly the apartment size (3 rooms 10.01 / 20 / 30 m², common 7 m²)', () => {
      // exact: + 7/3 = 2.333333 each: 12.343333, 22.333333, 32.333333 -> floors 12.34, 22.33, 32.33 (sum 67.00), apartment 67.01 -> 1 missing
      // remainders .3333 each (equal) -> the first room
      expect(drei('gleich', [10.01, 20, 30], 7)).toEqual([12.35, 22.33, 32.33]);
    });
  });

  describe('key date', () => {
    it('a tenancy that starts on the key date and one that ends on it are running (both inclusive)', () => {
      const result = berechneZimmerVorschlag(standard({
        stichtag: '2025-03-01',
        vertraege: [vertrag('mv-a', '2025-03-01', null), vertrag('mv-b', '2024-01-01', '2025-03-01')],
        zuordnungen: [zuordnung('a', 'mv-a', '2025-03-01'), zuordnung('b', 'mv-b', '2024-01-01', '2025-03-01')],
      }));
      // both tenancies and both assignments count on their boundary day: nothing is vacant
      expect(result).toEqual({
        status: 'vorschlag',
        vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }, { mietverhaeltnisId: 'mv-b', flaeche: 25 }],
        leerstand: 0,
      });
    });

    it('a tenancy that ended the day before or starts the day after is not running', () => {
      expect(berechneZimmerVorschlag(standard({
        vertraege: [vertrag('mv-a'), vertrag('mv-b', '2024-01-01', '2025-02-28')],
      }))).toMatchObject({ status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }], leerstand: 25 });
      expect(berechneZimmerVorschlag(standard({
        vertraege: [vertrag('mv-a'), vertrag('mv-b', '2025-03-02', null)],
      }))).toMatchObject({ status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }], leerstand: 25 });
    });

    it('an assignment outside the key date does not count: the room is vacant', () => {
      const result = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-b', '2025-03-02'), zuordnung('b', 'mv-a', '2024-01-01', '2025-02-28')],
        vertraege: [vertrag('mv-a')],
      }));
      expect(result).toEqual({ status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 45 }], leerstand: 25 });
    });

    it('a stored time of day does not matter', () => {
      const result = berechneZimmerVorschlag(standard({
        vertraege: [vertrag('mv-a', '2024-01-01T00:00:00Z', '2025-03-01T00:00:00Z'), vertrag('mv-b')],
      }));
      expect(result.status).toBe('vorschlag');
    });

    it.each(['', '01.03.2025', '2025-3-1', 'heute'])('throws for the invalid key date "%s" instead of reporting "no tenancy"', stichtag => {
      expect(() => berechneZimmerVorschlag(standard({ stichtag }))).toThrow(RangeError);
    });
  });

  describe('assignments that are ignored', () => {
    it('assignments to common rooms and to unknown rooms are ignored', () => {
      const result = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-b'), zuordnung('k', 'mv-a'), zuordnung('gibt-es-nicht', 'mv-b')],
      }));
      expect(result).toMatchObject({ status: 'vorschlag', vertraege: [{ flaeche: 45 }, { flaeche: 25 }] });
    });

    it('an assignment to a tenancy that is not running (or unknown) is ignored', () => {
      const result = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-b'), zuordnung('b', 'mv-vorbei'), zuordnung('a', 'mv-unbekannt')],
        vertraege: [vertrag('mv-a'), vertrag('mv-b'), vertrag('mv-vorbei', '2020-01-01', '2024-12-31')],
      }));
      expect(result).toMatchObject({ status: 'vorschlag', vertraege: [{ flaeche: 45 }, { flaeche: 25 }] });
    });
  });

  describe('reasons without suggestion, in this order', () => {
    it.each([null, Number.NaN, Number.POSITIVE_INFINITY, 0, -5, 0.004])('wohnungsgroesse_fehlt for the apartment size %s', groesse => {
      expect(berechneZimmerVorschlag(standard({ wohnungsgroesse: groesse }))).toEqual(kein('wohnungsgroesse_fehlt'));
    });

    it('keine_wg: fewer than two single rooms (common rooms do not count)', () => {
      expect(berechneZimmerVorschlag(standard({ zimmer: [raum('a', 40), raum('k', 30, 'gemeinschaft')] }))).toEqual(kein('keine_wg'));
      expect(berechneZimmerVorschlag(standard({ zimmer: [raum('k', 30, 'gemeinschaft'), raum('l', 40, 'gemeinschaft')] }))).toEqual(kein('keine_wg'));
      expect(berechneZimmerVorschlag(standard({ zimmer: [] }))).toEqual(kein('keine_wg'));
    });

    it('keine_wg is not decided by the number of tenants: two tenancies in two rooms are fine, one tenancy in two rooms too', () => {
      const einVertrag = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-a')], vertraege: [vertrag('mv-a')],
      }));
      expect(einVertrag).toEqual({ status: 'vorschlag', vertraege: [{ mietverhaeltnisId: 'mv-a', flaeche: 70 }], leerstand: 0 });
    });

    it('flaeche_passt_nicht: difference = sum of all rooms minus apartment size', () => {
      expect(berechneZimmerVorschlag(standard({ wohnungsgroesse: 75 }))).toEqual(kein('flaeche_passt_nicht', -5));
      expect(berechneZimmerVorschlag(standard({ wohnungsgroesse: 69.5 }))).toEqual(kein('flaeche_passt_nicht', 0.5));
    });

    it('flaeche_passt_nicht: a difference of one hundredth is a difference', () => {
      expect(berechneZimmerVorschlag(standard({ wohnungsgroesse: 70.01 }))).toEqual(kein('flaeche_passt_nicht', -0.01));
    });

    it('flaeche_passt_nicht: comparison in hundredths, no floating point noise (0.1 + 0.2 m² = 0.3 m²)', () => {
      const result = berechneZimmerVorschlag(standard({
        wohnungsgroesse: 0.6, zimmer: [raum('a', 0.1), raum('b', 0.2), raum('k', 0.3, 'gemeinschaft')],
      }));
      expect(result.status).toBe('vorschlag');
    });

    it.each([0, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0.004])(
      'flaeche_passt_nicht (without difference) for the invalid room area %s, also in a common room',
      flaeche => {
        expect(berechneZimmerVorschlag(standard({ zimmer: [raum('a', 30), raum('b', flaeche), raum('k', 30, 'gemeinschaft')] }))).toEqual(kein('flaeche_passt_nicht'));
        expect(berechneZimmerVorschlag(standard({ zimmer: [raum('a', 30), raum('b', 10), raum('k', flaeche, 'gemeinschaft')] }))).toEqual(kein('flaeche_passt_nicht'));
      }
    );

    it('kein_vertrag: no tenancy on the key date', () => {
      expect(berechneZimmerVorschlag(standard({ vertraege: [] }))).toEqual(kein('kein_vertrag'));
      expect(berechneZimmerVorschlag(standard({ vertraege: [vertrag('mv-a', '2020-01-01', '2024-12-31')] }))).toEqual(kein('kein_vertrag'));
    });

    it('zimmer_mehrfach_belegt: one room in two different running tenancies on the key date', () => {
      expect(berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('a', 'mv-b'), zuordnung('b', 'mv-b')],
      }))).toEqual(kein('zimmer_mehrfach_belegt'));
    });

    it('zimmer_mehrfach_belegt is only about the key date: a handover on another day is fine', () => {
      const result = berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('b', 'mv-b', '2024-01-01', '2025-02-28'), zuordnung('b', 'mv-b', '2025-03-01')],
      }));
      expect(result.status).toBe('vorschlag');
    });

    it('vertrag_ohne_zimmer: a running tenancy without a single room (or only with a common room)', () => {
      expect(berechneZimmerVorschlag(standard({ vertraege: [vertrag('mv-a'), vertrag('mv-b'), vertrag('mv-c')] }))).toEqual(kein('vertrag_ohne_zimmer'));
      expect(berechneZimmerVorschlag(standard({
        zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('k', 'mv-b')],
      }))).toEqual(kein('vertrag_ohne_zimmer'));
    });

    describe('order', () => {
      const alleFehler = (aenderungen: Partial<ZimmerVorschlagEingabe>) =>
        standard({
          // wrong size, one single room only, no tenancy
          wohnungsgroesse: 99, zimmer: [raum('a', 30), raum('k', 30, 'gemeinschaft')], zuordnungen: [], vertraege: [], ...aenderungen,
        });

      it('wohnungsgroesse_fehlt comes before keine_wg', () => {
        expect(berechneZimmerVorschlag(alleFehler({ wohnungsgroesse: null }))).toEqual(kein('wohnungsgroesse_fehlt'));
      });
      it('keine_wg comes before flaeche_passt_nicht', () => {
        expect(berechneZimmerVorschlag(alleFehler({}))).toEqual(kein('keine_wg'));
      });
      it('flaeche_passt_nicht comes before kein_vertrag', () => {
        expect(berechneZimmerVorschlag(standard({ wohnungsgroesse: 99, vertraege: [] }))).toEqual(kein('flaeche_passt_nicht', -29));
      });
      it('kein_vertrag comes before zimmer_mehrfach_belegt and vertrag_ohne_zimmer', () => {
        expect(berechneZimmerVorschlag(standard({ vertraege: [], zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('a', 'mv-b')] }))).toEqual(kein('kein_vertrag'));
      });
      it('zimmer_mehrfach_belegt comes before vertrag_ohne_zimmer', () => {
        expect(berechneZimmerVorschlag(standard({
          zuordnungen: [zuordnung('a', 'mv-a'), zuordnung('a', 'mv-b')], vertraege: [vertrag('mv-a'), vertrag('mv-b'), vertrag('mv-c')],
        }))).toEqual(kein('zimmer_mehrfach_belegt'));
      });
    });
  });

  describe('input is not changed', () => {
    it('does not mutate its arguments and is repeatable', () => {
      const eingabe = standard();
      const kopie = JSON.parse(JSON.stringify(eingabe));
      const erstes = berechneZimmerVorschlag(eingabe);
      expect(eingabe).toEqual(kopie);
      expect(berechneZimmerVorschlag(eingabe)).toEqual(erstes);
    });
  });
});

describe('KEIN_VORSCHLAG_TEXTE', () => {
  const GRUENDE = ['wohnungsgroesse_fehlt', 'keine_wg', 'flaeche_passt_nicht', 'zimmer_mehrfach_belegt', 'vertrag_ohne_zimmer', 'kein_vertrag'] as const;

  it('has exactly one text per reason', () => {
    expect(Object.keys(KEIN_VORSCHLAG_TEXTE).sort()).toEqual([...GRUENDE].sort());
  });

  it.each(GRUENDE)('%s: German, formal address, tells the user what to do, no em dash', grund => {
    const text = KEIN_VORSCHLAG_TEXTE[grund];
    expect(text.length).toBeGreaterThan(40);
    expect(text).toMatch(/\bBitte\b/);
    expect(text).toMatch(/\bSie\b/);
    expect(text).not.toMatch(/[—–]/);
    expect(text).not.toMatch(/\bdu\b|\bdein/i);
  });
});
