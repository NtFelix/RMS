import React from 'react';
import { render, screen } from '@testing-library/react';
import AgentenLoading from './agenten/loading';
import EinstellungenLoading from './einstellungen/loading';
import SucheLoading from './suche/loading';
import MieterLoading from './mieter/loading';
import HaeuserLoading from './haeuser/loading';
import WohnungenLoading from './wohnungen/loading';
import FinanzenLoading from './finanzen/loading';
import { MieterSkeleton } from './mieter/skeleton';
import { HaeuserSkeleton } from './haeuser/skeleton';
import { WohnungenSkeleton } from './wohnungen/skeleton';
import { FinanzenSkeleton } from './finanzen/skeleton';
import { STAT_CARD_ROW_CLASS } from '@/components/skeletons/stat-cards-skeleton';
import { StatCard } from '@/components/common/stat-card';
import { SummaryCard, SummaryCardPlaceholder } from '@/components/common/summary-card';

// Routes whose page awaits request data before rendering must not fall back to the dashboard home skeleton
// ((dashboard)/loading.tsx), so each of them has a loading state that mirrors its own layout.
describe('route loading states', () => {
  it.each([
    ['suche', SucheLoading],
    ['agenten', AgentenLoading],
  ])('%s announces itself as a busy status', (_name, Loading) => {
    render(<Loading />);

    expect(screen.getByRole('status', { name: 'Wird geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('einstellungen renders the settings section skeleton, not the dashboard home grid', () => {
    const { container } = render(<EinstellungenLoading />);

    expect(container.firstElementChild).toHaveClass('space-y-6');
    expect(container.querySelector('.md\\:auto-rows-\\[140px\\]')).not.toBeInTheDocument();
  });

  // page.tsx uses the same skeleton as its Suspense fallback, so loading.tsx must be that component.
  it.each([
    ['mieter', MieterLoading, MieterSkeleton],
    ['haeuser', HaeuserLoading, HaeuserSkeleton],
    ['wohnungen', WohnungenLoading, WohnungenSkeleton],
    ['finanzen', FinanzenLoading, FinanzenSkeleton],
  ])('%s loading.tsx renders the same skeleton as the page fallback', (_name, Loading, Skeleton) => {
    expect(Loading).toBe(Skeleton);
  });
});

// Mieter, Häuser and Wohnungen replace these skeletons with a client view whose stat cards are the real StatCard in
// STAT_CARD_ROW_CLASS. The skeleton uses the same component and row class, so the card height cannot drift.
describe('list route skeletons', () => {
  it.each([
    ['Mieter', MieterSkeleton, 'Mieter werden geladen', ['Mieter gesamt', 'Aktiv / Ehemalig', 'Ø Nebenkosten']],
    [
      'Wohnungen',
      WohnungenSkeleton,
      'Wohnungen werden geladen',
      ['Wohnungen gesamt', 'Frei / Vermietet', 'Ø Miete', 'Ø Preis pro m²'],
    ],
  ])('%s announces itself and shows its stat cards in the real row layout', (_name, Skeleton, label, titles) => {
    render(<Skeleton />);

    expect(screen.getByRole('status', { name: label })).toHaveAttribute('aria-busy', 'true');
    titles.forEach((title) => expect(screen.getByText(title)).toBeInTheDocument());
    const row = screen.getByText(titles[0]).closest('.flex-1')?.parentElement;
    expect(row).toHaveClass(...STAT_CARD_ROW_CLASS.split(' '));
    expect(row?.children).toHaveLength(titles.length);
  });

  // Neues Layout: Kennzahlen stehen in der Secondary Rail, das Skeleton zeigt Top-Bar und Tabellenzeilen ohne KPI-Reihe
  it('Häuser (neues Layout) announces itself without the old KPI row', () => {
    render(<HaeuserSkeleton />);

    expect(screen.getByRole('status', { name: 'Häuser werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Häuser gesamt')).not.toBeInTheDocument();
  });

  it('StatCard shows a placeholder instead of the value while loading', () => {
    const { container } = render(<StatCard title="Mieter gesamt" value="" icon={null} loading />);

    expect(container.querySelector('.text-2xl .animate-pulse')).toBeInTheDocument();
  });
});

// Finanzen (neues Layout) opens on the "Transaktionen" view: the skeleton shows the rail sections and the table
// rows, the figures themselves are not held back as cards any more.
describe('finanzen skeleton', () => {
  it('announces itself and shows the rail sections without the old summary cards', () => {
    render(<FinanzenSkeleton />);

    expect(screen.getByRole('status', { name: 'Finanzen werden geladen' })).toHaveAttribute('aria-busy', 'true');
    ['Ansichten', 'Ø pro Monat', 'Prognose', 'Gefiltert', 'Typ'].forEach((label) =>
      expect(screen.getByText(label)).toBeInTheDocument()
    );
    ['Ø Monatliche Einnahmen', 'Jahresprognose', 'Gefilterte Einnahmen', 'Aktueller Saldo'].forEach((title) =>
      expect(screen.queryByText(title)).not.toBeInTheDocument()
    );
  });

  it('SummaryCardPlaceholder has the same card classes as SummaryCard and holds only the value back', () => {
    const { container: real } = render(<SummaryCard title="Saldo" value={5} icon={null} description="Text" />);
    const { container: placeholder } = render(<SummaryCardPlaceholder title="Saldo" icon={null} description="Text" />);

    expect(placeholder.firstElementChild?.className).toBe(real.firstElementChild?.className);
    expect(placeholder.querySelector('.text-2xl .animate-pulse')).toBeInTheDocument();
    expect(placeholder.textContent).toBe('SaldoText');
  });
});
