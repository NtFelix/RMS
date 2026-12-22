"use client";

import { useMemo, useReducer } from "react";
import {
  GripVertical,
  CheckCircle2,
  ChevronRight,
  Clock,
  CalendarOff,
  CheckCircle,
} from "lucide-react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { TaskBoardTask } from "@/types/Task";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { SortDirection } from "@/components/dashboard/shell";
import { formatDueDate } from "./due-date";
import type { TaskSortKey } from "./task-sort";

const nameCollator = new Intl.Collator('de-DE', { sensitivity: 'base', numeric: true });

type TaskGroup = 'overdue' | 'upcoming' | 'later' | 'noDate' | 'done';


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

export function SidebarTaskList({ tasks, todayStr, nextWeekStr, sortKey, sortDirection, hasActiveFilter, onTaskClick, onTaskToggle, canEdit = true }: SidebarTaskListProps) {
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
