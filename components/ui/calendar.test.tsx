import { render, screen } from "@testing-library/react";
import { Calendar } from "./calendar";

describe("Calendar", () => {
  it("renders localized German month and year controls with date-fns v4", () => {
    render(<Calendar month={new Date(2026, 0, 15)} />);

    expect(screen.getByRole("button", { name: "Vorheriger Monat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nächster Monat" })).toBeInTheDocument();
    expect(screen.getByText("Jan")).toBeInTheDocument();
    expect(screen.getByText("2026")).toBeInTheDocument();
  });
});
