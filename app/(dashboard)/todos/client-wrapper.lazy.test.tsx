import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TodosClientWrapper from './client-wrapper';
import { useModalStore } from '@/hooks/use-modal-store';
import type { TaskBoardTask } from '@/types/Task';

// next/dynamic wie in der App: der Loader läuft beim ersten Render des Elements (nicht beim Import), das Ergebnis wird
// per Suspense eingehängt
jest.mock('next/dynamic', () => (loader: () => Promise<React.ComponentType<unknown>>) => {
  const React = require('react');
  const Lazy = React.lazy(() => loader().then((component) => ({ default: component })));
  const Dynamic = (props: object) => (
    <React.Suspense fallback={null}>
      <Lazy {...props} />
    </React.Suspense>
  );
  return Dynamic;
});
jest.mock('@/hooks/use-modal-store');
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/app/todos-actions', () => ({
  toggleTaskStatusAction: jest.fn(),
  deleteTaskAction: jest.fn(),
  updateTaskDueDateAction: jest.fn(),
}));

// Das Tagesdialog-Modul wird per next/dynamic nachgeladen: die Factory läuft erst beim ersten require. Die Registry
// gilt pro Testdatei und die Factory läuft nur einmal, daher steht dieser Test in einer eigenen Datei und der Fall
// "nicht beim ersten Render geladen" muss vor jedem Laden geprüft werden (ein einziger Test).
const mockDayModalLoaded = jest.fn();
jest.mock('@/components/tasks/task-day-modal', () => {
  mockDayModalLoaded();
  return { TaskDayModal: ({ open }: { open: boolean }) => (open ? <div data-testid="day-modal" /> : null) };
});

const task: TaskBoardTask = {
  id: '1',
  name: 'Fix leaky faucet',
  beschreibung: '',
  ist_erledigt: false,
  erstellungsdatum: '2023-01-01',
  aenderungsdatum: '2023-01-01',
  faelligkeitsdatum: null,
};

describe('TodosClientWrapper: Tagesdialog lazy', () => {
  afterEach(() => jest.useRealTimers());

  it('lädt den Dialog erst im Leerlauf (Vorladen) und zeigt ihn erst nach Klick auf einen Tag', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    const state = { openAufgabeModal: jest.fn() };
    (useModalStore as unknown as jest.Mock).mockImplementation((selector?: (s: unknown) => unknown) =>
      selector ? selector(state) : state,
    );
    render(<TodosClientWrapper tasks={[task]} />);

    // Erster Render: weder geladen noch sichtbar
    expect(mockDayModalLoaded).not.toHaveBeenCalled();
    expect(screen.queryByTestId('day-modal')).not.toBeInTheDocument();

    // Leerlauf: Chunk wird vorgeladen, der Dialog bleibt zu
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(mockDayModalLoaded).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('day-modal')).not.toBeInTheDocument();

    // Tagesnummer "15" liegt in jedem Monat im Raster
    fireEvent.click(screen.getAllByText('15')[0]);
    await waitFor(() => expect(screen.getByTestId('day-modal')).toBeInTheDocument());
  });
});
