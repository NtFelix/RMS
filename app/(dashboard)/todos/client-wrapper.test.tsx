import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TodosClientWrapper from './client-wrapper';
import { useModalStore } from '@/hooks/use-modal-store';
import type { TaskBoardTask } from '@/types/Task';

// Mock dependencies
jest.mock('@/hooks/use-modal-store');
jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toasts: [],
    toast: jest.fn(),
    dismiss: jest.fn(),
  }),
  toast: jest.fn(),
}));

// Mock server actions
jest.mock('@/app/todos-actions', () => ({
  toggleTaskStatusAction: jest.fn().mockResolvedValue({ success: true }),
  deleteTaskAction: jest.fn().mockResolvedValue({ success: true }),
  updateTaskDueDateAction: jest.fn().mockResolvedValue({ success: true }),
}));

// Mock fetch
global.fetch = jest.fn();

const mockUseModalStore = useModalStore as jest.MockedFunction<typeof useModalStore>;

// Components select single actions from the store (useModalStore((s) => s.openX)): answer selectors from the mocked state
const selectorAware = (state: unknown) =>
  ((selector?: (s: unknown) => unknown) => (selector ? selector(state) : state)) as never;

describe('TodosClientWrapper - Calendar Layout', () => {
  const mockOpenAufgabeModal = jest.fn();

  const mockTasks: TaskBoardTask[] = [
    {
      id: '1',
      name: 'Fix leaky faucet',
      beschreibung: 'Repair the kitchen faucet',
      ist_erledigt: false,
      erstellungsdatum: '2023-01-01',
      aenderungsdatum: '2023-01-01',
      faelligkeitsdatum: '2026-01-15',
      description: 'Repair the kitchen faucet',
      status: 'todo',
      createdAt: '2023-01-01',
      updatedAt: '2023-01-01'
    },
    {
      id: '2',
      name: 'Paint apartment',
      beschreibung: 'Paint the living room walls',
      ist_erledigt: true,
      erstellungsdatum: '2023-01-02',
      aenderungsdatum: '2023-01-02',
      faelligkeitsdatum: '2026-01-10',
      description: 'Paint the living room walls',
      status: 'completed',
      createdAt: '2023-01-02',
      updatedAt: '2023-01-02'
    },
    {
      id: '3',
      name: 'Task without date',
      beschreibung: 'This task has no due date',
      ist_erledigt: false,
      erstellungsdatum: '2023-01-03',
      aenderungsdatum: '2023-01-03',
      faelligkeitsdatum: null,
      description: 'This task has no due date',
      status: 'todo',
      createdAt: '2023-01-03',
      updatedAt: '2023-01-03'
    },
  ];

  const defaultProps = {
    tasks: mockTasks,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockUseModalStore.mockImplementation(selectorAware({
      openAufgabeModal: mockOpenAufgabeModal,
    } as unknown as ReturnType<typeof useModalStore>));

    (mockUseModalStore as unknown as { getState: jest.Mock }).getState = jest.fn().mockReturnValue({
      openAufgabeModal: mockOpenAufgabeModal,
    });
  });

  describe('Layout (Rail, Top-Bar, Kalender)', () => {
    it('shows breadcrumb and the search icon in the top bar instead of a card header', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByRole('banner')).toHaveTextContent('Aufgaben');
      expect(screen.getByRole('button', { name: 'Suchen' })).toBeInTheDocument();
      expect(screen.queryByText('Aufgaben Board')).not.toBeInTheDocument();
      expect(screen.queryByText('Aufgaben Übersicht')).not.toBeInTheDocument();
    });

    it('renders the add task button with its stable id', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Aufgabe hinzufügen/i });
      expect(addButton).toHaveAttribute('id', 'create-task-btn');
    });

    it('renders the task list and the calendar', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Aufgabenliste')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Heute' })).toBeInTheDocument();
    });

    it('renders the rail stats', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Kennzahlen')).toBeInTheDocument();
      expect(screen.getByText('Erfüllungsquote')).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: 'Erfüllungsquote' })).toHaveAttribute('aria-valuenow', '33');
    });

    it('fills the main area with a flex column', () => {
      const { container } = render(<TodosClientWrapper {...defaultProps} />);

      expect(container.firstChild).toHaveClass('flex', 'flex-col', 'h-full');
    });
  });

  describe('Button Functionality', () => {
    it('calls openAufgabeModal when add button is clicked', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /Aufgabe hinzufügen/i }));

      expect(mockOpenAufgabeModal).toHaveBeenCalledWith(
        undefined,
        expect.any(Function)
      );
    });

    it('disables the add button without create permission', () => {
      render(<TodosClientWrapper {...defaultProps} canCreate={false} />);

      expect(screen.getByRole('button', { name: /Aufgabe hinzufügen/i })).toBeDisabled();
    });
  });

  describe('Sidebar Sections', () => {
    it('renders overdue/upcoming/no-date sections', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Anstehend')).toBeInTheDocument();
      expect(screen.getByText('Ohne Datum')).toBeInTheDocument();
    });

    it('lists open tasks with their names in the rail', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      // "Task without date" steht in der geöffneten Gruppe "Ohne Datum"
      expect(screen.getByText('Task without date')).toBeInTheDocument();
    });
  });

  describe('Status filter', () => {
    const statusSection = () => screen.getByText('Status', { selector: 'h3' }).closest('section') as HTMLElement;

    it('shows counts per status in the rail', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      const section = within(statusSection());
      expect(section.getByRole('button', { name: /Alle/ })).toHaveTextContent('3');
      expect(section.getByRole('button', { name: /Offen/ })).toHaveTextContent('2');
      expect(section.getByRole('button', { name: /Erledigt/ })).toHaveTextContent('1');
    });

    it('filters the list to done tasks', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      await user.click(within(statusSection()).getByRole('button', { name: /Erledigt/ }));

      expect(within(statusSection()).getByRole('button', { name: /Erledigt/ })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByText('Task without date')).not.toBeInTheDocument();
    });

    it('treats an undated open task as not overdue', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      await user.click(within(statusSection()).getByRole('button', { name: /Überfällig/ }));

      expect(screen.queryByText('Task without date')).not.toBeInTheDocument();
    });
  });

  describe('Search', () => {
    it('filters the task list by name', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByTestId('search-input'), 'without');

      expect(screen.getByText('Task without date')).toBeInTheDocument();
      expect(screen.queryByText('Fix leaky faucet')).not.toBeInTheDocument();
    });

    it('shows an empty hint when nothing matches', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: 'Suchen' }));
      await user.type(screen.getByTestId('search-input'), 'zzz');

      expect(screen.getByText('Keine Aufgaben gefunden')).toBeInTheDocument();
    });
  });

  describe('Empty State', () => {
    it('handles empty task list', () => {
      render(<TodosClientWrapper tasks={[]} />);

      expect(screen.getByText('Keine Aufgaben vorhanden')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Aufgabe hinzufügen/i })).toBeInTheDocument();
    });

    it('handles task list with various statuses', () => {
      const mixedStatusTasks: TaskBoardTask[] = [
        { ...mockTasks[0], ist_erledigt: false, status: 'todo' },
        { ...mockTasks[1], ist_erledigt: false, status: 'in_progress' },
        {
          id: '4',
          name: 'Completed task',
          ist_erledigt: true,
          erstellungsdatum: '2023-01-03',
          aenderungsdatum: '2023-01-03',
          status: 'completed',
          createdAt: '2023-01-03',
          updatedAt: '2023-01-03'
        }
      ];

      render(<TodosClientWrapper tasks={mixedStatusTasks} />);

      // Die Gruppe "Erledigt" erscheint in der Aufgabenliste erst, wenn es erledigte Aufgaben gibt
      const list = within(screen.getByText('Aufgabenliste').closest('section') as HTMLElement);
      expect(list.getByRole('button', { name: /Erledigt/ })).toHaveTextContent('1');
    });
  });

  describe('Accessibility', () => {
    it('add button is keyboard accessible', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Aufgabe hinzufügen/i });
      addButton.focus();
      expect(addButton).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(mockOpenAufgabeModal).toHaveBeenCalled();
    });
  });
});
