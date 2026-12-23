import { render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { domMax } from 'framer-motion';
import { TaskCalendar } from './task-calendar';
import features from './motion-features';
import type { TaskBoardTask } from '@/types/Task';

const task: TaskBoardTask = {
  id: '1',
  name: 'Heizung prüfen',
  beschreibung: '',
  ist_erledigt: false,
  erstellungsdatum: '2026-01-01',
  aenderungsdatum: '2026-01-01',
  faelligkeitsdatum: '2026-03-10',
};

function renderCalendar() {
  return render(
    <DndContext>
      <TaskCalendar
        tasks={[task]}
        currentMonth={new Date(2026, 2, 15)}
        onMonthChange={jest.fn()}
        onDayClick={jest.fn()}
      />
    </DndContext>,
  );
}

describe('TaskCalendar', () => {
  it('zeigt die Ansichtswahl mit dem aktiven Monat und den Aufgaben im Raster', () => {
    renderCalendar();

    expect(screen.getByRole('button', { name: 'Monat' })).toBeInTheDocument();
    expect(screen.getByText('Heizung prüfen')).toBeInTheDocument();
  });

  // Das Raster ist die Hauptfläche der Seite: Hover/Drop darf keine Zelle skalieren (Layout-Springen an den Nachbarn)
  // und kein transition-all setzen (animiert Layout-Eigenschaften mit)
  it('Tageszellen und Aufgaben-Pillen nutzen weder Scale noch transition-all', () => {
    const { container } = renderCalendar();

    const classes = Array.from(container.querySelectorAll('[class]'))
      .map((el) => el.getAttribute('class') ?? '')
      .join(' ');
    expect(classes).not.toMatch(/(^|[\s:])scale-/);
    expect(classes).not.toMatch(/(^|\s)transition-all(\s|$)/);
  });
});

describe('motion-features', () => {
  // Die Ansichts-Pille wandert per layoutId, das braucht die Layout-Features (nur in domMax, nicht in domAnimation)
  it('liefert domMax für LazyMotion', () => {
    expect(features).toBe(domMax);
  });
});
