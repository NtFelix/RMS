import { useState } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { format } from "date-fns"

import { DatePicker } from "@/components/ui/date-picker"

// Der Kalender öffnet immer im aktuellen Monat, deshalb liegen die Testtage dort.
const today = new Date()
const dayInCurrentMonth = (day: number) => new Date(today.getFullYear(), today.getMonth(), day)

async function openCalendar(value: Date, onChange = jest.fn()) {
  const user = userEvent.setup()
  render(<DatePicker variant="button" value={value} onChange={onChange} />)
  await user.click(screen.getByRole("button", { name: format(value, "dd.MM.yyyy") }))
  return { user, onChange }
}

describe("DatePicker", () => {
  it("setzt beim Öffnen den Fokus auf den ausgewählten Tag", async () => {
    await openCalendar(dayInCurrentMonth(15))

    await waitFor(() => {
      expect(document.activeElement).toHaveTextContent(/^15$/)
    })
  })

  it("übernimmt den angeklickten Tag", async () => {
    const { user, onChange } = await openCalendar(dayInCurrentMonth(15))

    await user.click(await screen.findByRole("button", { name: /\b20\. / }))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(format(onChange.mock.calls[0][0], "yyyy-MM-dd")).toBe(format(dayInCurrentMonth(20), "yyyy-MM-dd"))
  })

  it("behält beim Ändern eines Datums, was noch im Feld steht, und leert es beim Zurücksetzen von außen", async () => {
    const user = userEvent.setup()
    const Formular = () => {
      const [value, setValue] = useState("2024-01-01")
      return (
        <>
          <DatePicker value={value} onChange={(date) => setValue(date ? format(date, "yyyy-MM-dd") : "")} />
          <button onClick={() => setValue("")}>Zurücksetzen</button>
        </>
      )
    }
    render(<Formular />)
    const field = screen.getByRole("textbox")
    fireEvent.change(field, { target: { value: "01.01.202" } })
    expect(field).toHaveValue("01.01.202")
    fireEvent.change(field, { target: { value: "01.01.2025" } })
    expect(field).toHaveValue("01.01.2025")
    await user.click(screen.getByRole("button", { name: "Zurücksetzen" }))
    expect(field).toHaveValue("")
  })
})
