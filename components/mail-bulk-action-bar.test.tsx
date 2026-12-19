import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MailBulkActionBar } from './mail-bulk-action-bar';

jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }));

function renderBar(selected: string[], overrides: Partial<React.ComponentProps<typeof MailBulkActionBar>> = {}) {
  const handlers = {
    onClearSelection: jest.fn(),
    onExport: jest.fn(),
    onMarkAsRead: jest.fn(),
    onMarkAsUnread: jest.fn(),
    onToggleFavorite: jest.fn(),
    onArchive: jest.fn(),
    onDeletePermanently: jest.fn(),
    onMoveToFolder: jest.fn(),
  };
  render(<MailBulkActionBar selectedMails={new Set(selected)} mails={[]} {...handlers} {...overrides} />);
  return handlers;
}

describe('MailBulkActionBar', () => {
  it('renders nothing without a selection', () => {
    renderBar([]);

    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('shows the selection pill with the count and the actions', () => {
    renderBar(['m-1', 'm-2']);

    const toolbar = screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' });
    expect(toolbar).toHaveTextContent('2 E-Mails ausgewählt');
    for (const name of ['Lesestatus', 'Favorit', 'Verschieben', 'Archivieren', 'Exportieren', 'Löschen']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('uses the singular for one mail', () => {
    renderBar(['m-1']);

    expect(screen.getByRole('toolbar')).toHaveTextContent('1 E-Mail ausgewählt');
  });

  it('calls the handlers of the direct actions', async () => {
    const user = userEvent.setup();
    const handlers = renderBar(['m-1']);

    await user.click(screen.getByRole('button', { name: 'Archivieren' }));
    await user.click(screen.getByRole('button', { name: 'Exportieren' }));
    await user.click(screen.getByRole('button', { name: 'Favorit' }));
    await user.click(screen.getByRole('button', { name: 'Auswahl aufheben' }));

    expect(handlers.onArchive).toHaveBeenCalledTimes(1);
    expect(handlers.onExport).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleFavorite).toHaveBeenCalledTimes(1);
    expect(handlers.onClearSelection).toHaveBeenCalledTimes(1);
  });

  it('asks for confirmation before deleting permanently', async () => {
    const user = userEvent.setup();
    const handlers = renderBar(['m-1', 'm-2']);

    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    expect(handlers.onDeletePermanently).not.toHaveBeenCalled();
    expect(await screen.findByText('E-Mails löschen?')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Löschen' }).at(-1)!);
    expect(handlers.onDeletePermanently).toHaveBeenCalledTimes(1);
  });
});
