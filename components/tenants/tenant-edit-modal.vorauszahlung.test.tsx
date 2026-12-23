import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TenantEditModal } from '@/components/tenants/tenant-edit-modal';
import { useModalStore } from '@/hooks/use-modal-store';
import { toast } from '@/hooks/use-toast';

/** Eine geänderte Vorauszahlung zählt ab einem Monatsersten (#2023): Hinweis am Eintrag und gespeichertes Datum. */

jest.mock('@/app/mieter-actions', () => ({ deleteTenantAction: jest.fn() }));
jest.mock('@/lib/kautionen-loeschen', () => ({ starteLoeschenMitKautionen: jest.fn() }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/hooks/use-onboarding-store', () => ({
  useOnboardingStore: { getState: () => ({ completeStep: jest.fn() }) },
}));
jest.mock('posthog-js/react', () => ({
  useFeatureFlagEnabled: () => false,
  useFeatureFlagPayload: () => undefined,
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
}));
jest.mock('@/components/ui/custom-dropdown', () => ({
  CustomDropdown: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CustomDropdownItem: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
  CustomDropdownSeparator: () => <hr />,
}));
jest.mock('@/components/ui/custom-combobox', () => ({ CustomCombobox: () => <div /> }));

global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const mockUseModalStore = useModalStore as unknown as jest.Mock;
const HINWEIS = /zählt immer ab einem Monatsersten/;

describe('TenantEditModal - Vorauszahlung ab Monatserstem', () => {
  const serverAction = jest.fn();

  function oeffne(nebenkosten: Array<{ id: string; amount: string; date: string }>) {
    const store = {
      isTenantModalOpen: true,
      closeTenantModal: jest.fn(),
      tenantInitialData: { id: 'm1', name: 'Erika Beispiel', vorname: 'Erika', nachname: 'Beispiel', anrede: 'frau', einzug: '2026-01-15', status: 'mieter', nebenkosten },
      tenantModalWohnungen: [],
      isTenantModalDirty: false,
      setTenantModalDirty: jest.fn(),
      canViewKautionen: false,
      openTenantMailTemplatesModal: jest.fn(),
      openApplicantScoreModal: jest.fn(),
    };
    mockUseModalStore.mockReturnValue(store);
    render(<TenantEditModal serverAction={serverAction} />);
  }

  const neuerEintrag = (betrag: string, datum: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Eintrag hinzufügen' }));
    // An entry without a date is sorted last
    fireEvent.change(screen.getAllByPlaceholderText('Betrag (€)').at(-1)!, { target: { value: betrag } });
    fireEvent.change(screen.getAllByPlaceholderText('Datum (TT.MM.JJJJ)').at(-1)!, { target: { value: datum } });
  };

  const speichere = () => act(async () => {
    fireEvent.submit(document.querySelector('#tenant-form-container form')!);
  });
  const gesendet = () => JSON.parse((serverAction.mock.calls[0][0] as FormData).get('nebenkosten') as string)
    .map(({ amount, date }: { amount: string; date: string }) => [amount, date]);

  beforeEach(() => {
    jest.clearAllMocks();
    serverAction.mockResolvedValue({ success: true });
  });

  it('weist auf den Monatsersten hin und speichert ihn', async () => {
    oeffne([{ id: 'a', amount: '100', date: '2026-01-15' }]);
    expect(screen.queryByText(HINWEIS)).not.toBeInTheDocument();

    neuerEintrag('120', '15.03.2026');
    expect(screen.getByText(/Gespeichert wird sie ab 1\.4\.2026\./)).toBeInTheDocument();

    await speichere();
    await waitFor(() => expect(serverAction).toHaveBeenCalledTimes(1));
    expect(gesendet()).toEqual([['100', '2026-01-15'], ['120', '2026-04-01']]);
  });

  it('lässt gespeicherte Einträge mitten im Monat unverändert', async () => {
    oeffne([{ id: 'a', amount: '100', date: '2026-01-15' }, { id: 'b', amount: '120', date: '2026-03-15' }]);
    expect(screen.queryByText(HINWEIS)).not.toBeInTheDocument();

    await speichere();
    await waitFor(() => expect(serverAction).toHaveBeenCalledTimes(1));
    expect(gesendet()).toEqual([['100', '2026-01-15'], ['120', '2026-03-15']]);
  });

  it('speichert nicht, wenn bis zum Monatsersten schon ein Eintrag liegt', async () => {
    oeffne([{ id: 'a', amount: '100', date: '2026-01-15' }, { id: 'b', amount: '130', date: '2026-04-01' }]);
    neuerEintrag('120', '15.03.2026');
    expect(screen.getByText(/gibt es schon einen weiteren Eintrag/)).toBeInTheDocument();

    await speichere();
    expect(serverAction).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Validierungsfehler' }));
  });
});
