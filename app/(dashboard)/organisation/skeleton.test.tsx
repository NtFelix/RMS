import React from 'react';
import { render, screen } from '@testing-library/react';
import OrganisationLoading from './loading';
import { OrganisationAuditLogSkeleton, OrganisationDetailPaneSkeleton, OrganisationSkeleton } from './skeleton';
import {
  AUDIT_LOG_TABLE_COLUMNS,
  AUDIT_LOG_TABLE_GRID_TEMPLATE,
  AUDIT_LOG_TABLE_MIN_WIDTH,
  AUDIT_LOG_TABLE_USER_MIN,
} from '@/components/organisation/audit-log-table-columns';

describe('Organisation skeletons', () => {
  it('loading.tsx ist derselbe Platzhalter wie der der Seite', () => {
    expect(OrganisationLoading).toBe(OrganisationSkeleton);
  });

  it('zeigt Rail (Ansichten, Mitarbeiter, Kennzahlen) und Detailbereich als Ladezustand', () => {
    render(<OrganisationSkeleton />);

    expect(screen.getByRole('heading', { name: 'Organisation' })).toBeInTheDocument();
    ['Ansichten', 'Mitarbeiter', 'Kennzahlen'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
    expect(screen.getByRole('status', { name: 'Organisation wird geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('gibt dem Detailbereich auf Wunsch einen eigenen Namen (Platzhalter des Richtlinien-Tabs)', () => {
    render(<OrganisationDetailPaneSkeleton label="Richtlinien werden geladen" />);

    expect(screen.getByRole('status', { name: 'Richtlinien werden geladen' })).toBeInTheDocument();
  });

  // Kennzahlen-Zeilen wie RailStat (py-2.5 um eine 20-px-Zeile): ein festes h-10 wäre mit der divide-y-Linie 1 px kürzer
  it('baut die Kennzahlen-Zeilen mit der Geometrie der echten RailStat-Zeilen', () => {
    const { container } = render(<OrganisationSkeleton />);

    const stats = Array.from(container.querySelectorAll('.divide-y > div'));
    expect(stats).toHaveLength(4);
    stats.forEach((row) => {
      expect(row).toHaveClass('px-3', 'py-2.5');
      expect(row.className).not.toMatch(/\bh-10\b/);
    });
  });
});

describe('OrganisationAuditLogSkeleton', () => {
  it('nutzt das Spaltenraster und die Mindestbreite der echten Tabelle in Kopf- und Datenzeilen', () => {
    const { container } = render(<OrganisationAuditLogSkeleton />);

    expect(screen.getByRole('status', { name: 'Audit-Log wird geladen' })).toHaveAttribute('aria-busy', 'true');
    const grids = Array.from(container.querySelectorAll<HTMLElement>('div.grid'));
    // Kopfzeile + 12 Datenzeilen
    expect(grids).toHaveLength(13);
    grids.forEach((row) => expect(row.style.gridTemplateColumns).toBe(AUDIT_LOG_TABLE_GRID_TEMPLATE));
    expect((grids[0].parentElement as HTMLElement).style.minWidth).toBe(`${AUDIT_LOG_TABLE_MIN_WIDTH}px`);
  });

  it('hat dieselben Zeilenhöhen wie die Tabelle (Kopf h-10/md:h-12, Zeilen h-12)', () => {
    const { container } = render(<OrganisationAuditLogSkeleton />);

    const grids = Array.from(container.querySelectorAll<HTMLElement>('div.grid'));
    expect(grids[0]).toHaveClass('h-10', 'md:h-12');
    grids.slice(1).forEach((row) => expect(row).toHaveClass('h-12'));
  });
});

describe('AUDIT_LOG_TABLE_*', () => {
  it('hat im Raster eine Spur je Tabellenspalte und die Mindestbreite ist die Summe der Spalten', () => {
    // Checkbox, Zeitpunkt, Datenbereich, Aktion, Geändert von, Aktionen
    expect(AUDIT_LOG_TABLE_GRID_TEMPLATE.split(/ (?![^(]*\))/)).toHaveLength(6);
    expect(AUDIT_LOG_TABLE_GRID_TEMPLATE).toContain(`minmax(${AUDIT_LOG_TABLE_USER_MIN}px, 1fr)`);
    const fixed = Object.values(AUDIT_LOG_TABLE_COLUMNS).reduce((sum, w) => sum + w, 0);
    expect(AUDIT_LOG_TABLE_MIN_WIDTH).toBe(fixed + AUDIT_LOG_TABLE_USER_MIN);
  });
});
