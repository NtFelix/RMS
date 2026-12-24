import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { Mieter, Nebenkosten } from '@/lib/types';
import type { AbrechnungLadefehler } from '@/types/optimized-betriebskosten';
import { AbrechnungModal } from './abrechnung-modal';

// One stable toast function, as the real hook returns it
jest.mock('@/hooks/use-toast', () => {
  const toast = jest.fn();
  return { toast, useToast: () => ({ toast }) };
});

// Synthetic placeholder data only
const nebenkosten = {
  id: 'nk-1', startdatum: '2025-01-01', enddatum: '2025-12-31', nebenkostenart: ['Grundsteuer'], betrag: [700],
  berechnungsart: ['pro Fläche'], haeuser_id: 'h1', gesamtFlaeche: 70, anzahlWohnungen: 1, zaehlerkosten: null, zaehlerverbrauch: null,
} as unknown as Nebenkosten;
const tenants = [
  { id: 'a', name: 'Mieter A', wohnung_id: 'w1', einzug: '2024-01-01', auszug: null, nebenkosten: null, Wohnungen: { name: 'W1', groesse: 70 } },
] as unknown as Mieter[];

// Stable arrays: the modal recalculates whenever one of them changes
const leer: never[] = [];

const zeige = (ladefehler?: AbrechnungLadefehler[]) =>
  render(
    <AbrechnungModal
      isOpen onClose={jest.fn()} nebenkostenItem={nebenkosten} tenants={tenants} rechnungen={leer} meters={leer} readings={leer} actualPayments={leer}
      ownerName="Vermieter" ownerAddress="Adresse" ladefehler={ladefehler}
    />
  );

describe('AbrechnungModal: tenancy data that could not be loaded', () => {
  it('warns that the split can be wrong', () => {
    zeige(['FLAECHE_NICHT_GELADEN']);
    const hinweis = screen.getByRole('alert');
    expect(hinweis).toHaveTextContent('Diese Abrechnung ist möglicherweise falsch verteilt');
    expect(hinweis).toHaveTextContent('Die Vertragsflächen konnten nicht geladen werden.');
  });

  it('shows no warning without errors', () => {
    zeige();
    expect(screen.getByText('Mieter auswählen')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
