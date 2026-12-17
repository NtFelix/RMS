import { RAIL_ROUTES, routeHasRail } from './rail-routes'

describe('routeHasRail', () => {
  it.each([
    ['/haeuser', true],
    ['/haeuser/123', true],
    ['/agenten', true],
    ['/agenten/results', true],
    ['/agentenliste', false],
    ['/dateien', true],
    ['/dateien/Rechnungen/2024', true],
    ['/dateienliste', false],
    ['/haeuserliste', false],
    ['/betriebskosten', true],
    ['/betriebskosten/123', true],
    ['/betriebskostenliste', false],
    ['/finanzen', true],
    ['/finanzen/123', true],
    ['/finanzenliste', false],
    ['/wohnungen', true],
    ['/wohnungen/123', true],
    ['/wohnungenliste', false],
    ['/suche', false],
    ['/mieter', true],
    ['/mieter/123', true],
    ['/mieterliste', false],
    ['/mails', true],
    ['/mails/123', true],
    ['/mailsliste', false],
    ['/todos', true],
    ['/todos/123', true],
    ['/todoslist', false],
    ['/kontakte', true],
    ['/kontakte/123', true],
    ['/kontakteliste', false],
    ['/organisation', true],
    ['/organisation/123', true],
    ['/organisationen', false],
    ['/dashboard', true],
    ['/dashboard/x', true],
    ['/dashboardx', false],
    ['/', false],
    [null, false],
  ])('%s -> %s', (path, expected) => {
    expect(routeHasRail(path)).toBe(expected)
  })
})

describe('RAIL_ROUTES', () => {
  // Jede Seite mit SecondaryRail steht hier, sonst schrumpft main beim Laden um die Spaltenbreite (Layout-Shift)
  it.each(['/haeuser', '/betriebskosten', '/finanzen', '/wohnungen', '/mieter', '/mails', '/todos', '/kontakte', '/organisation', '/dashboard'])('enthält %s', (route) => {
    expect(RAIL_ROUTES).toContain(route)
  })
})
