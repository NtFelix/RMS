"use client";

import { useState, useCallback, useEffect, useMemo, useReducer } from "react";
import dynamic from "next/dynamic";
import { addDays, format } from "date-fns";
import {
  Plus,
  GripVertical,
  CheckCircle2,
  Circle,
  ChevronRight,
  Clock,
  CalendarOff,
  CheckCircle,
  TrendingUp,
  ListChecks,
} from "lucide-react";
import { TaskCalendar } from "@/components/tasks/task-calendar";
import { TaskBoardTask } from "@/types/Task";
import { useModalStore } from "@/hooks/use-modal-store";
import { toggleTaskStatusAction, deleteTaskAction } from "@/app/todos-actions";
import { toast } from "@/hooks/use-toast";
import { useTaskDnd } from "@/components/tasks/task-dnd-provider";
import { usePreloadWhenIdle } from "@/components/common/lazy-on-first-open";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  RailStats,
  RailStat,
  PageTopBar,
  ToolbarFilterMenu,
  ToolbarSortMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
  useSecondaryRail,
  type SortDirection,
} from "@/components/dashboard/shell";


// Tagesdialog: erst beim ersten Klick auf einen Tag gebraucht, daher eigener Chunk. Nach dem ersten Paint im Leerlauf
// vorgeladen, damit der erste Klick nicht aufs Netz wartet.
const loadTaskDayModal = () => import("@/components/tasks/task-day-modal").then((mod) => mod.TaskDayModal);
const TaskDayModal = dynamic(loadTaskDayModal, { ssr: false });

const PRELOADED_WINDOWS = [loadTaskDayModal] as const;

const dueDateFormatter = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short' });
const nameCollator = new Intl.Collator('de-DE', { sensitivity: 'base', numeric: true });

function formatDueDate(dateStr: string) {
  try {
    const date = new Date(dateStr + 'T00:00:00');
    return dueDateFormatter.format(date);
  } catch {
    return dateStr;
  }
}

type StatusFilter = 'all' | 'open' | 'overdue' | 'done';
type TaskSortKey = 'faelligkeit' | 'name' | 'erstellt';
type TaskGroup = 'overdue' | 'upcoming' | 'later' | 'noDate' | 'done';

const SORT_OPTIONS: { value: TaskSortKey; label: string }[] = [
  { value: 'faelligkeit', label: 'Fälligkeit' },
  { value: 'name', label: 'Name' },
  { value: 'erstellt', label: 'Erstellt' },
];

const timeOf = (value?: string | null) => new Date(value ?? 0).getTime();

// Standardreihenfolge je Gruppe bei Sortierung nach Fälligkeit (aufsteigend)
const DEFAULT_GROUP_ORDER: Record<TaskGroup, (a: TaskBoardTask, b: TaskBoardTask) => number> = {
  overdue: (a, b) => (a.faelligkeitsdatum ?? '').localeCompare(b.faelligkeitsdatum ?? ''),
  upcoming: (a, b) => (a.faelligkeitsdatum ?? '').localeCompare(b.faelligkeitsdatum ?? ''),
  later: (a, b) => (a.faelligkeitsdatum ?? '').localeCompare(b.faelligkeitsdatum ?? ''),
  noDate: (a, b) => timeOf(b.erstellungsdatum) - timeOf(a.erstellungsdatum),
  done: (a, b) => timeOf(b.aenderungsdatum ?? b.erstellungsdatum) - timeOf(a.aenderungsdatum ?? a.erstellungsdatum),
};

function sortGroup(list: TaskBoardTask[], group: TaskGroup, key: TaskSortKey, direction: SortDirection) {
  const compare =
    key === 'name'
      ? (a: TaskBoardTask, b: TaskBoardTask) => nameCollator.compare(a.name, b.name)
      : key === 'erstellt'
        ? (a: TaskBoardTask, b: TaskBoardTask) => timeOf(a.erstellungsdatum) - timeOf(b.erstellungsdatum)
        : DEFAULT_GROUP_ORDER[group];
  const sorted = [...list].sort(compare);
  return direction === 'desc' ? sorted.reverse() : sorted;
}

interface DraggableTaskRowProps {
  task: TaskBoardTask;
  onTaskClick: (task: TaskBoardTask) => void;
  onTaskToggle: (taskId: string, completed: boolean) => void;
  canEdit?: boolean;
}

function DraggableTaskRow({
  task,
  onTaskClick,
  onTaskToggle,
  canEdit = true,
}: DraggableTaskRowProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `sidebar-task-${task.id}`,
    data: { task },
    disabled: !canEdit,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        "group flex items-center gap-2 rounded-md px-2 py-1.5 transition-[background-color,opacity,transform] duration-150",
        "hover:bg-muted/60",
        canEdit ? "cursor-grab active:cursor-grabbing select-none" : "cursor-default select-none",
        isDragging && "opacity-40 scale-95 cursor-grabbing bg-muted",
        task.ist_erledigt && "opacity-60"
      )}
    >
      <GripVertical className="size-3 shrink-0 text-muted-foreground/40 opacity-0 transition-opacity group-hover:opacity-100" />
      <Checkbox
        checked={task.ist_erledigt}
        onCheckedChange={(checked) => onTaskToggle(task.id, checked as boolean)}
        onClick={(e) => { e.stopPropagation(); }}
        onPointerDown={(e) => e.stopPropagation()}
        className="shrink-0"
        disabled={!canEdit}
        aria-label={task.ist_erledigt ? `${task.name} als offen markieren` : `${task.name} als erledigt markieren`}
      />
      <div
        className="min-w-0 flex-1"
        onClick={(e) => { e.stopPropagation(); if (canEdit) onTaskClick(task); }}
        onKeyUp={(e) => { if (canEdit && (e.key === 'Enter' || e.key === ' ')) { e.stopPropagation(); onTaskClick(task); } }}
        role={canEdit ? 'button' : undefined}
        tabIndex={canEdit ? 0 : undefined}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <p draggable={false} title={task.name} className={cn("pointer-events-none truncate text-sm", task.ist_erledigt && "line-through text-muted-foreground")}>
          {task.name}
        </p>
        {task.faelligkeitsdatum && (
          <p draggable={false} className="pointer-events-none text-xs text-muted-foreground">
            {formatDueDate(task.faelligkeitsdatum)}
          </p>
        )}
      </div>
    </div>
  );
}

// Gruppenkopf der Aufgabenliste: gleiche Geometrie wie RailNavItem (2rem hoch, Zähler rechts)
const GROUP_TRIGGER_CLASS =
  "flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm transition-colors hover:bg-muted/60";

function GroupTriggerContent({
  open,
  icon,
  label,
  count,
  labelClassName,
}: {
  open: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  labelClassName?: string;
}) {
  return (
    <>
      <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-90")} aria-hidden="true" />
      {icon}
      <span className={cn("min-w-0 flex-1 truncate font-medium", labelClassName)}>{label}</span>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{count}</span>
    </>
  );
}

function DroppableNoDateTrigger({
  noDateOpen,
  noDateCount,
}: {
  noDateOpen: boolean;
  noDateCount: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: "sidebar-remove-date-zone" });
  return (
    <CollapsibleTrigger
      ref={setNodeRef}
      className={cn(
        GROUP_TRIGGER_CLASS,
        isOver && "bg-primary/10 ring-1 ring-primary/40"
      )}
    >
      <GroupTriggerContent
        open={noDateOpen}
        icon={<CalendarOff className={cn("size-3.5 shrink-0", isOver ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />}
        label={isOver ? "Ohne Datum – Datum entfernen" : "Ohne Datum"}
        count={noDateCount}
        labelClassName={cn(isOver && "text-primary")}
      />
    </CollapsibleTrigger>
  );
}

interface SidebarTaskListProps {
  tasks: TaskBoardTask[];
  todayStr: string;
  nextWeekStr: string;
  sortKey: TaskSortKey;
  sortDirection: SortDirection;
  /** Es gibt Aufgaben, aber keine passt zu Filter/Suche. */
  hasActiveFilter: boolean;
  onTaskClick: (task: TaskBoardTask) => void;
  onTaskToggle: (taskId: string, completed: boolean) => void;
  canEdit?: boolean;
}

type CollapsibleKey = TaskGroup;

function collapsibleReducer(state: Record<CollapsibleKey, boolean>, action: { key: CollapsibleKey; open: boolean }) {
  return { ...state, [action.key]: action.open };
}

function SidebarTaskList({ tasks, todayStr, nextWeekStr, sortKey, sortDirection, hasActiveFilter, onTaskClick, onTaskToggle, canEdit = true }: SidebarTaskListProps) {
  const [collapsibleState, dispatchCollapsible] = useReducer(collapsibleReducer, {
    upcoming: true,
    noDate: true,
    overdue: true,
    later: false,
    done: false,
  });

  const { upcomingTasks, noDateTasks, overdueTasks, laterTasks, doneTasks } = useMemo(() => {
    const upcoming: TaskBoardTask[] = [];
    const noDate: TaskBoardTask[] = [];
    const overdue: TaskBoardTask[] = [];
    const later: TaskBoardTask[] = [];
    const done: TaskBoardTask[] = [];

    tasks.forEach((task) => {
      if (task.ist_erledigt) {
        done.push(task);
        return;
      }
      if (!task.faelligkeitsdatum) {
        noDate.push(task);
      } else if (task.faelligkeitsdatum < todayStr) {
        overdue.push(task);
      } else if (task.faelligkeitsdatum <= nextWeekStr) {
        upcoming.push(task);
      } else {
        later.push(task);
      }
    });

    return {
      upcomingTasks: sortGroup(upcoming, 'upcoming', sortKey, sortDirection),
      noDateTasks: sortGroup(noDate, 'noDate', sortKey, sortDirection),
      overdueTasks: sortGroup(overdue, 'overdue', sortKey, sortDirection),
      laterTasks: sortGroup(later, 'later', sortKey, sortDirection),
      doneTasks: sortGroup(done, 'done', sortKey, sortDirection),
    };
  }, [tasks, todayStr, nextWeekStr, sortKey, sortDirection]);

  const isEmpty = tasks.length === 0;

  return (
    <div className="flex flex-col gap-0.5">
      {isEmpty && (
        <div className="flex flex-col items-center justify-center py-6 text-center">
          <CheckCircle className="mb-2 size-7 text-emerald-500" aria-hidden="true" />
          <p className="text-xs font-medium text-muted-foreground">
            {hasActiveFilter ? "Keine Aufgaben gefunden" : "Keine Aufgaben vorhanden"}
          </p>
        </div>
      )}

      {overdueTasks.length > 0 && (
        <Collapsible open={collapsibleState.overdue} onOpenChange={(open) => dispatchCollapsible({ key: 'overdue', open })}>
          <CollapsibleTrigger className={GROUP_TRIGGER_CLASS}>
            <GroupTriggerContent
              open={collapsibleState.overdue}
              icon={<Clock className="size-3.5 shrink-0 text-red-500" aria-hidden="true" />}
              label="Überfällig"
              count={overdueTasks.length}
              labelClassName="text-red-600 dark:text-red-400"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-0.5 flex flex-col gap-0.5">
            {overdueTasks.map(task => (
              <DraggableTaskRow key={task.id} task={task} onTaskClick={onTaskClick} onTaskToggle={onTaskToggle} canEdit={canEdit} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}

      <Collapsible open={collapsibleState.upcoming} onOpenChange={(open) => dispatchCollapsible({ key: 'upcoming', open })}>
        <CollapsibleTrigger className={GROUP_TRIGGER_CLASS}>
          <GroupTriggerContent
            open={collapsibleState.upcoming}
            icon={<Clock className="size-3.5 shrink-0 text-yellow-600" aria-hidden="true" />}
            label="Anstehend"
            count={upcomingTasks.length}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-0.5 flex flex-col gap-0.5">
          {upcomingTasks.map(task => (
            <DraggableTaskRow key={task.id} task={task} onTaskClick={onTaskClick} onTaskToggle={onTaskToggle} canEdit={canEdit} />
          ))}
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open={collapsibleState.later} onOpenChange={(open) => dispatchCollapsible({ key: 'later', open })}>
        <CollapsibleTrigger className={GROUP_TRIGGER_CLASS}>
          <GroupTriggerContent
            open={collapsibleState.later}
            icon={<Clock className="size-3.5 shrink-0 text-blue-500" aria-hidden="true" />}
            label="Später"
            count={laterTasks.length}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-0.5 flex flex-col gap-0.5">
          {laterTasks.map(task => (
            <DraggableTaskRow key={task.id} task={task} onTaskClick={onTaskClick} onTaskToggle={onTaskToggle} canEdit={canEdit} />
          ))}
        </CollapsibleContent>
      </Collapsible>

      <Collapsible open={collapsibleState.noDate} onOpenChange={(open) => dispatchCollapsible({ key: 'noDate', open })}>
        <DroppableNoDateTrigger noDateOpen={collapsibleState.noDate} noDateCount={noDateTasks.length} />
        <CollapsibleContent className="mt-0.5 flex flex-col gap-0.5">
          {noDateTasks.map(task => (
            <DraggableTaskRow key={task.id} task={task} onTaskClick={onTaskClick} onTaskToggle={onTaskToggle} canEdit={canEdit} />
          ))}
        </CollapsibleContent>
      </Collapsible>

      {doneTasks.length > 0 && (
        <Collapsible open={collapsibleState.done} onOpenChange={(open) => dispatchCollapsible({ key: 'done', open })}>
          <CollapsibleTrigger className={GROUP_TRIGGER_CLASS}>
            <GroupTriggerContent
              open={collapsibleState.done}
              icon={<CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" aria-hidden="true" />}
              label="Erledigt"
              count={doneTasks.length}
              labelClassName="text-emerald-600 dark:text-emerald-400"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-0.5 flex flex-col gap-0.5">
            {doneTasks.map(task => (
              <DraggableTaskRow key={task.id} task={task} onTaskClick={onTaskClick} onTaskToggle={onTaskToggle} canEdit={canEdit} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}

function AddTaskButton({ onAdd, canCreate }: { onAdd: () => void; canCreate: boolean }) {
  const button = (
    <ToolbarPrimaryButton
      id="create-task-btn"
      icon={Plus}
      aria-label="Aufgabe hinzufügen"
      disabled={!canCreate}
      onClick={onAdd}
    >
      Neue Aufgabe
    </ToolbarPrimaryButton>
  );

  if (canCreate) return button;

  // Disabled Buttons feuern keine Pointer-Events: Tooltip hängt am umgebenden span
  return (
    <TooltipProvider delayDuration={100}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block cursor-not-allowed">{button}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" sideOffset={5}>
          Keine Berechtigung zum Erstellen
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

interface TodosClientWrapperProps {
  tasks: TaskBoardTask[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export default function TodosClientWrapper({ tasks: initialTasks, canCreate = true, canEdit = true, canDelete = true }: TodosClientWrapperProps) {
  const [tasks, setTasks] = useState<TaskBoardTask[]>(initialTasks);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<TaskSortKey>('faelligkeit');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const openAufgabeModal = useModalStore((s) => s.openAufgabeModal);
  const { setDrawerOpen } = useSecondaryRail();
  usePreloadWhenIdle(PRELOADED_WINDOWS);

  // Lokales Datum (nicht UTC): Überfällig, Anstehend und Kennzahlen nutzen dieselbe Grenze
  const [{ todayStr, nextWeekStr }] = useState(() => {
    const now = new Date();
    return { todayStr: format(now, "yyyy-MM-dd"), nextWeekStr: format(addDays(now, 7), "yyyy-MM-dd") };
  });

  const { addDateChangeListener, removeDateChangeListener } = useTaskDnd();
  useEffect(() => {
    const handler = (taskId: string, date: string | null) => {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, faelligkeitsdatum: date, aenderungsdatum: new Date().toISOString() } : t));
    };
    addDateChangeListener(handler);
    return () => removeDateChangeListener(handler);
  }, [addDateChangeListener, removeDateChangeListener]);

  useEffect(() => {
    const handleSidebarToggle = (e: Event) => {
      const { taskId, completed } = (e as CustomEvent).detail;
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ist_erledigt: completed, aenderungsdatum: new Date().toISOString() } : t));
    };
    const handleSidebarTaskUpdated = (e: Event) => {
      const updated = (e as CustomEvent).detail;
      if (!updated?.id) return;
      setTasks(prev => {
        const exists = prev.some(t => t.id === updated.id);
        if (exists) return prev.map(t => t.id === updated.id ? { ...t, ...updated } : t);
        return [updated, ...prev];
      });
    };
    window.addEventListener('sidebar-task-toggled', handleSidebarToggle);
    window.addEventListener('sidebar-task-updated', handleSidebarTaskUpdated);
    return () => {
      window.removeEventListener('sidebar-task-toggled', handleSidebarToggle);
      window.removeEventListener('sidebar-task-updated', handleSidebarTaskUpdated);
    };
  }, []);

  const handleActionError = useCallback((previousTasks: TaskBoardTask[], defaultMessage: string, serverError?: { message: string }) => {
    setTasks(previousTasks);
    toast({
      title: "Fehler",
      description: serverError?.message || defaultMessage,
      variant: "destructive",
    });
  }, []);

  const handleTaskUpdated = useCallback((updatedTask: TaskBoardTask) => {
    setTasks((currentTasks) => {
      const exists = currentTasks.some((task) => task.id === updatedTask.id);
      if (exists) {
        return currentTasks.map((task) =>
          task.id === updatedTask.id ? updatedTask : task
        );
      }
      return [updatedTask, ...currentTasks];
    });
  }, []);

  const handleAddTask = useCallback((defaultDate?: Date) => {
    if (!canCreate) {
      toast({
        title: "Fehler",
        description: "Sie haben keine Berechtigung, Aufgaben zu erstellen.",
        variant: "destructive",
      });
      return;
    }
    const initialData = defaultDate
      ? { faelligkeitsdatum: format(defaultDate, "yyyy-MM-dd") }
      : undefined;
    openAufgabeModal(initialData, handleTaskUpdated);
  }, [openAufgabeModal, handleTaskUpdated, canCreate]);

  const handleTaskClick = useCallback((task: TaskBoardTask) => {
    if (!canEdit) {
      toast({
        title: "Fehler",
        description: "Sie haben keine Berechtigung, Aufgaben zu bearbeiten.",
        variant: "destructive",
      });
      return;
    }
    openAufgabeModal(task, handleTaskUpdated);
  }, [openAufgabeModal, handleTaskUpdated, canEdit]);

  // Aus dem Drawer (< lg) öffnet die Aufgabe einen Dialog; der Drawer schließt sich, damit er nicht dahinter stehen bleibt
  const handleRailTaskClick = useCallback((task: TaskBoardTask) => {
    setDrawerOpen(false);
    handleTaskClick(task);
  }, [setDrawerOpen, handleTaskClick]);

  const handleTaskToggle = useCallback(async (taskId: string, completed: boolean) => {
    if (!canEdit) {
      toast({
        title: "Fehler",
        description: "Sie haben keine Berechtigung, Aufgaben zu bearbeiten.",
        variant: "destructive",
      });
      return;
    }
    const previousTasks = tasks;
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId
          ? { ...task, ist_erledigt: completed, aenderungsdatum: new Date().toISOString() }
          : task
      )
    );

    try {
      const result = await toggleTaskStatusAction(taskId, completed);
      if (!result.success) {
        handleActionError(previousTasks, "Status konnte nicht aktualisiert werden.", result.error);
      } else {
        toast({
          title: completed ? "Aufgabe erledigt" : "Aufgabe reaktiviert",
          description: completed
            ? "Die Aufgabe wurde als erledigt markiert."
            : "Die Aufgabe wurde als ausstehend markiert.",
        });
      }
    } catch {
      handleActionError(previousTasks, "Status konnte nicht aktualisiert werden.");
    }
  }, [tasks, handleActionError, canEdit]);

  const handleTaskDelete = useCallback(async (taskId: string) => {
    if (!canDelete) {
      toast({
        title: "Fehler",
        description: "Sie haben keine Berechtigung, Aufgaben zu löschen.",
        variant: "destructive",
      });
      return;
    }
    const previousTasks = tasks;
    const taskToDelete = tasks.find((t) => t.id === taskId);
    setTasks((currentTasks) => currentTasks.filter((task) => task.id !== taskId));

    try {
      const result = await deleteTaskAction(taskId);
      if (!result.success) {
        handleActionError(previousTasks, "Aufgabe konnte nicht gelöscht werden.", result.error);
      } else {
        toast({ title: "Aufgabe gelöscht", description: `"${taskToDelete?.name}" wurde gelöscht.` });
      }
    } catch {
      handleActionError(previousTasks, "Aufgabe konnte nicht gelöscht werden.");
    }
  }, [tasks, handleActionError, canDelete]);

  const handleDayClick = useCallback((date: Date) => {
    setSelectedDate(date);
    setIsDayModalOpen(true);
  }, []);

  const handleMonthChange = useCallback((date: Date) => {
    setCurrentMonth(date);
  }, []);

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter(t => t.ist_erledigt).length;
    const open = total - completed;
    const overdue = tasks.filter(t => !t.ist_erledigt && t.faelligkeitsdatum && t.faelligkeitsdatum < todayStr).length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, open, overdue, completionRate };
  }, [tasks, todayStr]);

  // Status-Schnellfilter und Suche gelten für Aufgabenliste und Kalender
  const visibleTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter === 'open' && task.ist_erledigt) return false;
      if (statusFilter === 'done' && !task.ist_erledigt) return false;
      if (statusFilter === 'overdue' && (task.ist_erledigt || !task.faelligkeitsdatum || task.faelligkeitsdatum >= todayStr)) return false;
      if (!query) return true;
      return task.name.toLowerCase().includes(query) || (task.beschreibung ?? '').toLowerCase().includes(query);
    });
  }, [tasks, statusFilter, searchQuery, todayStr]);

  const handleSortChange = useCallback((key: string, direction: SortDirection) => {
    setSortKey(key as TaskSortKey);
    setSortDirection(direction);
  }, []);

  return (
    <div className="flex h-full min-h-[40rem] flex-col">
      <SecondaryRail title="Aufgaben">
        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat label="Offen" value={stats.open} icon={<Circle />} />
            <RailStat label="Überfällig" value={stats.overdue} icon={<Clock className="text-red-500" />} />
            <RailStat label="Erledigt" value={stats.completed} icon={<CheckCircle2 className="text-emerald-500" />} />
            <RailStat
              label="Erfüllungsquote"
              value={`${stats.completionRate} %`}
              icon={<TrendingUp />}
              hint={
                <div
                  role="progressbar"
                  aria-label="Erfüllungsquote"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={stats.completionRate}
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div className="h-full rounded-full bg-primary" style={{ width: `${stats.completionRate}%` }} />
                </div>
              }
            />
          </RailStats>
        </RailSection>

        <RailSection label="Status">
          <RailNavItem icon={ListChecks} label="Alle" count={stats.total} active={statusFilter === 'all'} onClick={() => setStatusFilter('all')} />
          <RailNavItem icon={Circle} label="Offen" count={stats.open} active={statusFilter === 'open'} onClick={() => setStatusFilter('open')} />
          <RailNavItem icon={Clock} label="Überfällig" count={stats.overdue} active={statusFilter === 'overdue'} onClick={() => setStatusFilter('overdue')} />
          <RailNavItem icon={CheckCircle2} label="Erledigt" count={stats.completed} active={statusFilter === 'done'} onClick={() => setStatusFilter('done')} />
        </RailSection>

        <RailSection label="Aufgabenliste">
          <SidebarTaskList
            tasks={visibleTasks}
            todayStr={todayStr}
            nextWeekStr={nextWeekStr}
            sortKey={sortKey}
            sortDirection={sortDirection}
            hasActiveFilter={statusFilter !== 'all' || searchQuery.trim() !== ''}
            onTaskClick={handleRailTaskClick}
            onTaskToggle={handleTaskToggle}
            canEdit={canEdit}
          />
        </RailSection>
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[{ label: "Tools" }, { label: "Aufgaben" }]}
        tools={
          <>
            <ToolbarFilterMenu
              groups={[
                {
                  id: "status",
                  label: "Status",
                  options: [
                    { value: "open", label: "Offen", count: stats.open },
                    { value: "overdue", label: "Überfällig", count: stats.overdue },
                    { value: "done", label: "Erledigt", count: stats.completed },
                  ],
                  selected: statusFilter === 'all' ? [] : [statusFilter],
                  onChange: (selected) => setStatusFilter((selected[0] as StatusFilter | undefined) ?? 'all'),
                },
              ]}
              onReset={() => setStatusFilter('all')}
            />
            <ToolbarSortMenu
              options={SORT_OPTIONS}
              sortKey={sortKey}
              direction={sortDirection}
              onChange={handleSortChange}
            />
            <ToolbarSearch
              data-testid="search-input"
              placeholder="Aufgaben suchen…"
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </>
        }
        actions={<AddTaskButton onAdd={() => handleAddTask()} canCreate={canCreate} />}
      />

      {/* absolute inset-0: die Kalenderhöhe ist unabhängig von der Flex-Auflösung definit */}
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-hidden p-4 sm:p-6">
          <TaskCalendar
            tasks={visibleTasks}
            currentMonth={currentMonth}
            onMonthChange={handleMonthChange}
            onDayClick={handleDayClick}
            selectedDate={selectedDate}
            onTaskClick={handleTaskClick}
          />
        </div>
      </div>

      {selectedDate && (
        <TaskDayModal
          open={isDayModalOpen}
          onOpenChange={setIsDayModalOpen}
          date={selectedDate}
          tasks={tasks}
          onTaskClick={handleTaskClick}
          onTaskToggle={handleTaskToggle}
          onTaskDelete={handleTaskDelete}
          onAddTask={handleAddTask}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}
    </div>
  );
}
