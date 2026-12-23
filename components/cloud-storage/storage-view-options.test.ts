import {
  compareItems,
  fileExtension,
  fileMatchesFilter,
  folderMatchesFilter,
  isDocumentFile,
  isImageFile,
  recentCutoff,
} from '@/components/cloud-storage/storage-view-options'

const NOW = new Date('2026-06-15T12:00:00Z').getTime()
const DAY = 24 * 60 * 60 * 1000

describe('storage view options', () => {
  it('reads the extension in lower case and treats names without a dot as having none', () => {
    expect(fileExtension('Bericht.PDF')).toBe('pdf')
    expect(fileExtension('archiv.tar.gz')).toBe('gz')
    expect(fileExtension('pdf')).toBe('')
  })

  it('classifies images and documents by extension', () => {
    expect(isImageFile('foto.JPG')).toBe(true)
    expect(isImageFile('foto.pdf')).toBe(false)
    expect(isDocumentFile('vertrag.docx')).toBe(true)
    expect(isDocumentFile('tabelle.xlsx')).toBe(false)
  })

  it('filters files by category and keeps folders only for all, folders and recent', () => {
    const cutoff = recentCutoff(NOW)
    const fresh = { name: 'neu.txt', updated_at: new Date(NOW - 2 * DAY).toISOString() }
    const old = { name: 'alt.png', updated_at: new Date(NOW - 30 * DAY).toISOString() }

    expect(fileMatchesFilter(fresh, 'all', cutoff)).toBe(true)
    expect(fileMatchesFilter(fresh, 'folders', cutoff)).toBe(false)
    expect(fileMatchesFilter(old, 'images', cutoff)).toBe(true)
    expect(fileMatchesFilter(fresh, 'images', cutoff)).toBe(false)
    expect(fileMatchesFilter(fresh, 'documents', cutoff)).toBe(true)
    expect(fileMatchesFilter(fresh, 'recent', cutoff)).toBe(true)
    expect(fileMatchesFilter(old, 'recent', cutoff)).toBe(false)

    expect(['all', 'folders', 'recent', 'images', 'documents'].map((f) => folderMatchesFilter(f as never))).toEqual([
      true, true, true, false, false,
    ])
  })

  it('sorts by key and direction and falls back to the name on a tie', () => {
    const a = { name: 'a.pdf', size: 10, updated_at: '2026-01-02T00:00:00Z' }
    const b = { name: 'b.pdf', size: 10, updated_at: '2026-01-01T00:00:00Z' }
    const c = { name: 'c.txt', size: 30, updated_at: '2026-01-03T00:00:00Z' }
    const sorted = (key: Parameters<typeof compareItems>[2], dir: 'asc' | 'desc') =>
      [a, b, c].sort((x, y) => compareItems(x, y, key, dir)).map((i) => i.name)

    expect(sorted('name', 'asc')).toEqual(['a.pdf', 'b.pdf', 'c.txt'])
    expect(sorted('name', 'desc')).toEqual(['c.txt', 'b.pdf', 'a.pdf'])
    expect(sorted('size', 'desc')).toEqual(['c.txt', 'a.pdf', 'b.pdf'])
    expect(sorted('date', 'desc')).toEqual(['c.txt', 'a.pdf', 'b.pdf'])
    expect(sorted('date', 'asc')).toEqual(['b.pdf', 'a.pdf', 'c.txt'])
    expect(sorted('type', 'asc')).toEqual(['a.pdf', 'b.pdf', 'c.txt'])
  })

  it('treats folders without date and size as equal and orders them by name', () => {
    const folders = [{ name: 'Zeta' }, { name: 'Alpha' }]
    expect(folders.sort((x, y) => compareItems(x, y, 'size', 'desc')).map((f) => f.name)).toEqual(['Alpha', 'Zeta'])
  })
})
