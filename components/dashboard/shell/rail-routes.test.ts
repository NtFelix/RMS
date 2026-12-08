import { RAIL_ROUTES, routeHasRail } from './rail-routes'

describe('routeHasRail', () => {
  it.each([
    ['/haeuser', true],
    ['/haeuser/123', true],
    ['/haeuserliste', false],
    ['/wohnungen', true],
    ['/wohnungen/123', true],
    ['/wohnungenliste', false],
    ['/suche', false],
    ['/', false],
    [null, false],
  ])('%s -> %s', (path, expected) => {
    expect(routeHasRail(path)).toBe(expected)
  })
})

describe('RAIL_ROUTES', () => {
  // Jede Seite mit SecondaryRail steht hier, sonst schrumpft main beim Laden um die Spaltenbreite (Layout-Shift)
  it.each(['/haeuser', '/wohnungen'])('enthält %s', (route) => {
    expect(RAIL_ROUTES).toContain(route)
  })
})
