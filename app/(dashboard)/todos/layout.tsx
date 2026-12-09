import { TaskDndProvider } from "@/components/tasks/task-dnd-provider"

// Drag and drop of tasks (task list and calendar) is only used on this route. Wrapping only this segment keeps
// @dnd-kit, date-fns/locale and the task actions out of the layout chunk of every other dashboard page.
export default function TodosLayout({ children }: { children: React.ReactNode }) {
  return <TaskDndProvider>{children}</TaskDndProvider>
}
