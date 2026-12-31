import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import type { Mieter, Nebenkosten } from '@/lib/types';
import type { AbrechnungLadefehler } from '@/types/optimized-betriebskosten';
import { ladeVermieterAdresse } from '@/lib/vermieter-adresse';
import { generatePDF, generatePdfZIP } from '@/lib/worker-client';
import { AbrechnungModal } from './abrechnung-modal';

jest.mock('@/lib/vermieter-adresse', () => ({ ladeVermieterAdresse: jest.fn() }));
jest.mock('@/lib/worker-client', () => ({ generatePDF: jest.fn(), generatePdfZIP: jest.fn() }));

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
      ownerName="Vermieter" ladefehler={ladefehler}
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

describe('AbrechnungModal: sender address of the export', () => {
  const adresse = { line1: 'Vermieterweg 5', line2: null, city: 'Musterstadt', postal_code: '12345' };
  const lade = jest.mocked(ladeVermieterAdresse);
  const pdf = jest.mocked(generatePDF);
  const zip = jest.mocked(generatePdfZIP);

  beforeEach(() => {
    jest.clearAllMocks();
    const datei = { headers: new Headers(), blob: async () => new Blob() } as Response;
    pdf.mockResolvedValue(datei);
    zip.mockResolvedValue(datei);
    window.URL.createObjectURL = jest.fn(() => 'blob:test');
    window.URL.revokeObjectURL = jest.fn();
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    // Current Chrome returns a promise here; as the return value of an effect it crashes the page
    Element.prototype.scrollIntoView = jest.fn(() => Promise.resolve()) as unknown as Element['scrollIntoView'];
  });

  afterEach(() => jest.restoreAllMocks());

  const exportiere = async (art: RegExp) => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    zeige();
    await user.click(screen.getByRole('button', { name: /Exportieren/ }));
    await user.click(await screen.findByRole('menuitem', { name: art }));
    return user;
  };

  it('sends only the address of the landlord to the PDF service', async () => {
    lade.mockResolvedValue({ status: 'ok', adresse });
    await exportiere(/Als PDF/);
    await waitFor(() => expect(pdf).toHaveBeenCalledTimes(1));
    expect(pdf.mock.calls[0][0].billingAddress).toEqual(adresse);
    expect(pdf.mock.calls[0][0]).not.toHaveProperty('ownerAddress');
    expect(pdf.mock.calls[0][0]).not.toHaveProperty('houseCity');
  });

  it('exports without an address and without a warning when none is stored', async () => {
    lade.mockResolvedValue({ status: 'ok', adresse: null });
    await exportiere(/Als PDF/);
    await waitFor(() => expect(pdf).toHaveBeenCalledTimes(1));
    expect(pdf.mock.calls[0][0].billingAddress).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stops the export after an error and exports once the retry succeeds', async () => {
    lade.mockResolvedValueOnce({ status: 'fehler' }).mockResolvedValueOnce({ status: 'ok', adresse });
    const user = await exportiere(/Als PDF/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Ihre Absenderadresse konnte nicht geladen werden');
    expect(pdf).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    await waitFor(() => expect(pdf).toHaveBeenCalledTimes(1));
    expect(pdf.mock.calls[0][0].billingAddress).toEqual(adresse);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('names a missing permission and offers no retry', async () => {
    lade.mockResolvedValue({ status: 'keine-berechtigung' });
    const user = await exportiere(/Als PDF/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Keine Berechtigung für die Absenderadresse');
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).not.toBeInTheDocument();
    expect(pdf).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Ohne Adresse exportieren' }));
    await waitFor(() => expect(pdf).toHaveBeenCalledTimes(1));
    expect(pdf.mock.calls[0][0].billingAddress).toBeNull();
  });

  it('continues the stopped ZIP export without an address when the user decides so', async () => {
    lade.mockResolvedValue({ status: 'fehler' });
    const user = await exportiere(/ZIP/);
    await screen.findByRole('alert');
    expect(zip).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Ohne Adresse exportieren' }));
    await waitFor(() => expect(zip).toHaveBeenCalledTimes(1));
    expect(zip.mock.calls[0][0][0].data.billingAddress).toBeNull();
    expect(lade).toHaveBeenCalledTimes(1);
    expect(pdf).not.toHaveBeenCalled();
  });

  it('clears the stopped-export alert when the modal closes or switches to another settlement', async () => {
    lade.mockResolvedValue({ status: 'fehler' });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const { rerender } = render(
      <AbrechnungModal
        isOpen onClose={jest.fn()} nebenkostenItem={nebenkosten} tenants={tenants} rechnungen={leer} meters={leer} readings={leer} actualPayments={leer}
        ownerName="Vermieter" ladefehler={undefined}
      />
    );
    await user.click(screen.getByRole('button', { name: /Exportieren/ }));
    await user.click(await screen.findByRole('menuitem', { name: /Als PDF/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    rerender(
      <AbrechnungModal
        isOpen={false} onClose={jest.fn()} nebenkostenItem={nebenkosten} tenants={tenants} rechnungen={leer} meters={leer} readings={leer} actualPayments={leer}
        ownerName="Vermieter" ladefehler={undefined}
      />
    );
    rerender(
      <AbrechnungModal
        isOpen onClose={jest.fn()} nebenkostenItem={nebenkosten} tenants={tenants} rechnungen={leer} meters={leer} readings={leer} actualPayments={leer}
        ownerName="Vermieter" ladefehler={undefined}
      />
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Exportieren/ }));
    await user.click(await screen.findByRole('menuitem', { name: /Als PDF/ }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    rerender(
      <AbrechnungModal
        isOpen onClose={jest.fn()} nebenkostenItem={{ ...nebenkosten, id: 'nk-2' }} tenants={tenants} rechnungen={leer} meters={leer} readings={leer} actualPayments={leer}
        ownerName="Vermieter" ladefehler={undefined}
      />
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables retry and fallback buttons while an export is in flight', async () => {
    let resolveRetry!: (value: { status: 'ok'; adresse: typeof adresse }) => void;
    lade
      .mockResolvedValueOnce({ status: 'fehler' })
      .mockImplementationOnce(() => new Promise(resolve => { resolveRetry = resolve; }));
    const user = await exportiere(/Als PDF/);
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Ohne Adresse exportieren' })).toBeDisabled();

    resolveRetry({ status: 'ok', adresse });
    await waitFor(() => expect(pdf).toHaveBeenCalledTimes(1));
  });
});
