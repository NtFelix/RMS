import {
  KONTAKT_ANREDE_CELL_CLASS,
  KONTAKT_ANREDE_COL_CLASS,
  KONTAKT_ANREDE_SKELETON_CLASS,
  KONTAKT_TABLE_COLUMNS,
  KONTAKT_TABLE_GRID_CLASS,
  KONTAKT_TABLE_MIN_WIDTH,
  KONTAKT_TABLE_NAME_SHARE,
  KONTAKT_TABLE_ORT_SHARE,
  kontaktTableGridStyle,
  kontaktTableGridTemplate,
} from './kontakte-table-columns';

// Seitenbreite bei 1280 px Viewport (Tabelle ohne Scrollen) und bei 1536 px Viewport (ab hier mit Anrede-Spalte)
const SEITE_1280 = 906;
const SEITE_1536 = 1162;
// ~190 px Text für eine übliche Adresse (vorname.nachname@firma.example) + 24 px Zellrand
const EMAIL_MIN = 190 + 24;

const rest = (breite: number, mitAnrede: boolean, mitAktionen = true) => {
  const fest =
    KONTAKT_TABLE_COLUMNS.telefon +
    KONTAKT_TABLE_COLUMNS.rollen +
    (mitAnrede ? KONTAKT_TABLE_COLUMNS.anrede : 0) +
    (mitAktionen ? KONTAKT_TABLE_COLUMNS.aktionen : 0);
  return breite - fest - ((KONTAKT_TABLE_NAME_SHARE + KONTAKT_TABLE_ORT_SHARE) / 100) * breite;
};

describe('kontaktTableGridTemplate', () => {
  it('lists the tracks in column order with the widths of the <col> elements', () => {
    expect(kontaktTableGridTemplate(true, true)).toBe(
      [
        `${KONTAKT_TABLE_NAME_SHARE}%`,
        `${KONTAKT_TABLE_COLUMNS.anrede}px`,
        'minmax(0, 1fr)',
        `${KONTAKT_TABLE_COLUMNS.telefon}px`,
        `${KONTAKT_TABLE_ORT_SHARE}%`,
        `${KONTAKT_TABLE_COLUMNS.rollen}px`,
        `${KONTAKT_TABLE_COLUMNS.aktionen}px`,
      ].join(' ')
    );
  });

  it('drops the actions track without the actions column', () => {
    const ohne = kontaktTableGridTemplate(false).split(' ');
    expect(ohne).toHaveLength(kontaktTableGridTemplate(true).split(' ').length - 1);
    expect(kontaktTableGridTemplate(false)).not.toContain(`${KONTAKT_TABLE_COLUMNS.aktionen}px`);
  });

  it('drops the anrede track below 2xl', () => {
    const ohne = kontaktTableGridTemplate(true, false).split(' ');
    expect(ohne).toHaveLength(kontaktTableGridTemplate(true, true).split(' ').length - 1);
    expect(kontaktTableGridTemplate(true, false)).not.toContain(`${KONTAKT_TABLE_COLUMNS.anrede}px`);
  });

  it('leaves the e-mail column a usable remainder at the minimum width of the table', () => {
    // unter 2xl ohne Anrede-Spalte
    expect(rest(KONTAKT_TABLE_MIN_WIDTH, false)).toBeGreaterThanOrEqual(EMAIL_MIN);
    expect(rest(KONTAKT_TABLE_MIN_WIDTH, false, false)).toBeGreaterThanOrEqual(EMAIL_MIN);
  });

  it('leaves the e-mail column at least 190 px of text on the page of a 1280 px viewport (906 px)', () => {
    expect(KONTAKT_TABLE_MIN_WIDTH).toBeLessThanOrEqual(SEITE_1280);
    expect(rest(SEITE_1280, false)).toBeGreaterThanOrEqual(EMAIL_MIN);
  });

  it('keeps the anrede column only where the e-mail column still gets 190 px of text (from 2xl, page 1162 px)', () => {
    expect(rest(SEITE_1536, true)).toBeGreaterThanOrEqual(EMAIL_MIN);
    // mit Anrede-Spalte bei 1280 px Viewport zu eng: genau deshalb ist sie dort ausgeblendet
    expect(rest(SEITE_1280, true)).toBeLessThan(EMAIL_MIN);
  });
});

describe('Anrede-Spalte unter 2xl ausgeblendet', () => {
  it('hides col, header cell, data cell and skeleton cell below 2xl and shows them from 2xl', () => {
    expect(KONTAKT_ANREDE_COL_CLASS.split(' ')).toEqual(['hidden', '2xl:table-column']);
    expect(KONTAKT_ANREDE_CELL_CLASS.split(' ')).toEqual(['hidden', '2xl:table-cell']);
    expect(KONTAKT_ANREDE_SKELETON_CLASS.split(' ')).toEqual(['hidden', '2xl:block']);
  });

  it('switches the skeleton grid from the grid without anrede to the grid with anrede at 2xl', () => {
    expect(KONTAKT_TABLE_GRID_CLASS).toContain('[grid-template-columns:var(--kontakt-grid)]');
    expect(KONTAKT_TABLE_GRID_CLASS).toContain('2xl:[grid-template-columns:var(--kontakt-grid-2xl)]');
    const style = kontaktTableGridStyle(true) as Record<string, string>;
    expect(style['--kontakt-grid']).toBe(kontaktTableGridTemplate(true, false));
    expect(style['--kontakt-grid-2xl']).toBe(kontaktTableGridTemplate(true, true));
    const ohneRechte = kontaktTableGridStyle(false) as Record<string, string>;
    expect(ohneRechte['--kontakt-grid']).toBe(kontaktTableGridTemplate(false, false));
    expect(ohneRechte['--kontakt-grid-2xl']).toBe(kontaktTableGridTemplate(false, true));
  });
});
