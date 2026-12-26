import { useState } from 'react';
import { render, screen } from '@testing-library/react';

// jest.setup.js räumt nach jedem Test die simulierten Timer weg. React meldet seine Arbeit in jsdom ebenfalls
// über setTimeout an: Wird dieser Timer verworfen, rendert React für den Rest der Datei nichts mehr nach.
let setzeText: (text: string) => void;

function Anzeige() {
  const [text, setText] = useState('Start');
  setzeText = setText;
  return <p>{text}</p>;
}

const actGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

function aktualisiereOhneAct(text: string) {
  const vorher = actGlobal.IS_REACT_ACT_ENVIRONMENT;
  actGlobal.IS_REACT_ACT_ENVIRONMENT = false;
  setzeText(text);
  actGlobal.IS_REACT_ACT_ENVIRONMENT = vorher;
}

describe('jest.setup.js: Timer zwischen den Tests', () => {
  it('Vorbereitung: endet, während React einen Render-Durchlauf angemeldet hat', () => {
    render(<Anzeige />);
    aktualisiereOhneAct('Offen');
    jest.advanceTimersByTime(0);

    // Der Durchlauf ist nur angemeldet, noch nicht ausgeführt
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(jest.getTimerCount()).toBeGreaterThan(0);
  });

  it('React rendert im nächsten Test weiterhin nach', () => {
    render(<Anzeige />);
    aktualisiereOhneAct('Fertig');
    // Bewusst ohne findBy: Das würde den Durchlauf über act() selbst nachholen und den Fehler verdecken
    jest.advanceTimersByTime(50);

    expect(screen.getByText('Fertig')).toBeInTheDocument();
  });
});
