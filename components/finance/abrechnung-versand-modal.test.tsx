import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Template } from '@/types/template';
import type { AbrechnungVersandModalData, AbrechnungVersandTenant, TenantCostDetails } from '@/types/abrechnung-versand';
import { AbrechnungVersandModal } from '@/components/finance/abrechnung-versand-modal';
import { generateTenantSettlementPdf, downloadBlob } from '@/lib/abrechnung/pdf-export';
import { openMailto } from '@/lib/mail/mailto';

// The real store: rows, header template and open rows live there
jest.mock('@/hooks/use-modal-store', () => jest.requireActual('@/hooks/use-modal-store'));
const { useModalStore } = jest.requireActual<typeof import('@/hooks/use-modal-store')>('@/hooks/use-modal-store');

// Fixed day, so the default date of an increase is predictable
jest.mock('@/utils/date-calculations', () => ({
  ...jest.requireActual('@/utils/date-calculations'),
  getTodayISOString: () => '2026-05-10',
}));

const mockToast = jest.fn();
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }), toast: jest.fn() }));
jest.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: { email: 'vermieter@example.test', user_metadata: { first_name: 'Max', last_name: 'Muster' } } }),
}));

const mention = (id: string) => ({ type: 'mention', attrs: { id, label: id } });
const templates: Template[] = [
  {
    id: 'v-abrechnung',
    titel: 'Ihre Nebenkostenabrechnung',
    kategorie: 'Betriebskostenabrechnung',
    inhalt: {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Hallo ' }, mention('mieter.name'), { type: 'text', text: ',' }] },
        {
          type: 'bedingung',
          attrs: { variable: 'vorauszahlung.neuer_betrag', operator: 'ausgefuellt', wert: null },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Neu ab ' }, mention('vorauszahlung.ab_datum'), { type: 'text', text: ': ' }, mention('vorauszahlung.neuer_betrag')] }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Grüße ' }, mention('vermieter.vorname')] },
      ],
    },
    kontext_anforderungen: [],
    erstellt_von: 'u',
    organisation_id: 'o',
    erstellungsdatum: '2026-01-01',
    aktualisiert_am: '2026-01-01',
  },
  {
    id: 'v-mail',
    titel: 'Allgemeine Mail',
    kategorie: 'Mail',
    inhalt: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Allgemein' }] }] },
    kontext_anforderungen: [],
    erstellt_von: 'u',
    organisation_id: 'o',
    erstellungsdatum: '2026-01-01',
    aktualisiert_am: '2026-01-01',
  },
];
jest.mock('@/hooks/use-templates', () => ({ useTemplates: () => ({ templates, loading: false, error: null }) }));

jest.mock('@/lib/abrechnung/pdf-export', () => ({
  ...jest.requireActual('@/lib/abrechnung/pdf-export'),
  fetchCustomerBillingAddress: jest.fn().mockResolvedValue({ line1: 'Vermieterweg 2', postal_code: '12345', city: 'Teststadt' }),
  generateTenantSettlementPdf: jest.fn().mockResolvedValue({ blob: new Blob(['pdf']), filename: 'Abrechnung.pdf', pageCount: 1 }),
  downloadBlob: jest.fn(),
}));
jest.mock('@/lib/mail/mailto', () => ({ ...jest.requireActual('@/lib/mail/mailto'), openMailto: jest.fn() }));

const tenant = (overrides: Partial<AbrechnungVersandTenant>): AbrechnungVersandTenant => ({
  tenantId: 't1',
  name: 'Erika Beispiel',
  personen: [{ name: 'Erika Beispiel', email: 'erika@example.test' }],
  apartmentName: 'EG links',
  finalSettlement: 120,
  currentMonthlyPrepayment: 80,
  recommendedMonthlyPrepayment: 95,
  tenantData: { tenantName: 'Erika Beispiel', auszug: null } as TenantCostDetails,
  ...overrides,
});

const data: AbrechnungVersandModalData = {
  nebenkostenItem: { id: 'nk', startdatum: '2025-01-01', enddatum: '2025-12-31' } as AbrechnungVersandModalData['nebenkostenItem'],
  ownerName: 'Max Muster',
  ownerAddress: 'Hausstraße 1, 12345 Teststadt',
  tenants: [tenant({}), tenant({ tenantId: 't2', name: 'Otto Ohnemail', personen: [{ name: 'Otto Ohnemail', email: null }], finalSettlement: -40 })],
};

const renderModal = (tenants = data.tenants) => {
  act(() => useModalStore.getState().openAbrechnungVersandModal({ ...data, tenants }));
  return render(<AbrechnungVersandModal />);
};

describe('AbrechnungVersandModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => useModalStore.getState().closeAbrechnungVersandModal({ force: true }));
  });

  it('lists every tenant with result and flags the missing e-mail', () => {
    renderModal();
    expect(screen.getByText('Erika Beispiel')).toBeInTheDocument();
    expect(screen.getByText('Nachzahlung 120,00 €')).toBeInTheDocument();
    expect(screen.getByText('Guthaben 40,00 €')).toBeInTheDocument();
    expect(screen.getByText('Keine E-Mail')).toBeInTheDocument();
  });

  it('shows the preview without the Vorauszahlung paragraph until an increase is set', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));

    const preview = await screen.findByText(/Hallo Erika Beispiel,/);
    expect(preview.textContent).toBe('Hallo Erika Beispiel,\n\nGrüße Max');

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.getByText(/Hallo Erika Beispiel,/).textContent).toBe('Hallo Erika Beispiel,\n\nNeu ab 1.6.2026: 95,00 €\n\nGrüße Max'));
    expect(screen.getByRole('button', { name: 'Fertig und Werte übernehmen' })).toBeInTheDocument();
    expect(useModalStore.getState().isAbrechnungVersandModalDirty).toBe(true);
  });

  it('downloads the tenant PDF and opens exactly one mail', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));
    fireEvent.click(await screen.findByRole('button', { name: /Mail öffnen/ }));

    await waitFor(() => expect(openMailto).toHaveBeenCalledTimes(1));
    expect(generateTenantSettlementPdf).toHaveBeenCalledWith(expect.objectContaining({ tenantData: data.tenants[0].tenantData }));
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'Abrechnung.pdf');
    const url = new URL((openMailto as jest.Mock).mock.calls[0][0]);
    expect(decodeURIComponent(url.pathname)).toBe('erika@example.test');
    expect(url.searchParams.get('subject')).toBe('Ihre Nebenkostenabrechnung');
    expect(url.searchParams.get('body')?.replace(/\r\n/g, '\n')).toBe('Hallo Erika Beispiel,\n\nGrüße Max');
    expect(useModalStore.getState().abrechnungVersandRows.t1?.mailGeoeffnet).toBe(true);
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'PDF bitte anhängen' }));
  });

  it('does not open the mail when the PDF fails', async () => {
    (generateTenantSettlementPdf as jest.Mock).mockRejectedValueOnce(new Error('worker down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));
    fireEvent.click(await screen.findByRole('button', { name: /Mail öffnen/ }));

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'PDF konnte nicht erstellt werden' })));
    expect(openMailto).not.toHaveBeenCalled();
  });

  it('disables the mail button for a tenant without e-mail and explains why', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Otto Ohnemail'));
    const region = (await screen.findByText(/keine E-Mail-Adresse hinterlegt/)).closest('div')!.parentElement!;
    expect(within(region).getByRole('button', { name: /Mail öffnen/ })).toBeDisabled();
  });

  it('offers a plain "Fertig" without increases', () => {
    renderModal();
    expect(screen.getByRole('button', { name: 'Fertig' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fertig und Werte übernehmen' })).not.toBeInTheDocument();
  });

  it('warns when the increase does not start in the future', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));
    fireEvent.click(await screen.findByRole('switch'));
    expect(screen.queryByText(/erscheinen dann als Rückstand/)).not.toBeInTheDocument();

    act(() => useModalStore.getState().updateAbrechnungVersandRow('t1', { erhoehung: { aktiv: true, betrag: 95, abDatum: '2026-01-01' } }));
    expect(await screen.findByText(/erscheinen dann als Rückstand/)).toBeInTheDocument();
  });

  it('counts a date within a month from the next first and says so', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));
    fireEvent.click(await screen.findByRole('switch'));
    const datum = screen.getByLabelText('Gültig ab');

    fireEvent.change(datum, { target: { value: '15.07.2026' } });
    expect(await screen.findByText(/Gewählt: 15\.7\.2026\..*hier also ab 1\.8\.2026\./)).toBeInTheDocument();
    expect(datum).toHaveValue('15.07.2026');
    expect(screen.getByText(/Hallo Erika Beispiel,/).textContent).toContain('Neu ab 1.8.2026: 95,00 €');
    expect(useModalStore.getState().abrechnungVersandRows.t1?.erhoehung?.abDatum).toBe('2026-08-01');

    fireEvent.change(datum, { target: { value: '01.09.2026' } });
    await waitFor(() => expect(screen.queryByText(/Gewählt:/)).not.toBeInTheDocument());
    expect(useModalStore.getState().abrechnungVersandRows.t1?.erhoehung?.abDatum).toBe('2026-09-01');
  });

  it('labels a lower prepayment as a reduction', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Erika Beispiel'));
    fireEvent.click(await screen.findByRole('switch'));
    expect(await screen.findByText('Erhöhung')).toBeInTheDocument();

    act(() => useModalStore.getState().updateAbrechnungVersandRow('t1', { erhoehung: { aktiv: true, betrag: 60, abDatum: '2026-06-01' } }));
    expect(await screen.findByText('Senkung')).toBeInTheDocument();
    expect(screen.queryByText('Erhöhung')).not.toBeInTheDocument();
  });

  it('offers no increase to a tenant who has moved out', async () => {
    renderModal([tenant({ tenantData: { tenantName: 'Erika Beispiel', auszug: '2026-03-31' } as TenantCostDetails })]);
    fireEvent.click(screen.getByText('Erika Beispiel'));
    await screen.findByText('Vorschau');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('mails every person of a shared tenancy and never offers to take over their increase', async () => {
    renderModal([
      tenant({
        name: 'Erika Beispiel, Otto Beispiel',
        personen: [
          { name: 'Erika Beispiel', email: 'erika@example.test' },
          { name: 'Otto Beispiel', email: 'otto@example.test' },
          { name: 'Kim Beispiel', email: null },
        ],
      }),
    ]);
    expect(screen.getByText('1 von 3 ohne E-Mail')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Erika Beispiel, Otto Beispiel'));
    fireEvent.click(await screen.findByRole('switch'));
    expect(await screen.findByText(/von Hand auf die Mieter aufgeteilt/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fertig und Werte übernehmen' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mail öffnen/ }));
    await waitFor(() => expect(openMailto).toHaveBeenCalledTimes(1));
    expect((openMailto as jest.Mock).mock.calls[0][0]).toMatch(/^mailto:erika%40example\.test,otto%40example\.test\?/);
  });
});
