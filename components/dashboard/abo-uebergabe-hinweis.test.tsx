import { render, screen } from "@testing-library/react"
import { usePathname } from "next/navigation"
import { AboUebergabeHinweis } from "./abo-uebergabe-hinweis"

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }))

describe("AboUebergabeHinweis", () => {
  it("nennt das Ende nach deutscher Zeit und führt zum Abo", () => {
    ;(usePathname as jest.Mock).mockReturnValue("/haeuser")
    // Die Tests laufen immer in deutscher Zeit, der Server in UTC: deshalb die Zeitzone selbst prüfen.
    const datum = jest.spyOn(Date.prototype, "toLocaleDateString")
    render(<AboUebergabeHinweis endetAm="2027-01-27T23:30:00+00:00" />)

    expect(screen.getByRole("status")).toHaveTextContent("das Abo endet am 28. Januar 2027.")
    expect(datum).toHaveBeenCalledWith("de-DE", expect.objectContaining({ timeZone: "Europe/Berlin" }))
    expect(screen.getByRole("link", { name: "Zum Abo" })).toHaveAttribute("href", "/einstellungen/abo")
  })

  it("verlinkt auf der Abo-Seite nicht auf sich selbst", () => {
    ;(usePathname as jest.Mock).mockReturnValue("/einstellungen/abo")
    render(<AboUebergabeHinweis endetAm="2027-01-27T23:30:00+00:00" />)

    expect(screen.getByRole("status")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
