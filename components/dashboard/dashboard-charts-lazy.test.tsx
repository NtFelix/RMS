import { render, screen } from "@testing-library/react"
import { HousesDonutChart } from "./dashboard-charts-lazy"

const mockLoaded = jest.fn()
jest.mock("@/components/dashboard/dashboard-charts", () => {
  mockLoaded()
  return {
    HousesDonutChart: () => <div data-testid="houses-chart" />,
    ApartmentsSizeDonutChart: () => null,
    ApartmentsOccupancyDonutChart: () => null,
    ApartmentsRentPerSqmBarChart: () => null,
  }
})

describe("dashboard-charts-lazy", () => {
  it("lädt recharts erst beim ersten Rendern eines Diagramms", async () => {
    expect(mockLoaded).not.toHaveBeenCalled()
    render(<HousesDonutChart houses={[]} />)
    expect(await screen.findByTestId("houses-chart")).toBeInTheDocument()
    expect(mockLoaded).toHaveBeenCalledTimes(1)
  })
})
