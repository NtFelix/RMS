import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MailsClientView from './client-wrapper';
import type { LegacyMail } from '@/types/Mail';
import { getEmailSummary } from '@/lib/email-utils';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }));
jest.mock('@/lib/email-utils', () => ({
  getEmailSummary: jest.fn(async () => ({
    total: 12, unread: 3, inbox: 7, sent: 4, drafts: 1, archive: 0, trash: 0, spam: 0, favorites: 2,
  })),
  updateEmailReadStatus: jest.fn(),
  toggleEmailFavorite: jest.fn(),
  moveEmailToFolder: jest.fn(),
  deleteEmailPermanently: jest.fn(),
}));
// Die Factory läuft erst beim ersten Laden des Moduls: so lässt sich prüfen, wann die Detailansicht geladen wird
const mockDetailPanelLoaded = jest.fn();
jest.mock('@/components/mail-detail-panel', () => {
  mockDetailPanelLoaded();
  return {
    MailDetailPanel: ({ mail }: { mail: LegacyMail }) => <div data-testid="mail-detail">{mail.subject}</div>,
  };
});
jest.mock('@/components/mails-table', () => ({
  MailsTable: ({ mails, onMailClick, sortKey, sortDirection, onSelectionChange, hasMore }: any) => (
    <div data-testid="mails-table">
      <div data-testid="has-more">{String(hasMore)}</div>
      <div data-testid="sort-value">{`${sortKey}:${sortDirection}`}</div>
      {mails.map((mail: LegacyMail) => (
        <button key={mail.id} onClick={() => onMailClick(mail)}>{mail.subject}</button>
      ))}
      <button onClick={() => onSelectionChange(new Set([mails[0]?.id]))}>Erste auswählen</button>
    </div>
  ),
}));

const MAILS: LegacyMail[] = [
  { id: 'm-1', date: '2026-01-02T10:00:00Z', subject: 'Betreff Eingang', sender: 'a@example.test', status: 'sent', type: 'inbox', hasAttachment: false, source: 'Mietevo', read: false, favorite: false },
  { id: 'm-2', date: '2026-01-03T10:00:00Z', subject: 'Betreff Entwurf', sender: 'b@example.test', status: 'draft', type: 'inbox', hasAttachment: false, source: 'Mietevo', read: true, favorite: false },
  { id: 'm-3', date: '2026-01-04T10:00:00Z', subject: 'Betreff Gesendet', sender: 'c@example.test', status: 'sent', type: 'outbox', hasAttachment: true, source: 'Gmail', read: true, favorite: true },
];

describe('MailsClientView', () => {
  beforeEach(() => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => [],
      headers: { get: () => '0' },
    })) as unknown as typeof fetch;
  });

  it('renders the folders as rail navigation with the inbox active', async () => {
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    expect(screen.getByRole('button', { name: 'Posteingang' })).toHaveAttribute('aria-pressed', 'true');
    for (const name of [/^Entwürfe/, /^Gesendet/, /^Favoriten/, /^Archiv/]) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
    }
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  });

  it('shows the summary from the server as KPIs in the rail', async () => {
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    expect(screen.getByText('E-Mails gesamt')).toBeInTheDocument();
    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText('4 / 1')).toBeInTheDocument();
  });

  it('shows server counts at the folders that map one to one', async () => {
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    // Entwürfe: 1, Favoriten: 2, Archiv: 0; Posteingang und Gesendet bleiben ohne Zahl
    await waitFor(() => expect(screen.getByRole('button', { name: /^Favoriten/ })).toHaveTextContent('2'));
    expect(screen.getByRole('button', { name: /^Entwürfe/ })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /^Archiv/ })).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Posteingang' })).toHaveTextContent(/^Posteingang$/);
    expect(screen.getByRole('button', { name: 'Gesendet' })).toHaveTextContent(/^Gesendet$/);
  });

  it('renders the compose action in the top bar', async () => {
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    expect(screen.getByRole('button', { name: 'Neue E-Mail' })).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  });

  it('switches the list and the breadcrumb when another folder is chosen', async () => {
    // Die Listenanfrage beim Mounten bleibt offen, damit die übergebenen Mails stehen bleiben
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    expect(screen.getByText('Betreff Eingang')).toBeInTheDocument();
    expect(screen.getByText('Posteingang', { selector: '[aria-current="page"]' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Entwürfe/ }));

    expect(screen.getByRole('button', { name: /^Entwürfe/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Entwürfe', { selector: '[aria-current="page"]' })).toBeInTheDocument();
    expect(screen.getByText('Betreff Entwurf')).toBeInTheDocument();
    expect(screen.queryByText('Betreff Eingang')).not.toBeInTheDocument();
  });

  it('opens the search field from the top bar and filters by subject', async () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);
    expect(screen.getByText('Betreff Eingang')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Suchen' }));
    await user.type(screen.getByTestId('search-input'), 'entwurf');

    expect(screen.getByText('Betreff Entwurf')).toBeInTheDocument();
    expect(screen.queryByText('Betreff Eingang')).not.toBeInTheDocument();
  });

  it('syncs the sort menu with the table', async () => {
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    expect(screen.getByTestId('sort-value')).toHaveTextContent('date:desc');
    await user.click(screen.getByRole('button', { name: 'Sortiert nach Datum' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Betreff' }));

    await waitFor(() => expect(screen.getByTestId('sort-value')).toHaveTextContent('subject:desc'));
  });

  it('shows the selection pill with the mail actions when mails are selected', async () => {
    // Listenanfrage bleibt offen: die übergebenen Mails bleiben stehen, die Auswahl trifft eine sichtbare Mail
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    await user.click(screen.getByRole('button', { name: 'Erste auswählen' }));

    expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archivieren' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Löschen' })).toBeInTheDocument();
  });

  it('drops mails from the selection when another folder hides them, so bulk delete only hits visible mails', async () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} userId="u-1" />);

    await user.click(screen.getByRole('button', { name: 'Erste auswählen' })); // "Betreff Eingang"
    expect(screen.getByRole('toolbar', { name: 'Aktionen für die Auswahl' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Entwürfe/ }));

    expect(screen.queryByText('Betreff Eingang')).not.toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Aktionen für die Auswahl' })).not.toBeInTheDocument();
  });

  describe('with the first page and the key figures from the server', () => {
    const SUMMARY = { total: 40, unread: 5, inbox: 20, sent: 10, drafts: 3, archive: 2, trash: 0, spam: 0, favorites: 6 };

    beforeEach(() => {
      (getEmailSummary as jest.Mock).mockClear();
    });

    it('shows the key figures right away and does not fetch them again in the browser', () => {
      render(<MailsClientView initialMails={MAILS} initialTotal={3} initialSummary={SUMMARY} userId="u-1" />);

      // Synchron, ohne waitFor: die Zahlen stehen im ersten Render, die Rail springt nicht nach
      expect(screen.getByText('40')).toBeInTheDocument();
      expect(screen.getByText('10 / 3')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Favoriten/ })).toHaveTextContent('6');
      expect(getEmailSummary).not.toHaveBeenCalled();
    });

    it('does not fetch the first page again when it mounts (it would replace the rows after the first paint)', async () => {
      render(<MailsClientView initialMails={MAILS} initialTotal={3} initialSummary={SUMMARY} userId="u-1" />);

      expect(screen.getByText('Betreff Eingang')).toBeInTheDocument();
      await Promise.resolve();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('knows from the server total whether more mails can be loaded', () => {
      const { unmount } = render(<MailsClientView initialMails={MAILS} initialTotal={3} initialSummary={SUMMARY} userId="u-1" />);
      expect(screen.getByTestId('has-more')).toHaveTextContent('false');
      unmount();

      render(<MailsClientView initialMails={MAILS} initialTotal={40} initialSummary={SUMMARY} userId="u-1" />);
      expect(screen.getByTestId('has-more')).toHaveTextContent('true');
    });

    it('loads the list again from page 1 when the sort changes', async () => {
      const user = userEvent.setup();
      render(<MailsClientView initialMails={MAILS} initialTotal={3} initialSummary={SUMMARY} userId="u-1" />);
      expect(global.fetch).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Sortiert nach Datum' }));
      await user.click(await screen.findByRole('menuitemradio', { name: 'Betreff' }));

      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
      const url = String((global.fetch as jest.Mock).mock.calls[0][0]);
      expect(url).toContain('page=1');
      expect(url).toContain('sortKey=subject');
    });

    it('falls back to the browser when the server could not deliver list or key figures', async () => {
      render(<MailsClientView initialMails={[]} initialTotal={null} initialSummary={null} userId="u-1" />);

      await waitFor(() => expect(global.fetch).toHaveBeenCalled());
      await waitFor(() => expect(getEmailSummary).toHaveBeenCalled());
    });
  });

  it('loads the detail panel only when a mail is opened', async () => {
    const user = userEvent.setup();
    render(<MailsClientView initialMails={MAILS} initialTotal={3} initialSummary={null} userId="u-1" />);
    await Promise.resolve();
    expect(screen.queryByTestId('mail-detail')).not.toBeInTheDocument();
    expect(mockDetailPanelLoaded).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Betreff Eingang' }));

    expect(await screen.findByTestId('mail-detail')).toHaveTextContent('Betreff Eingang');
    expect(mockDetailPanelLoaded).toHaveBeenCalled();
  });
});
