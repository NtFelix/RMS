import { render, screen } from "@testing-library/react";
import { mockPathname } from "@/__tests__/utils/objekte-rahmen";
import { HaeuserLaden } from "./laden";

jest.mock("./skeleton", () => ({ HaeuserSkeleton: () => <p>Tabelle lädt</p> }));
jest.mock("./[id]/skeleton", () => ({ HausDetailSkeleton: () => <p>Haus lädt</p> }));
jest.mock("@/components/houses/gebaeude/buehne", () => ({ HausBuehneVorschau: () => null }));

afterEach(() => jest.restoreAllMocks());

it.each([
  ["/haeuser", "Tabelle lädt"],
  ["/haeuser/h1", "Haus lädt"],
])("%s: %s", (pfad, platzhalter) => {
  mockPathname(pfad);
  render(<HaeuserLaden />);
  expect(screen.getByText(platzhalter)).toBeInTheDocument();
});
