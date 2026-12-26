import React from 'react';
import { render, screen } from '@testing-library/react';
import { WohnungEditModal } from '@/components/apartments/wohnung-edit-modal';
import { useModalStore } from '@/hooks/use-modal-store';

jest.mock('@/app/(dashboard)/wohnungen/actions', () => ({ loescheWohnung: jest.fn() }));
jest.mock('@/lib/kautionen-loeschen', () => ({ starteLoeschenMitKautionen: jest.fn() }));
jest.mock('@/hooks/use-onboarding-store', () => ({
  useOnboardingStore: { getState: () => ({ completeStep: jest.fn() }) },
}));
jest.mock('@/components/ui/custom-dropdown', () => ({
  CustomDropdown: ({ children }: any) => <div>{children}</div>,
  CustomDropdownItem: ({ children, onClick }: any) => <button type="button" onClick={onClick}>{children}</button>,
  CustomDropdownSeparator: () => <hr />,
}));
// Die Zimmer-Sektion hat eigene Tests; hier zählt nur, ob und mit welcher Wohnung sie eingebunden ist.
jest.mock('@/components/apartments/wohnung-zimmer-section', () => ({
  WohnungZimmerSection: ({ wohnungId }: { wohnungId: string }) => (
    <div data-testid="zimmer-sektion-stub" data-wohnung-id={wohnungId} />
  ),
}));

const mockUseModalStore = useModalStore as unknown as jest.Mock;

function store(wohnungInitialData: unknown) {
  mockUseModalStore.mockReturnValue({
    isWohnungModalOpen: true,
    closeWohnungModal: jest.fn(),
    wohnungInitialData,
    wohnungModalHaeuser: [{ id: 'haus-1', name: 'Haus 1' }],
    wohnungModalOnSuccess: jest.fn(),
    isWohnungModalDirty: false,
    setWohnungModalDirty: jest.fn(),
    openZaehlerModal: jest.fn(),
  });
}

describe('WohnungEditModal - Zimmer-Sektion', () => {
  beforeEach(() => jest.clearAllMocks());

  it('zeigt die Sektion für eine bestehende Wohnung, mit deren ID, innerhalb des Formulars', () => {
    store({ id: 'wohnung-1', name: 'Wohnung A', groesse: 50, miete: 800, haus_id: 'haus-1' });
    render(<WohnungEditModal serverAction={jest.fn()} />);
    const sektion = screen.getByTestId('zimmer-sektion-stub');
    expect(sektion).toHaveAttribute('data-wohnung-id', 'wohnung-1');
    expect(sektion.closest('form')).not.toBeNull();
  });

  it('zeigt die Sektion nicht beim Anlegen einer neuen Wohnung', () => {
    store(null);
    render(<WohnungEditModal serverAction={jest.fn()} />);
    expect(screen.queryByTestId('zimmer-sektion-stub')).not.toBeInTheDocument();
  });
});
