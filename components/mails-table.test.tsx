import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MailsTable } from './mails-table';
import { MAILS_TABLE_COLUMNS, MAILS_TABLE_MIN_WIDTH, MAILS_TABLE_SENDER_SHARE } from './mails-table-columns';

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

  it('lays the columns out from the shared grid (table-fixed, colgroup, minimum width)', () => {
    render(<MailsTable mails={MAILS} />);

    const table = screen.getByRole('table');
    expect(table).toHaveClass('table-fixed');
    expect(table).toHaveStyle({ minWidth: `${MAILS_TABLE_MIN_WIDTH}px` });
    const cols = Array.from(table.querySelectorAll('col')) as HTMLElement[];
    expect(cols.map((col) => col.style.width)).toEqual([
      `${MAILS_TABLE_COLUMNS.select}px`,
      `${MAILS_TABLE_COLUMNS.status}px`,
      `${MAILS_TABLE_SENDER_SHARE}%`,
      '',
      `${MAILS_TABLE_COLUMNS.datum}px`,
      `${MAILS_TABLE_COLUMNS.quelle}px`,
      `${MAILS_TABLE_COLUMNS.aktionen}px`,
    ]);
    // Eine Spalte je Kopfzelle, sonst verschiebt sich das Raster
    expect(cols).toHaveLength(within(table).getAllByRole('columnheader').length);
  });

  it('truncates sender and subject in a shrinkable flex item instead of capping them with a max width', () => {
    render(<MailsTable mails={MAILS} />);

    for (const text of ['absender.eins@example.test', 'Betreff Eins']) {
      const el = screen.getByText(text);
      expect(el).toHaveClass('truncate', 'min-w-0');
      expect(el.className).not.toMatch(/max-w-/);
      expect(el.parentElement).toHaveClass('min-w-0');
    }
  });

  it('keeps the action column padding at md and up (TableCell sets md:p-4)', () => {
    render(<MailsTable mails={MAILS} />);

    const cell = screen.getAllByRole('row')[1].lastElementChild as HTMLElement;
    expect(cell).toHaveClass('pl-0', 'pr-2', 'md:pl-0', 'md:pr-2', 'md:py-4');
  });

  it('does not scale the select-all checkbox on hover', () => {
    render(<MailsTable mails={MAILS} />);

    expect(screen.getByRole('checkbox', { name: 'Alle E-Mails auswählen' }).className).not.toMatch(/scale/);
  });

  it('mounts the delete confirmation only once it was opened', async () => {
    const user = userEvent.setup();
    const onDeletePermanently = jest.fn();
    render(<MailsTable mails={MAILS} onDeletePermanently={onDeletePermanently} />);
    expect(screen.queryByText('E-Mail löschen?')).not.toBeInTheDocument();
    expect(mockAlertDialogRender).not.toHaveBeenCalled();

    await user.click(within(screen.getAllByRole('row')[1]).getByRole('button', { name: 'Löschen' }));
    expect(await screen.findByText('E-Mail löschen?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    expect(onDeletePermanently).toHaveBeenCalledWith('m-1');
  });
});
