import {
  KONTAKT_TABLE_COLUMNS,
  KONTAKT_TABLE_MIN_WIDTH,
  KONTAKT_TABLE_NAME_SHARE,
  KONTAKT_TABLE_ORT_SHARE,
  kontaktTableGridTemplate,
} from './kontakte-table-columns';

describe('kontaktTableGridTemplate', () => {
  it('lists the tracks in column order with the widths of the <col> elements', () => {
    expect(kontaktTableGridTemplate()).toBe(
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

  it('leaves the e-mail column a usable remainder at the minimum width of the table', () => {
    const fest = Object.values(KONTAKT_TABLE_COLUMNS).reduce((summe, breite) => summe + breite, 0);
    const anteile = ((KONTAKT_TABLE_NAME_SHARE + KONTAKT_TABLE_ORT_SHARE) / 100) * KONTAKT_TABLE_MIN_WIDTH;
    expect(KONTAKT_TABLE_MIN_WIDTH - fest - anteile).toBeGreaterThanOrEqual(120);
  });
});
