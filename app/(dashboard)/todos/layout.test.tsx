import { render, screen } from "@testing-library/react"
import { useTaskDnd } from "@/components/tasks/task-dnd-provider"
import TodosLayout from "./layout"

jest.mock("@/app/todos-actions", () => ({ updateTaskDueDateAction: jest.fn() }))

describe("TodosLayout", () => {
  it("stellt den Drag-and-drop-Kontext der Aufgaben für die Route bereit", () => {
    const listener = jest.fn()
    function Probe() {
      const { addDateChangeListener, onTaskDateChanged } = useTaskDnd()
      addDateChangeListener(listener)
      onTaskDateChanged("task-1", "2026-12-24")
      return <p>Aufgaben</p>
    }
    render(
      <TodosLayout>
        <Probe />
      </TodosLayout>,
    )
    expect(screen.getByText("Aufgaben")).toBeInTheDocument()
    // The default context outside the provider ignores listeners; the provider calls them
    expect(listener).toHaveBeenCalledWith("task-1", "2026-12-24")
  })
})
