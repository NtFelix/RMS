import { routeHasRail } from './rail-routes'

describe('routeHasRail', () => {
  it.each([
    ['/haeuser', true],
    ['/haeuser/123', true],
    ['/dateien', true],
    ['/dateien/Rechnungen/2024', true],
    ['/dateienliste', false],
    ['/haeuserliste', false],
    ['/wohnungen', false],
    ['/', false],
    [null, false],
  ])('%s -> %s', (path, expected) => {
    expect(routeHasRail(path)).toBe(expected)
  })
})
