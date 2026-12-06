import { render, screen } from '@testing-library/react';
import MailsLoading from './loading';
import { MailsSkeleton } from './skeleton';

describe('E-Mails loading state', () => {
  it('announces itself as a busy status', () => {
    render(<MailsSkeleton />);

    expect(screen.getByRole('status', { name: 'E-Mails werden geladen' })).toHaveAttribute('aria-busy', 'true');
  });

  it('is the loading.tsx of the route', () => {
    expect(MailsLoading).toBe(MailsSkeleton);
  });
});
