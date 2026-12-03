import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MailsTable } from './mails-table';

const MAILS = [
  { id: 'm-1', date: '2026-01-02T10:00:00', subject: 'Betreff Eins', sender: 'absender.eins@example.test', status: 'sent' as const, type: 'inbox' as const, hasAttachment: true, source: 'Mietevo' as const, read: false, favorite: true },
  { id: 'm-2', date: '2026-01-03T11:30:00', subject: 'Betreff Zwei', sender: 'absender.zwei@example.test', status: 'sent' as const, type: 'inbox' as const, hasAttachment: false, source: 'Gmail' as const, read: true, favorite: false },
];

describe('MailsTable', () => {
  it('marks the active sort column with aria-sort', () => {
    render(<MailsTable mails={MAILS} sortKey="subject" sortDirection="asc" onSortChange={jest.fn()} />);

    expect(screen.getByRole('columnheader', { name: /Betreff/ })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: /Datum/ })).not.toHaveAttribute('aria-sort');
  });

  it('sorts by a header via keyboard and toggles the direction of the active column', async () => {
    const user = userEvent.setup();
    const onSortChange = jest.fn();
    render(<MailsTable mails={MAILS} sortKey="date" sortDirection="desc" onSortChange={onSortChange} />);

    await user.click(within(screen.getByRole('columnheader', { name: /Datum/ })).getByRole('button'));
    expect(onSortChange).toHaveBeenLastCalledWith('date', 'asc');

    await user.click(within(screen.getByRole('columnheader', { name: /Absender/ })).getByRole('button'));
    expect(onSortChange).toHaveBeenLastCalledWith('sender', 'asc');
  });

  it('opens a mail by click and by keyboard on the row', async () => {
    const user = userEvent.setup();
    const onMailClick = jest.fn();
    render(<MailsTable mails={MAILS} onMailClick={onMailClick} />);

    const rows = screen.getAllByRole('row');
    await user.click(screen.getByText('Betreff Eins'));
    expect(onMailClick).toHaveBeenLastCalledWith(MAILS[0]);

    rows[2].focus();
    await user.keyboard('{Enter}');
    expect(onMailClick).toHaveBeenLastCalledWith(MAILS[1]);
  });

  it('does not open the mail when the checkbox is used', async () => {
    const user = userEvent.setup();
    const onMailClick = jest.fn();
    const onSelectionChange = jest.fn();
    render(<MailsTable mails={MAILS} onMailClick={onMailClick} selectedMails={new Set()} onSelectionChange={onSelectionChange} />);

    await user.click(screen.getByRole('checkbox', { name: 'E-Mail Betreff Eins auswählen' }));

    expect(onSelectionChange).toHaveBeenCalledWith(new Set(['m-1']));
    expect(onMailClick).not.toHaveBeenCalled();
  });

  it('keeps cells on one line and names the icons for assistive technology', () => {
    render(<MailsTable mails={MAILS} />);

    expect(screen.getByText('Betreff Eins')).toHaveClass('truncate');
    expect(screen.getByText('Betreff Eins')).toHaveAttribute('title', 'Betreff Eins');
    expect(screen.getByText('Mit Anhang')).toBeInTheDocument();
    expect(screen.getByText('Favorit')).toBeInTheDocument();
  });

  it('shows the empty state without mails', () => {
    render(<MailsTable mails={[]} />);

    expect(screen.getByText('Keine E-Mails gefunden')).toBeInTheDocument();
  });
});
