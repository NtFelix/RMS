"use client";

import { useMemo, useCallback, useState } from "react";
import { useDroppable, useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { LazyMotion, m } from "framer-motion";
import {
    format,
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    isToday,
    isSameYear,
    isSameMonth,
    isSameDay,
    startOfWeek,
    endOfWeek,
    addMonths,
    subMonths,
    addWeeks,
    subWeeks,
    addYears,
    subYears,
    startOfYear,
    endOfYear,
    eachMonthOfInterval,
} from "date-fns";
import { de } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/hooks/use-hydrated";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { TaskBoardTask as Task } from "@/types/Task";

// Eigener Chunk: framer-motion wird erst nach dem ersten Paint nachgeladen, bis dahin steht die Pille statisch
const loadMotionFeatures = () => import("./motion-features").then((mod) => mod.default);

interface TaskCalendarProps {
    tasks: Task[];
    currentMonth: Date;
    onMonthChange: (date: Date) => void;
    onDayClick: (date: Date) => void;
    selectedDate?: Date | null;
    onTaskClick?: (task: Task) => void;
}

export function TaskCalendar({
    tasks,
    currentMonth,
    onMonthChange,
    onDayClick,
    selectedDate,
    onTaskClick,
}: TaskCalendarProps) {
    const [view, setView] = useState<"month" | "week" | "year">("month");
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

    // Group tasks by date for efficient lookup
    const tasksByDate = useMemo(() => {
        const grouped: Record<string, Task[]> = {};

        tasks.forEach((task) => {
            if (task.faelligkeitsdatum) {
                const dateKey = task.faelligkeitsdatum;
                if (!grouped[dateKey]) {
                    grouped[dateKey] = [];
                }
                grouped[dateKey].push(task);
            }
        });

        return grouped;
    }, [tasks]);

    // Calculate calendar days based on view
    const calendarDays = useMemo(() => {
        if (view === "year") return []; // Handled separately

        if (view === "week") {
            const start = startOfWeek(currentMonth, { weekStartsOn: 1 });
            const end = endOfWeek(currentMonth, { weekStartsOn: 1 });
            return eachDayOfInterval({ start, end });
        }

        // Month View (Default)
        const monthStart = startOfMonth(currentMonth);
        const monthEnd = endOfMonth(currentMonth);
        const calendarStart = startOfWeek(monthStart, { weekStartsOn: 1 });
        const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

        return eachDayOfInterval({ start: calendarStart, end: calendarEnd });
    }, [currentMonth, view]);

    const handlePrevious = useCallback(() => {
        if (view === "month") onMonthChange(subMonths(currentMonth, 1));
        else if (view === "week") onMonthChange(subWeeks(currentMonth, 1));
        else if (view === "year") onMonthChange(subYears(currentMonth, 1));
    }, [currentMonth, onMonthChange, view]);

    const handleNext = useCallback(() => {
        if (view === "month") onMonthChange(addMonths(currentMonth, 1));
        else if (view === "week") onMonthChange(addWeeks(currentMonth, 1));
        else if (view === "year") onMonthChange(addYears(currentMonth, 1));
    }, [currentMonth, onMonthChange, view]);

    const handleToday = useCallback(() => {
        onMonthChange(new Date());
    }, [onMonthChange]);

    const handleDateSelect = useCallback((date: Date | undefined) => {
        if (date) {
            onMonthChange(date);
            setIsDatePickerOpen(false);
        }
    }, [onMonthChange]);

    // Format current period text
    const periodText = useMemo(() => {
        if (view === "year") return format(currentMonth, "yyyy");
        if (view === "week") {
            const start = startOfWeek(currentMonth, { weekStartsOn: 1 });
            const end = endOfWeek(currentMonth, { weekStartsOn: 1 });
            // If same month: "October 2026"
            // If overlapping months: "Sep - Oct 2026"
            if (isSameMonth(start, end)) {
                return format(start, "MMMM yyyy", { locale: de });
            }
            if (isSameYear(start, end)) {
                return `${format(start, "MMM", { locale: de })} - ${format(end, "MMMM yyyy", { locale: de })}`;
            }
            return `${format(start, "MMM yyyy", { locale: de })} - ${format(end, "MMM yyyy", { locale: de })}`;
        }
        return format(currentMonth, "MMMM yyyy", { locale: de });
    }, [currentMonth, view]);

    const weeks = view === "week" ? 1 : Math.ceil(calendarDays.length / 7);
    const weekDays = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

    return (
        <div className="w-full h-full flex flex-col">
            {/* Unified Header */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6 px-1 shrink-0 max-md:mb-2 max-md:gap-2 max-md:px-0">
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start max-sm:flex-wrap max-sm:gap-1">
                    <Button variant="outline" size="sm" onClick={handleToday} className="mr-2 max-md:h-10 max-sm:mr-0 max-sm:px-2.5">
                        Heute
                    </Button>
                    <div className="flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={handlePrevious}
                            className="size-8 max-md:size-10 max-[22.5rem]:size-9"
                        >
                            <ChevronLeft className="size-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={handleNext}
                            className="size-8 max-md:size-10 max-[22.5rem]:size-9"
                        >
                            <ChevronRight className="size-4" />
                        </Button>
                    </div>
                    <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" className="text-lg font-semibold hover:bg-transparent px-2 min-w-[140px] justify-center sm:justify-start max-sm:min-w-0 max-sm:px-1 max-sm:text-base max-[22.5rem]:w-full">
                                {periodText}
                                <CalendarIcon className="ml-2 size-4 opacity-50 max-sm:ml-1" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                                mode="single"
                                selected={currentMonth}
                                onSelect={handleDateSelect}
                                initialFocus
                            />
                        </PopoverContent>
                    </Popover>
                </div>

                <LazyMotion features={loadMotionFeatures}>
                <div className="flex items-center gap-1 bg-zinc-100/80 dark:bg-zinc-900/80 border border-zinc-200/30 dark:border-zinc-800/30 p-1 rounded-full relative select-none z-0">
                    {(["week", "month", "year"] as const).map((v) => (
                        <button
                            key={v}
                            onClick={() => setView(v)}
                            className={cn(
                                "flex items-center justify-center rounded-full h-8 px-4 max-md:h-10 max-md:px-5 relative outline-none cursor-pointer text-xs font-medium transition-colors duration-300 z-10",
                                view === v ? "text-gray-900 dark:text-gray-100 font-semibold" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {view === v && (
                                <m.div
                                    layoutId="activeViewPill"
                                    className="absolute inset-0 bg-white dark:bg-zinc-800 shadow-sm border border-zinc-200/10 dark:border-zinc-700/30 rounded-full -z-10"
                                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                />
                            )}
                            <span>{v === "week" ? "Woche" : v === "month" ? "Monat" : "Jahr"}</span>
                        </button>
                    ))}
                </div>
                </LazyMotion>
            </div>

            {/* View Content */}
            {view === "year" ? (
                <YearView
                    currentYear={currentMonth}
                    tasksByDate={tasksByDate}
                    onMonthClick={(date) => {
                        onMonthChange(date);
                        setView("month");
                    }}
                />
            ) : (
                <>
                    {/* Weekday Headers */}
                    <div className="grid grid-cols-7 gap-1 mb-2 shrink-0">
                        {weekDays.map((day) => (
                            <div
                                key={day}
                                className="text-center text-sm font-medium text-muted-foreground py-2"
                            >
                                {day}
                            </div>
                        ))}
                    </div>

                    {/* Calendar Grid */}
                    <div
                        className="grid grid-cols-7 gap-1 flex-1 min-h-0"
                        style={{ gridTemplateRows: `repeat(${weeks}, minmax(0, 1fr))` }}
                    >
                        {calendarDays.map((day) => {
                            const dateKey = format(day, "yyyy-MM-dd");
                            const dayTasks = tasksByDate[dateKey] || [];

                            return (
                                <CalendarDay
                                    key={dateKey}
                                    day={day}
                                    currentMonth={currentMonth}
                                    selectedDate={selectedDate || undefined}
                                    onDayClick={onDayClick}
                                    tasks={dayTasks}
                                    onTaskClick={onTaskClick}
                                    isWeekView={view === "week"}
                                />
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

// Year View Component
function YearView({ currentYear, tasksByDate, onMonthClick }: {
    currentYear: Date,
    tasksByDate: Record<string, Task[]>,
    onMonthClick: (date: Date) => void
}) {
    const months = eachMonthOfInterval({
        start: startOfYear(currentYear),
        end: endOfYear(currentYear)
    });

    return (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 overflow-y-auto pr-2 max-sm:grid-cols-2 max-sm:gap-2 max-sm:pr-0 max-md:min-h-0">
            {months.map(month => {
                const monthStr = format(month, "yyyy-MM");
                // Count tasks for this month
                const tasksCount = Object.keys(tasksByDate).reduce((acc, dateKey) => {
                    if (dateKey.startsWith(monthStr)) return acc + tasksByDate[dateKey].length;
                    return acc;
                }, 0);

                const isCurrentMonth = isSameMonth(month, new Date());

                return (
                    <div
                        key={monthStr}
                        onClick={() => onMonthClick(month)}
                        className={cn(
                            "flex flex-col p-4 rounded-xl border cursor-pointer transition-colors hover:bg-accent/50 hover:border-primary/50",
                            isCurrentMonth && "bg-primary/5 border-primary"
                        )}
                    >
                        <span className={cn("font-medium mb-2", isCurrentMonth && "text-primary")}>
                            {format(month, "MMMM", { locale: de })}
                        </span>
                        <div className="mt-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                            <div className={cn("size-2 rounded-full", tasksCount > 0 ? "bg-primary" : "bg-muted-foreground/30")} />
                            {tasksCount} Aufgaben
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

interface CalendarDayProps {
    day: Date;
    currentMonth: Date;
    selectedDate?: Date;
    onDayClick: (date: Date) => void;
    tasks: Task[];
    onTaskClick?: (task: Task) => void;
    isWeekView?: boolean;
}

export function CalendarTaskPill({
    task,
    isDragging,
    onClick
}: {
    task: Task,
    isDragging?: boolean,
    onClick?: (e: React.MouseEvent) => void
}) {
    return (
        <div
            className={cn(
                "group relative flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium transition-[border-color,box-shadow,opacity] border cursor-grab active:cursor-grabbing w-full shadow-xs",
                task.ist_erledigt
                    ? "bg-gray-100 text-gray-500 border-transparent line-through dark:bg-gray-800 dark:text-gray-400"
                    : "bg-white text-gray-700 border-gray-200 hover:border-primary hover:shadow-md dark:bg-[#1e1e1e] dark:text-gray-300 dark:border-gray-700 dark:hover:border-primary",
                isDragging && "opacity-50 ring-2 ring-primary ring-offset-2 z-50"
            )}
            onClick={onClick}
        >
            <div className={cn(
                "size-1.5 rounded-full shrink-0",
                task.ist_erledigt ? "bg-gray-400" : "bg-primary"
            )} />
            <span className="truncate">{task.name}</span>
        </div>
    );
}

function DraggableCalendarTask({ task, onTaskClick }: { task: Task, onTaskClick?: (task: Task) => void }) {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: `calendar-${task.id}`,
        data: {
            type: "Task",
            task: task,
        },
    });

    const style = {
        transform: CSS.Translate.toString(transform),
    };

    return (
        <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
            <CalendarTaskPill
                task={task}
                isDragging={isDragging}
                onClick={(e) => {
                    e.stopPropagation();
                    onTaskClick?.(task);
                }}
            />
        </div>
    );
}

function CalendarDay({ day, currentMonth, selectedDate, onDayClick, tasks, onTaskClick, isWeekView }: CalendarDayProps) {
    const dateKey = format(day, "yyyy-MM-dd");
    const { isOver, setNodeRef } = useDroppable({
        id: dateKey,
    });

    const isCurrentMonth = isSameMonth(day, currentMonth);
    const isSelected = selectedDate && isSameDay(day, selectedDate);
    // "Heute" erst im Browser bestimmen: Weicht das Server-Datum ab (z. B. UTC kurz nach Mitternacht), lässt React die
    // Klassen aus dem Server-HTML beim Hydrieren stehen und der Vortag bliebe markiert
    const isHydrated = useHydrated();
    const isDayToday = isHydrated && isToday(day);

    // Limit displayed tasks
    const MAX_VISIBLE_TASKS = isWeekView ? 12 : 3;
    const visibleTasks = tasks.slice(0, MAX_VISIBLE_TASKS);
    const hiddenCount = tasks.length > MAX_VISIBLE_TASKS ? tasks.length - MAX_VISIBLE_TASKS : 0;

    return (
        <div
            ref={setNodeRef}
            onClick={() => onDayClick(day)}
            className={cn(
                "relative w-full h-full p-1 rounded-lg border transition-[background-color,border-color,box-shadow,opacity,filter] duration-200 group/day",
                "flex flex-col items-start justify-start overflow-hidden",
                "hover:bg-primary/5 hover:border-primary/20 hover:shadow-xs hover:z-10",
                "dark:hover:bg-primary/10 dark:hover:border-primary/30",
                !isCurrentMonth && !isWeekView && "opacity-50 grayscale-[0.5] bg-muted/20 hover:opacity-100 hover:grayscale-0",
                (isCurrentMonth || isWeekView) && "bg-card",
                isSelected && "ring-2 ring-primary bg-primary/5",
                isDayToday && !isSelected && "border-primary shadow-xs",
                isOver && "ring-2 ring-primary/50 bg-primary/5 dark:bg-primary/10 z-10 shadow-md"
            )}
        >
            {/* Day Number */}
            <div className="w-full flex justify-center sm:justify-start">
                <span
                    className={cn(
                        "text-xs font-medium inline-flex items-center justify-center size-6 rounded-full mb-1 transition-colors",
                        isDayToday && "bg-red-500 text-white shadow-xs",
                        isSelected && !isDayToday && "bg-primary text-primary-foreground"
                    )}
                >
                    {format(day, "d")}
                </span>
            </div>

            {/* Tasks List */}
            <div className="w-full flex flex-col gap-0.5 min-h-0 flex-1">
                {/* Desktop View: Full Pills */}
                <div className="hidden sm:flex flex-col gap-0.5 w-full">
                    {visibleTasks.map(task => (
                        <DraggableCalendarTask key={task.id} task={task} onTaskClick={onTaskClick} />
                    ))}

                    {hiddenCount > 0 && (
                        <div className="px-1.5 py-0.5 text-[10px] text-muted-foreground font-medium">
                            +{hiddenCount} weitere
                        </div>
                    )}
                </div>

                {/* Mobile View: Centered Dots */}
                <div className="flex sm:hidden flex-wrap gap-1 w-full mt-auto justify-center pb-1.5 px-0.5">
                    {tasks.slice(0, isWeekView ? 8 : 4).map(task => (
                        <div 
                            key={task.id} 
                            className={cn(
                                "size-1.5 rounded-full shadow-xs ring-1 ring-inset",
                                task.ist_erledigt 
                                    ? "bg-gray-200 ring-gray-300 dark:bg-gray-800 dark:ring-gray-700" 
                                    : "bg-primary ring-primary/20"
                            )} 
                        />
                    ))}
                    {tasks.length > (isWeekView ? 8 : 4) && (
                        <div className="size-1.5 rounded-full bg-muted-foreground/30 shadow-xs ring-1 ring-inset ring-black/5" />
                    )}
                </div>
            </div>
        </div>
    );
}
