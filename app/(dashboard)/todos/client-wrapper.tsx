"use client";

import dynamic from "next/dynamic";
import {
  Circle,
  Clock,
  CheckCircle2,
  TrendingUp,
  ListChecks,
} from "lucide-react";
import { TaskCalendar } from "@/components/tasks/task-calendar";
import { TaskBoardTask } from "@/types/Task";
import { usePreloadWhenIdle } from "@/components/common/lazy-on-first-open";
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
} from "@/components/dashboard/shell";
import { AddTaskButton } from "./add-task-button";
import { SidebarTaskList } from "./sidebar-task-list";
import { SORT_OPTIONS } from "./task-sort";
import { useTaskBoard, type StatusFilter } from "./use-task-board";

// Tagesdialog: erst beim ersten Klick auf einen Tag gebraucht, daher eigener Chunk. Nach dem ersten Paint im Leerlauf
// vorgeladen, damit der erste Klick nicht aufs Netz wartet.
const loadTaskDayModal = () => import("@/components/tasks/task-day-modal").then((mod) => mod.TaskDayModal);
const TaskDayModal = dynamic(loadTaskDayModal, { ssr: false });

const PRELOADED_WINDOWS = [loadTaskDayModal] as const;

interface TodosClientWrapperProps {
  tasks: TaskBoardTask[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

export default function TodosClientWrapper({ tasks: initialTasks, canCreate = true, canEdit = true, canDelete = true }: TodosClientWrapperProps) {
  const {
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
  } = useTaskBoard({ tasks: initialTasks, canCreate, canEdit, canDelete });
  usePreloadWhenIdle(PRELOADED_WINDOWS);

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
