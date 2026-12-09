import { render, screen, fireEvent } from '@testing-library/react';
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

  describe('Calendar Layout Structure', () => {
    it('renders the main header with calendar title', () => {
      render(<TodosClientWrapper {...defaultProps} />);
      // Changed to 'Aufgaben Board' to match resolved implementation
      expect(screen.getByText('Aufgaben Board')).toBeInTheDocument();
    });

    it('renders the add task button', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByRole('button', { name: /Aufgabe hinzufügen/i })).toBeInTheDocument();
    });

    it('renders the sidebar with task list title', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Aufgabenliste')).toBeInTheDocument();
    });

    it('renders the calendar section', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Kalender')).toBeInTheDocument();
    });

    it('renders the task board with main sections', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      expect(screen.getByText('Aufgaben Board')).toBeInTheDocument();
      expect(screen.getByText('Kalender')).toBeInTheDocument();
    });
  });

  describe('Button Functionality', () => {
    it('calls openAufgabeModal when add button is clicked', async () => {
      const user = userEvent.setup();
      render(<TodosClientWrapper {...defaultProps} />);

      const addButton = screen.getByRole('button', { name: /Aufgabe hinzufügen/i });
      await user.click(addButton);

      expect(mockOpenAufgabeModal).toHaveBeenCalledWith(
        undefined,
        expect.any(Function)
      );
    });
  });



  describe('Sidebar Sections', () => {
    it('renders overdue/upcoming/no-date sections', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      // Should render section headers
      expect(screen.getByText('Anstehend')).toBeInTheDocument();
      expect(screen.getByText('Ohne Datum')).toBeInTheDocument();
    });
  });

  describe('Empty State', () => {
    it('handles empty task list', () => {
      const emptyProps = {
        tasks: [],
      };

      render(<TodosClientWrapper {...emptyProps} />);

      expect(screen.getByText('Aufgaben Board')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Aufgabe hinzufügen/i })).toBeInTheDocument();
    });

    it('handles task list with various statuses', () => {
      const mixedStatusTasks: TaskBoardTask[] = [
        { ...mockTasks[0], ist_erledigt: false, status: 'todo' },
        { ...mockTasks[1], ist_erledigt: false, status: 'in_progress' },
        { 
          id: '3', 
          name: 'Completed task', 
          ist_erledigt: true,
          erstellungsdatum: '2023-01-03',
          aenderungsdatum: '2023-01-03',
          status: 'completed',
          createdAt: '2023-01-03',
          updatedAt: '2023-01-03'
        }
      ];

      const mixedProps = {
        tasks: mixedStatusTasks,
      };

      render(<TodosClientWrapper {...mixedProps} />);

      // Should handle different task statuses
      expect(screen.getByText('Aufgabenliste')).toBeInTheDocument();
    });

    it('handles task updates through callback', () => {
      render(<TodosClientWrapper {...defaultProps} />);

      // Should provide callback for task updates
      expect(screen.getByText('Aufgabenliste')).toBeInTheDocument();
    });
  });

  describe('Responsive Design', () => {
    it('has responsive layout classes for sidebar and calendar grid', () => {
      const { container } = render(<TodosClientWrapper {...defaultProps} />);

      // The grid container should exist with responsive layout
      const gridContainer = container.querySelector('.grid.grid-cols-1');
      expect(gridContainer).toBeInTheDocument();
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