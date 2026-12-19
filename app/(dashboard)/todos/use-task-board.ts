"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { addDays, format } from "date-fns";
import { TaskBoardTask } from "@/types/Task";
import { useModalStore } from "@/hooks/use-modal-store";
import { toggleTaskStatusAction, deleteTaskAction } from "@/app/todos-actions";
import { toast } from "@/hooks/use-toast";
import { useTaskDnd } from "@/components/tasks/task-dnd-provider";
import { useSecondaryRail, type SortDirection } from "@/components/dashboard/shell";
import type { TaskSortKey } from "./task-sort";

export type StatusFilter = 'all' | 'open' | 'overdue' | 'done';

export interface UseTaskBoardOptions {
  tasks: TaskBoardTask[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/** Zustand und Aktionen der Aufgabenseite: Liste, Filter, Sortierung, Kalender und Rückgängig-Logik bei Fehlern. */
export function useTaskBoard({ tasks: initialTasks, canCreate, canEdit, canDelete }: UseTaskBoardOptions) {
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

  return {
    tasks,
    currentMonth,
    selectedDate,
    isDayModalOpen,
    setIsDayModalOpen,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    sortKey,
    sortDirection,
    handleSortChange,
    todayStr,
    nextWeekStr,
    stats,
    visibleTasks,
    handleAddTask,
    handleTaskClick,
    handleRailTaskClick,
    handleTaskToggle,
    handleTaskDelete,
    handleDayClick,
    handleMonthChange,
  };
}
