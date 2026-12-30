import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HouseEditModal } from './house-edit-modal';
import { deleteHouseAction } from '@/app/(dashboard)/haeuser/actions';
import { starteLoeschenMitKautionen } from '@/lib/kautionen-loeschen';
import { useModalStore } from '@/hooks/use-modal-store';
import { toast } from '@/hooks/use-toast';

jest.mock('@/app/(dashboard)/haeuser/actions', () => ({
  deleteHouseAction: jest.fn(),
}));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/lib/kautionen-loeschen', () => ({
  // Standard: keine gebuchte Kaution betroffen -> die übliche Frage wird gezeigt
  starteLoeschenMitKautionen: jest.fn(async (_tabelle, _ids, handlers) => handlers.einfach()),
}));
jest.mock('@/hooks/use-onboarding-store', () => ({
  useOnboardingStore: Object.assign(jest.fn(() => ({})), { getState: () => ({ completeStep: jest.fn() }) }),
}));

// jsdom kennt ResizeObserver nicht (ScrollArea)
global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const mockDelete = deleteHouseAction as jest.Mock;
const mockStart = starteLoeschenMitKautionen as jest.Mock;

const closeHouseModal = jest.fn();
const houseModalOnSuccess = jest.fn();

async function klickeLoeschen() {
  const user = userEvent.setup();
  render(<HouseEditModal serverAction={jest.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Löschen' }));
  return user;
}

describe('HouseEditModal delete with Kautionen overview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useModalStore as unknown as jest.Mock).mockReturnValue({
      isHouseModalOpen: true,
      closeHouseModal,
      houseInitialData: { id: 'house-1', name: 'Haus Alpha', ort: 'Berlin' },
      houseModalOnSuccess,
      isHouseModalDirty: false,
      setHouseModalDirty: jest.fn(),
    });
    mockDelete.mockResolvedValue({ success: true });
  });

  it('loads the impact first, then asks the usual question and deletes', async () => {
    const user = await klickeLoeschen();

    await waitFor(() => expect(mockStart).toHaveBeenCalledWith('Haeuser', ['house-1'], expect.any(Object)));
    expect(mockDelete).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Löschen' }));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('house-1'));
    await waitFor(() => expect(houseModalOnSuccess).toHaveBeenCalledWith({ deleted: true, id: 'house-1' }));
  });

  it('with booked deposits: no second question, the confirmed overview deletes right away', async () => {
    mockStart.mockImplementationOnce(async (_tabelle, _ids, handlers) => handlers.loeschen());
    await klickeLoeschen();

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('house-1'));
    expect(screen.queryByText('Haus löschen?')).not.toBeInTheDocument();
    await waitFor(() => expect(houseModalOnSuccess).toHaveBeenCalledWith({ deleted: true, id: 'house-1' }));
  });

  it('does not delete and shows no question when the overview is cancelled', async () => {
    mockStart.mockImplementationOnce(async () => undefined);
    await klickeLoeschen();

    await waitFor(() => expect(mockStart).toHaveBeenCalled());
    expect(mockDelete).not.toHaveBeenCalled();
    expect(houseModalOnSuccess).not.toHaveBeenCalled();
    expect(screen.queryByText('Haus löschen?')).not.toBeInTheDocument();
  });

  it('hides the delete button when houseModalCanDelete is false and shows it when true or omitted', () => {
    (useModalStore as unknown as jest.Mock).mockReturnValue({
      isHouseModalOpen: true,
      closeHouseModal,
      houseInitialData: { id: 'house-1', name: 'Haus Alpha', ort: 'Berlin' },
      houseModalOnSuccess,
      houseModalCanDelete: false,
      isHouseModalDirty: false,
      setHouseModalDirty: jest.fn(),
    });

    const { rerender } = render(<HouseEditModal serverAction={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Löschen' })).not.toBeInTheDocument();

    (useModalStore as unknown as jest.Mock).mockReturnValue({
      isHouseModalOpen: true,
      closeHouseModal,
      houseInitialData: { id: 'house-1', name: 'Haus Alpha', ort: 'Berlin' },
      houseModalOnSuccess,
      houseModalCanDelete: true,
      isHouseModalDirty: false,
      setHouseModalDirty: jest.fn(),
    });

    rerender(<HouseEditModal serverAction={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Löschen' })).toBeInTheDocument();
  });
});

describe('HouseEditModal number of apartments', () => {
  const serverAction = jest.fn();

  async function speichereMit(haus: object | undefined, eingabe: string | null) {
    (useModalStore as unknown as jest.Mock).mockReturnValue({
      isHouseModalOpen: true,
      closeHouseModal,
      houseInitialData: haus,
      isHouseModalDirty: false,
      setHouseModalDirty: jest.fn(),
    });
    const user = userEvent.setup();
    render(<HouseEditModal serverAction={serverAction} />);
    if (!haus) await user.type(screen.getByLabelText('Name des neuen Hauses'), 'Haus Neu');
    const feld = screen.getByLabelText('Wohnungen');
    if (eingabe !== null) {
      await user.clear(feld);
      if (eingabe) await user.type(feld, eingabe);
    }
    await user.click(screen.getByRole('button', { name: haus ? 'Änderungen speichern' : 'Haus anlegen' }));
    return feld;
  }
  const gesendet = () => serverAction.mock.calls[0][1] as FormData;
  const haus = { id: 'house-1', name: 'Haus Alpha', ort: 'Musterstadt', totalApartments: 3 };

  beforeEach(() => {
    jest.clearAllMocks();
    serverAction.mockResolvedValue({ success: true });
  });

  it('shows how many apartments are created and does not send an untouched field', async () => {
    const feld = await speichereMit(haus, null);

    expect(feld).toHaveValue('');
    expect(feld).toHaveAttribute('placeholder', 'Automatisch (3 angelegt)');
    await waitFor(() => expect(serverAction).toHaveBeenCalled());
    expect(gesendet().has('wohnungen_gesamt')).toBe(false);
  });

  it('sends a changed number', async () => {
    await speichereMit(haus, '4');
    await waitFor(() => expect(serverAction).toHaveBeenCalled());
    expect(gesendet().get('wohnungen_gesamt')).toBe('4');
  });

  it('sends the number for a new house', async () => {
    await speichereMit(undefined, '6');
    await waitFor(() => expect(serverAction).toHaveBeenCalled());
    expect(gesendet().get('wohnungen_gesamt')).toBe('6');
  });

  it('shows the stored number and sends an empty value to clear it', async () => {
    await speichereMit({ ...haus, wohnungen_gesamt: 4 }, '');
    await waitFor(() => expect(serverAction).toHaveBeenCalled());
    expect(gesendet().get('wohnungen_gesamt')).toBe('');
  });

  it('keeps a house editable when more apartments were created than the stored number', async () => {
    const feld = await speichereMit({ ...haus, wohnungen_gesamt: 2 }, null);
    expect(feld).toHaveValue('2');
    await waitFor(() => expect(serverAction).toHaveBeenCalled());
  });

  it.each([['2', 'bereits 3 Wohnungen angelegt'], ['0', 'ganze Zahl'], ['4,5', 'ganze Zahl']])('rejects %p', async (eingabe, meldung) => {
    await speichereMit(haus, eingabe);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining(meldung) }));
    expect(serverAction).not.toHaveBeenCalled();
  });
});
