import {
  FINANCE_TABLE_COLUMNS,
  FINANCE_TABLE_GRID_TEMPLATE,
  FINANCE_TABLE_MIN_WIDTH,
  FINANCE_TABLE_WOHNUNG_SHARE,
} from './finance-table-columns'

describe('Spaltenraster der Transaktionen-Tabelle', () => {
  const fixed = Object.values(FINANCE_TABLE_COLUMNS).reduce((sum, width) => sum + width, 0)

  it('das Grid des Skeletons hat eine Spalte je <col> der Tabelle, in derselben Reihenfolge und Breite', () => {
    expect(FINANCE_TABLE_GRID_TEMPLATE.split(' ').filter((track) => !track.startsWith('minmax(0,') && track !== '1fr)')).toEqual([
      `${FINANCE_TABLE_COLUMNS.select}px`,
      `${FINANCE_TABLE_WOHNUNG_SHARE}%`,
      `${FINANCE_TABLE_COLUMNS.datum}px`,
      `${FINANCE_TABLE_COLUMNS.betrag}px`,
      `${FINANCE_TABLE_COLUMNS.typ}px`,
      `${FINANCE_TABLE_COLUMNS.aktionen}px`,
    ])
    // Bezeichnung (Position 2) nimmt den Rest
    expect(FINANCE_TABLE_GRID_TEMPLATE).toMatch(/^\d+px minmax\(0, 1fr\) /)
  })

  it('bei der Mindestbreite bleibt für die Bezeichnung Platz neben Avatar (36 px), Abstand (12 px) und Zellrand (24 px)', () => {
    const wohnung = (FINANCE_TABLE_MIN_WIDTH * FINANCE_TABLE_WOHNUNG_SHARE) / 100
    const bezeichnung = FINANCE_TABLE_MIN_WIDTH - fixed - wohnung
    expect(bezeichnung - 24 - 36 - 12).toBeGreaterThanOrEqual(150)
    // Die Wohnung-Spalte fasst ihre Kopfzelle (Symbol, Beschriftung, Sortierpfeil, Zellrand ~134 px)
    expect(wohnung).toBeGreaterThanOrEqual(134)
  })

  it('die Mindestbreite passt in die Seite bei 1280 px Viewport (906 px), die Tabelle scrollt dort nicht', () => {
    expect(FINANCE_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906)
  })
})
