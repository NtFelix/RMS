import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KontakteClientView from './client-wrapper';
import type { KontaktZeile } from '@/app/kontakte-actions';
import { useKontakteFlagStatus } from '@/hooks/use-kontakte-flag';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/hooks/use-kontakte-flag', () => ({ useKontakteFlagStatus: jest.fn() }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/app/kontakte-actions', () => ({
  aktualisiereKontaktAction: jest.fn(),
  anlegeKontaktAction: jest.fn(),
  loescheKontaktAction: jest.fn(),
}));

const mockFlag = useKontakteFlagStatus as jest.Mock;

const zeile = (id: string, vorname: string, nachname: string, extra: Partial<KontaktZeile> = {}): KontaktZeile =>
  ({
    id,
    anrede: 'keine_angabe',
    vorname,
    nachname,
    email: null,
    telefon: null,
    strasse: null,
    plz: null,
    ort: null,
    anzeigename: `${vorname} ${nachname}`,
    istMieter: false,
    istBewerber: false,
    ...extra,
  }) as KontaktZeile;

const KONTAKTE = [
  zeile('1', 'Anna', 'Alpha', { istMieter: true, ort: 'Beispielstadt' }),
  zeile('2', 'Bernd', 'Beta', { istBewerber: true, email: 'beta@example.test' }),
  zeile('3', 'Clara', 'Gamma'),
];

const renderView = (props: Partial<React.ComponentProps<typeof KontakteClientView>> = {}) =>
  render(
    <KontakteClientView
      initialKontakte={KONTAKTE}
      ladeFehler={null}
      canCreate
      canEdit
      canDelete
      {...props}
    />
  );

const namen = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);

describe('KontakteClientView (neues Layout)', () => {
  beforeEach(() => mockFlag.mockReturnValue(true));

  it('zeigt bis das Flag geladen ist das Seiten-Skeleton', () => {
    mockFlag.mockReturnValue(undefined);
    renderView();
    expect(screen.getByRole('status', { name: 'Kontakte werden geladen' })).toBeInTheDocument();
  });

  it('zeigt ohne Flag den Hinweis mit Weg zurück', () => {
    mockFlag.mockReturnValue(false);
    renderView();
    expect(screen.getByText('Dieser Bereich ist für Ihr Konto noch nicht verfügbar.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zurück zum Dashboard' })).toBeInTheDocument();
  });

  it('listet alle Personen und zählt die Rollen in der Rail', () => {
    renderView();
    expect(namen()).toEqual(['Anna Alpha', 'Bernd Beta', 'Clara Gamma']);
    expect(within(screen.getByTestId('filter-alle')).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByTestId('filter-mieter')).getByText('1')).toBeInTheDocument();
    expect(within(screen.getByTestId('filter-bewerber')).getByText('1')).toBeInTheDocument();
    expect(within(screen.getByTestId('filter-keine')).getByText('1')).toBeInTheDocument();
  });

  it('filtert über die Rail nach Rolle', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByTestId('filter-bewerber'));
    expect(namen()).toEqual(['Bernd Beta']);
    await user.click(screen.getByTestId('filter-keine'));
    expect(namen()).toEqual(['Clara Gamma']);
    await user.click(screen.getByTestId('filter-alle'));
    expect(namen()).toHaveLength(3);
  });

  it('sucht in Name, E-Mail, Telefon und Ort', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'Suchen' }));
    await user.type(screen.getByTestId('search-input'), 'beispielstadt');
    expect(namen()).toEqual(['Anna Alpha']);
  });

  it('zeigt bei leerem Suchergebnis den passenden Text', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'Suchen' }));
    await user.type(screen.getByTestId('search-input'), 'gibtesnicht');
    expect(screen.getByText('Keine Personen gefunden.')).toBeInTheDocument();
  });

  it('sortiert über den Spaltenkopf und setzt aria-sort', async () => {
    const user = userEvent.setup();
    renderView();
    const nameHeader = screen.getByRole('columnheader', { name: /Name/ });
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(nameHeader).getByRole('button'));
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending');
    expect(namen()).toEqual(['Clara Gamma', 'Bernd Beta', 'Anna Alpha']);
  });

  it('blendet Anlegen ohne Recht aus und Aktionen ohne Bearbeiten/Löschen', () => {
    renderView({ canCreate: false, canEdit: false, canDelete: false });
    expect(screen.queryByRole('button', { name: 'Person anlegen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Aktionen/ })).not.toBeInTheDocument();
  });

  it('öffnet den Dialog zum Anlegen über die Top-Bar', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByRole('button', { name: 'Person anlegen' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('öffnet beim Klick auf die Zeile den Bearbeiten-Dialog', async () => {
    const user = userEvent.setup();
    renderView();
    await user.click(screen.getByText('Bernd Beta'));
    expect(screen.getByRole('heading', { name: 'Person bearbeiten' })).toBeInTheDocument();
  });

  it('zeigt den Ladefehler als Hinweis', () => {
    renderView({ ladeFehler: 'Kontakte konnten nicht geladen werden.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Kontakte konnten nicht geladen werden.');
  });
});
