import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MailContextMenu } from './mail-context-menu';

// AlertDialog zählt seine Renders: ein Radix-Dialog ohne Inhalt ist im DOM unsichtbar, ob er gemountet ist, sieht man nur so
const mockAlertDialogRender = jest.fn();
jest.mock('@/components/ui/alert-dialog', () => {
  const actual = jest.requireActual('@/components/ui/alert-dialog');
  return {
    ...actual,
    AlertDialog: (props: React.ComponentProps<typeof actual.AlertDialog>) => {
      mockAlertDialogRender();
      return <actual.AlertDialog {...props} />;
    },
  };
});

const MAIL = { id: 'm-1', date: '2026-01-02T10:00:00', subject: 'Betreff Eins', sender: 'a@example.test', status: 'sent' as const, type: 'inbox' as const, hasAttachment: false, source: 'Mietevo' as const, read: false, favorite: false };

describe('MailContextMenu', () => {
  it('mounts the delete confirmation of a row only once it is opened', async () => {
    const user = userEvent.setup();
    const onDeletePermanently = jest.fn();
    render(
      <MailContextMenu mail={MAIL} onDeletePermanently={onDeletePermanently}>
        <div>Zeile</div>
      </MailContextMenu>,
    );
    expect(screen.queryByText('E-Mail löschen?')).not.toBeInTheDocument();
    expect(mockAlertDialogRender).not.toHaveBeenCalled();

    fireEvent.contextMenu(screen.getByText('Zeile'));
    await user.click(await screen.findByRole('menuitem', { name: 'Löschen' }));
    expect(await screen.findByText('E-Mail löschen?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    expect(onDeletePermanently).toHaveBeenCalledWith('m-1');
  });
});
