import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KontaktDialogs, { type KontaktDialogZustand } from './kontakt-dialogs';
import type { KontaktZeile } from '@/app/kontakte-actions';
import { aktualisiereKontaktAction, anlegeKontaktAction, loescheKontaktAction } from '@/app/kontakte-actions';
import { toast } from '@/hooks/use-toast';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/app/kontakte-actions', () => ({
  aktualisiereKontaktAction: jest.fn(),
  anlegeKontaktAction: jest.fn(),
  loescheKontaktAction: jest.fn(),
}));

const zeile = {
  id: 'k1',
  anrede: 'frau',
  vorname: 'Anna',
  nachname: 'Alpha',
  email: 'anna@example.test',
  telefon: null,
  strasse: null,
  plz: null,
  ort: 'Beispielstadt',
  anzeigename: 'Anna Alpha',
  istMieter: false,
  istBewerber: false,
} as KontaktZeile;

function renderDialogs(initial: { dialog?: KontaktDialogZustand; zumLoeschen?: KontaktZeile | null } = {}) {
  const onDialogClose = jest.fn();
  const onLoeschenClose = jest.fn();
  const ui = (dialog: KontaktDialogZustand, zumLoeschen: KontaktZeile | null) => (
    <KontaktDialogs dialog={dialog} onDialogClose={onDialogClose} zumLoeschen={zumLoeschen} onLoeschenClose={onLoeschenClose} />
  );
  const view = render(ui(initial.dialog ?? null, initial.zumLoeschen ?? null));
  return {
    onDialogClose,
    onLoeschenClose,
    update: (dialog: KontaktDialogZustand, zumLoeschen: KontaktZeile | null = null) => view.rerender(ui(dialog, zumLoeschen)),
  };
}

describe('KontaktDialogs', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders no window while both are closed', () => {
    renderDialogs();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('fills the form with the person on the first open (the module mounts together with the open state)', () => {
    renderDialogs({ dialog: { modus: 'bearbeiten', zeile } });

    expect(screen.getByRole('heading', { name: 'Person bearbeiten' })).toBeInTheDocument();
    expect(screen.getByLabelText('Vorname')).toHaveValue('Anna');
    expect(screen.getByLabelText('Ort')).toHaveValue('Beispielstadt');
  });

  it('starts empty when it opens to create after having edited a person (no values left over)', () => {
    const { update } = renderDialogs({ dialog: { modus: 'bearbeiten', zeile } });
    update(null);
    update({ modus: 'neu' });

    expect(screen.getByRole('heading', { name: 'Person anlegen' })).toBeInTheDocument();
    expect(screen.getByLabelText('Vorname')).toHaveValue('');
    expect(screen.getByLabelText('E-Mail')).toHaveValue('');
  });

  it('saves a new person with the entered values, then closes and refreshes', async () => {
    (anlegeKontaktAction as jest.Mock).mockResolvedValue({ success: true });
    const user = userEvent.setup();
    const { onDialogClose } = renderDialogs({ dialog: { modus: 'neu' } });

    await user.type(screen.getByLabelText('Nachname'), 'Beta');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(onDialogClose).toHaveBeenCalled());
    expect(anlegeKontaktAction).toHaveBeenCalledWith(expect.objectContaining({ nachname: 'Beta', anrede: 'keine_angabe' }));
    expect(toast).toHaveBeenCalledWith({ title: 'Person angelegt' });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('updates the edited person by id and keeps the window open with the error on failure', async () => {
    (aktualisiereKontaktAction as jest.Mock).mockResolvedValue({ success: false, error: 'Keine Berechtigung.' });
    const user = userEvent.setup();
    const { onDialogClose } = renderDialogs({ dialog: { modus: 'bearbeiten', zeile } });

    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Keine Berechtigung.');
    expect(aktualisiereKontaktAction).toHaveBeenCalledWith('k1', expect.objectContaining({ vorname: 'Anna' }));
    expect(onDialogClose).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('asks before deleting and deletes the person by id after the confirmation', async () => {
    (loescheKontaktAction as jest.Mock).mockResolvedValue({ success: true });
    const user = userEvent.setup();
    const { onLoeschenClose } = renderDialogs({ zumLoeschen: zeile });

    expect(screen.getByRole('alertdialog')).toHaveTextContent('Person löschen?');
    expect(loescheKontaktAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    await waitFor(() => expect(loescheKontaktAction).toHaveBeenCalledWith('k1'));
    expect(onLoeschenClose).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith({ title: 'Person in den Papierkorb verschoben' });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('reports a refused deletion as an error toast without refreshing', async () => {
    (loescheKontaktAction as jest.Mock).mockResolvedValue({ success: false, error: 'Noch als Mieter aktiv.' });
    const user = userEvent.setup();
    renderDialogs({ zumLoeschen: zeile });

    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({ variant: 'destructive', title: 'Person nicht gelöscht', description: 'Noch als Mieter aktiv.' })
    );
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
