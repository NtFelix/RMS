import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { OrganisationPoliciesTab } from './organisation-policies-tab';
import type { OrganisationPolicy } from '@/lib/organisation-types';

// Mock policy-actions
jest.mock('@/lib/organisation/policy-actions', () => ({
  getPolicyAction: jest.fn(),
  createPolicyAction: jest.fn(),
  updatePolicyAction: jest.fn(),
  deletePolicyAction: jest.fn(),
}));

// Mock use-toast
jest.mock('@/hooks/use-toast', () => ({
  toast: jest.fn(),
}));

describe('OrganisationPoliciesTab Component', () => {
  const mockPolicies: OrganisationPolicy[] = [
    {
      id: 'policy-1',
      organisation_id: 'org-123',
      name: 'Standard Mitarbeiter',
      berechtigungen: {
        module: { haeuser: ['ansehen'], mieter: ['ansehen'] },
        objekte: { haeuser: null },
      },
      erstellt_am: '2026-01-01T00:00:00Z',
    },
    {
      id: 'policy-2',
      organisation_id: 'org-123',
      name: 'Finanzverwalter',
      berechtigungen: {
        module: { finanzen: ['verwalten'] },
        objekte: { haeuser: null },
      },
      erstellt_am: '2026-01-02T00:00:00Z',
    },
  ];

  const mockHaeuser = [
    {
      id: 'haus-1',
      name: 'Musterstraße 1',
      wohnungen: [{ id: 'w-1', name: 'Wohnung 1' }],
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders list of policies correctly', () => {
    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={true}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
      />
    );

    expect(screen.getByText('Standard Mitarbeiter')).toBeInTheDocument();
    expect(screen.getByText('Finanzverwalter')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Neue Richtlinie erstellen' })).toBeInTheDocument();
  });

  it('filters policies based on search query', () => {
    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={true}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
      />
    );

    // Die Suche in der Top-Bar ist ein Icon, das sich erst auf Klick zum Feld öffnet
    fireEvent.click(screen.getByRole('button', { name: 'Suchen' }));
    const searchInput = screen.getByPlaceholderText('Richtlinien suchen…');
    fireEvent.change(searchInput, { target: { value: 'Finanz' } });

    expect(screen.getByText('Finanzverwalter')).toBeInTheDocument();
    expect(screen.queryByText('Standard Mitarbeiter')).not.toBeInTheDocument();
  });

  it('hides create button when user lacks verwalten permission', () => {
    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={false}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
      />
    );

    expect(screen.queryByRole('button', { name: 'Neue Richtlinie erstellen' })).not.toBeInTheDocument();
    expect(screen.getByText('Standard Mitarbeiter')).toBeInTheDocument();
  });

  it('legt die Liste in den Rail-Container, wenn die Seite einen übergibt', () => {
    const slot = document.createElement('div');
    document.body.appendChild(slot);

    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={true}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
        railSlot={slot}
      />
    );

    expect(slot).toHaveTextContent('Standard Mitarbeiter');
    expect(slot).toHaveTextContent('Finanzverwalter');
    slot.remove();
  });

  // Gleicher Listen-Container wie der Platzhalter beim Laden des Chunks (Mindesthöhe für drei Zeilen)
  it('setzt die Richtlinienliste in den Listen-Container mit Mindesthöhe der Rail', () => {
    const slot = document.createElement('div');
    document.body.appendChild(slot);

    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={true}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
        railSlot={slot}
      />
    );

    const list = slot.querySelector('section')?.children[1] as HTMLElement;
    expect(list).toHaveClass('flex', 'min-h-26', 'flex-col', 'gap-1');
    expect(list.children).toHaveLength(mockPolicies.length);
    slot.remove();
  });

  it('wartet mit der Liste, bis der Rail-Container gemountet ist (null)', () => {
    render(
      <OrganisationPoliciesTab
        hasVerwaltenPermission={true}
        initialPolicies={mockPolicies}
        initialHaeuser={mockHaeuser}
        railSlot={null}
      />
    );

    expect(screen.queryByText('Standard Mitarbeiter')).not.toBeInTheDocument();
  });
});
