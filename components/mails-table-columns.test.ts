import {
  MAILS_TABLE_COLUMNS,
  MAILS_TABLE_GRID_TEMPLATE,
  MAILS_TABLE_MIN_WIDTH,
  MAILS_TABLE_SENDER_SHARE,
} from './mails-table-columns'

describe('mails table columns', () => {
  it('lists the grid in column order: checkbox, status, sender share, subject rest, date, source, actions', () => {
    expect(MAILS_TABLE_GRID_TEMPLATE).toBe(
      [
        `${MAILS_TABLE_COLUMNS.select}px`,
        `${MAILS_TABLE_COLUMNS.status}px`,
        `${MAILS_TABLE_SENDER_SHARE}%`,
        'minmax(0, 1fr)',
        `${MAILS_TABLE_COLUMNS.datum}px`,
        `${MAILS_TABLE_COLUMNS.quelle}px`,
        `${MAILS_TABLE_COLUMNS.aktionen}px`,
      ].join(' '),
    )
  })

  it('leaves the flexible columns room at the minimum width (no scrolling at 1280 px viewport = 906 px table)', () => {
    const fixed = Object.values(MAILS_TABLE_COLUMNS).reduce((sum, width) => sum + width, 0)
    const sender = (MAILS_TABLE_MIN_WIDTH * MAILS_TABLE_SENDER_SHARE) / 100
    const subject = MAILS_TABLE_MIN_WIDTH - fixed - sender

    expect(MAILS_TABLE_MIN_WIDTH).toBeLessThanOrEqual(906)
    expect(sender).toBeGreaterThanOrEqual(160)
    expect(subject).toBeGreaterThanOrEqual(200)
  })
})
