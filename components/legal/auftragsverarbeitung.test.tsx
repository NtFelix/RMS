import { render, screen } from '@testing-library/react';
import { Auftragsverarbeitung } from './auftragsverarbeitung';
import { AVV_KLAUSELN } from '@/lib/legal/avv-klauseln';
import { ROUTES } from '@/lib/constants';

describe('Vertrag zur Auftragsverarbeitung', () => {
  it('ist über den Link aus der Registrierung erreichbar', () => {
    const { container } = render(<Auftragsverarbeitung />);
    const anker = ROUTES.DATA_PROCESSING.split('#')[1];

    expect(container.querySelector(`[id="${anker}"]`)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Vertrag zur Auftragsverarbeitung' })).toBeInTheDocument();
  });

  it('enthält alle zehn Klauseln und vier Anhänge', () => {
    render(<Auftragsverarbeitung />);

    const klauseln = screen.getAllByRole('heading', { level: 5 }).map((h) => h.textContent?.match(/^Klausel (\d+)/)?.[1]);
    expect(klauseln).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    for (const anhang of ['I', 'II', 'III', 'IV']) {
      expect(screen.getByRole('heading', { level: 3, name: new RegExp(`^Anhang ${anhang}:`) })).toBeInTheDocument();
    }
  });

  it('lässt keine Auswahl und keinen Platzhalter der Vorlage offen', () => {
    const text = AVV_KLAUSELN.map((baustein) => baustein.text).join(' ');
    expect(text).not.toMatch(/OPTION|\[|ANGEBEN/);
  });
});
