import React from 'react';
import { render, screen } from '@testing-library/react';
import AgentenLoading from './agenten/loading';
import AgentErgebnisseLoading from './agenten/results/loading';
import { AgentenSkeleton, AgentErgebnisseSkeleton } from './agenten/skeleton';
import EinstellungenLoading from './einstellungen/loading';
import SucheLoading from './suche/loading';
import MieterLoading from './mieter/loading';
import HaeuserLoading from './(objekte)/haeuser/loading';
import KontakteLoading from './kontakte/loading';
import WohnungenLoading from './(objekte)/wohnungen/loading';
import FinanzenLoading from './finanzen/loading';
import BetriebskostenLoading from './betriebskosten/loading';
import DateienLoading from './dateien/loading';
import TodosLoading from './todos/loading';
import { MieterSkeleton } from './mieter/skeleton';
import { HaeuserLaden } from './(objekte)/haeuser/laden';
import { HaeuserSkeleton } from './(objekte)/haeuser/skeleton';
import { KontakteSkeleton } from './kontakte/skeleton';
import { WohnungenSkeleton } from './(objekte)/wohnungen/skeleton';
import { FinanzenSkeleton } from './finanzen/skeleton';
import { BetriebskostenSkeleton } from './betriebskosten/skeleton';
import { STAT_CARD_ROW_CLASS } from '@/components/skeletons/stat-cards-skeleton';
import { DateienSkeleton } from './dateien/skeleton';
import { TodosSkeleton } from './todos/skeleton';
import DashboardLoading from './dashboard/loading';
import { DashboardSkeleton } from './dashboard/skeleton';
import { StatCard } from '@/components/common/stat-card';
import { SummaryCard, SummaryCardPlaceholder } from '@/components/common/summary-card';

// Routes whose page awaits request data before rendering must not fall back to the dashboard home skeleton
// ((dashboard)/loading.tsx), so each of them has a loading state that mirrors its own layout.
describe('route loading states', () => {
  it.each([
    ['suche', SucheLoading],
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
    ['haeuser', HaeuserLoading, HaeuserLaden],
    ['kontakte', KontakteLoading, KontakteSkeleton],
    ['wohnungen', WohnungenLoading, WohnungenSkeleton],
    ['finanzen', FinanzenLoading, FinanzenSkeleton],
    ['betriebskosten', BetriebskostenLoading, BetriebskostenSkeleton],
    ['dateien', DateienLoading, DateienSkeleton],
    ['todos', TodosLoading, TodosSkeleton],
    ['dashboard', DashboardLoading, DashboardSkeleton],
  ])('%s loading.tsx renders the same skeleton as the page fallback', (_name, Loading, Skeleton) => {
    expect(Loading).toBe(Skeleton);
  });
});

describe('list route skeletons', () => {
  // Neues Layout: Kennzahlen stehen in der Secondary Rail, das Skeleton zeigt Top-Bar und Tabellenzeilen ohne KPI-Reihe
  // (Häuser: nur der Inhalt, Rail und Top-Bar stehen im Layout (objekte))
  it.each([
    ['Häuser', HaeuserSkeleton, 'Häuser werden geladen', 'Häuser gesamt'],
    ['Mieter', MieterSkeleton, 'Mieter werden geladen', 'Mieter gesamt'],
  ])('%s (neues Layout) announces itself without the old KPI row', (_name, Skeleton, label, kpi) => {
    render(<Skeleton />);

    expect(screen.getByRole('status', { name: label })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(kpi)).not.toBeInTheDocument();
  });

  it('Häuser (Layout objekte) renders only the content: no rail and no top bar', () => {
    render(<HaeuserSkeleton />);

    expect(screen.getByRole('status', { name: 'Häuser werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    ['Ansichten', 'Kennzahlen', 'Filter'].forEach((label) => expect(screen.queryByText(label)).not.toBeInTheDocument());
  });

  // Dokumente (neues Layout): Karten-Raster statt Tabelle, Speicher-Kennzahlen und Kategorien stehen in der Rail
  it('Dokumente (neues Layout) announces itself and shows the rail instead of the old summary cards', () => {
    render(<DateienSkeleton />);

    expect(screen.getByRole('status', { name: 'Dokumente werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Dokumente' })).toBeInTheDocument();
    expect(screen.getByText('Kategorien')).toBeInTheDocument();
    expect(screen.queryByText('Dateien hochladen')).not.toBeInTheDocument();
  });

  // Aufgaben (neues Layout): Hauptbereich ist ein Kalender, die Kennzahlen stehen in der Secondary Rail
  it('Aufgaben (neues Layout) announces itself as a busy status', () => {
    render(<TodosSkeleton />);

    expect(screen.getByRole('status', { name: 'Aufgaben werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  // Maße im Produktions-Build bei 1280 px gemessen (Skeleton gegen geladene Seite): sonst springt der Kalender um 2 px
  // und die Rail-Abschnitte darunter um 15 px
  it('Aufgaben-Skeleton hat die Maße der geladenen Seite (Kalender-Kopf 42 px, Kennzahl-Zeilen 41/41/41/52 px)', () => {
    const { container } = render(<TodosSkeleton />);

    const pill = container.querySelector('.h-\\[42px\\]');
    expect(pill).toHaveClass('w-[216px]');
    expect(container.querySelectorAll('.h-\\[41px\\]')).toHaveLength(3);
    expect(container.querySelectorAll('.h-\\[52px\\]')).toHaveLength(1);
  });

  it('Wohnungen (neues Layout) announces itself without the old KPI row', () => {
    render(<WohnungenSkeleton />);

    expect(screen.getByRole('status', { name: 'Wohnungen werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Wohnungen gesamt')).not.toBeInTheDocument();
    // Rail und Top-Bar stehen im Layout (objekte), der Skeleton zeigt nur den Inhalt
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('Betriebskosten (neues Layout) announces itself with its own rail, without the old tab and button skeleton', () => {
    render(<BetriebskostenSkeleton />);

    expect(screen.getByRole('status', { name: 'Betriebskosten werden geladen' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('heading', { name: 'Betriebskosten' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kennzahlen' })).toBeInTheDocument();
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

// KI-Agenten (neues Layout): loading.tsx der Routen ist das Skeleton mit eigener Rail, ohne die alte Überschrift
describe('agenten skeletons', () => {
  it('loading.tsx of both routes is the skeleton of the page', () => {
    expect(AgentenLoading).toBe(AgentenSkeleton);
    expect(AgentErgebnisseLoading).toBe(AgentErgebnisseSkeleton);
  });

  it.each([
    ['Agenten', AgentenSkeleton, 'Agenten werden geladen'],
    ['Ergebnisse', AgentErgebnisseSkeleton, 'Ergebnisse werden geladen'],
  ])('%s announces itself as a busy status', (_name, Skeleton, label) => {
    render(<Skeleton />);

    expect(screen.getByRole('status', { name: label })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('KI-Agenten Overview')).not.toBeInTheDocument();
  });
});
