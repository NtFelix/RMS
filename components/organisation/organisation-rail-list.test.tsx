import React from 'react';
import { renderToString } from 'react-dom/server';
import { render } from '@testing-library/react';
import {
  ORGANISATION_RAIL_LIST_MIN_ROWS,
  OrganisationRailList,
  OrganisationRailListSkeleton,
} from './organisation-rail-list';

// Reserve der Rail-Liste: 3 Zeilen à 32 px + 2 Abstände à 4 px = 104 px (6,5 rem). Der Kennzahlen-Abschnitt darunter
// rückt sonst bei jeder Abweichung zwischen Platzhalter und echter Mitgliederzahl.
describe('OrganisationRailList', () => {
  it('reserviert die Höhe von drei Zeilen und wächst bei längeren Listen mit (kein innerer Scrollbereich)', () => {
    const { container } = render(<OrganisationRailList><span>x</span></OrganisationRailList>);
    const list = container.firstElementChild as HTMLElement;

    expect(ORGANISATION_RAIL_LIST_MIN_ROWS).toBe(3);
    expect(list).toHaveClass('flex', 'flex-col', 'gap-1', 'min-h-26');
    expect(list.className).not.toMatch(/(^|\s)(h-|max-h|overflow)/);
  });
});

describe('OrganisationRailListSkeleton', () => {
  const rowCount = (html: string) => (html.match(/class="flex h-8 items-center px-2"/g) ?? []).length;

  it('zeigt standardmäßig die reservierten drei Zeilen', () => {
    expect(rowCount(renderToString(<OrganisationRailListSkeleton label="Mitarbeiter" />))).toBe(3);
  });

  it('zeigt eine Zeile je Eintrag, aber nie weniger als die Reserve', () => {
    expect(rowCount(renderToString(<OrganisationRailListSkeleton label="Richtlinien" rows={0} />))).toBe(3);
    expect(rowCount(renderToString(<OrganisationRailListSkeleton label="Richtlinien" rows={1} />))).toBe(3);
    expect(rowCount(renderToString(<OrganisationRailListSkeleton label="Richtlinien" rows={5} />))).toBe(5);
  });

  it('nutzt denselben Abschnitt und denselben Listen-Container wie die echte Liste', () => {
    const real = renderToString(
      <section className="flex flex-col gap-1">
        <div className="flex h-6 items-center justify-between gap-2 px-2"><h3 className="truncate text-xs font-medium text-muted-foreground">Mitarbeiter</h3></div>
        <OrganisationRailList>{null}</OrganisationRailList>
      </section>,
    );
    const placeholder = renderToString(<OrganisationRailListSkeleton label="Mitarbeiter" />);

    const listOpen = (html: string) => html.match(/<div class="flex min-h-26 flex-col gap-1">/)?.[0];
    expect(listOpen(real)).toBeDefined();
    expect(listOpen(placeholder)).toBe(listOpen(real));
    expect(placeholder.startsWith('<section class="flex flex-col gap-1"><div class="flex h-6 items-center justify-between gap-2 px-2">')).toBe(true);
  });
});
