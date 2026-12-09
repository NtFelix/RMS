import { RAIL_ROUTES, routeHasRail } from './rail-routes'

describe('routeHasRail', () => {
  it.each([
    ['/haeuser', true],
    ['/haeuser/123', true],
    ['/haeuserliste', false],
    ['/organisation', true],
    ['/organisation/123', true],
    ['/organisationen', false],
    ['/wohnungen', false],
    ['/', false],
    [null, false],
  ])('%s -> %s', (path, expected) => {
    expect(routeHasRail(path)).toBe(expected)
  })
})

describe('RAIL_ROUTES', () => {
  // Jede Seite mit SecondaryRail steht hier, sonst schrumpft main beim Laden um die Spaltenbreite (Layout-Shift)
  it.each(['/haeuser', '/organisation'])('enthält %s', (route) => {
    expect(RAIL_ROUTES).toContain(route)
  })
})
