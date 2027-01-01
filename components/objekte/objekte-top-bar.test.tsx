import { render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import type { ObjekteUebersicht } from "@/lib/server/objekte-uebersicht";
import { ObjekteRahmenProvider } from "./objekte-rahmen";
import { ObjekteTopBar } from "./objekte-top-bar";

jest.mock("next/navigation", () => ({ usePathname: jest.fn() }));
jest.mock("@/components/dashboard/shell", () => ({
  PageTopBar: ({ breadcrumbs }: { breadcrumbs: { label: React.ReactNode; href?: string }[] }) => (
    <ol>
      {breadcrumbs.map((b) => (
        <li key={b.href ?? "aktuell"} data-href={b.href}>
          {b.label}
        </li>
      ))}
    </ol>
  ),
}));

const DATEN = { hausNamen: { h1: "Musterhaus" }, wohnungNamen: { w1: "EG links" } } as unknown as ObjekteUebersicht;

function pfad(pathname: string) {
  (usePathname as jest.Mock).mockReturnValue(pathname);
  render(
    <ObjekteRahmenProvider daten={DATEN}>
      <ObjekteTopBar />
    </ObjekteRahmenProvider>,
  );
  return within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((li) => [li.textContent, li.dataset.href ?? null]);
}

const BIS_HAEUSER = [["Objekte", "/objekte"], ["Häuser", "/haeuser"]];

it.each([
  ["/objekte", [["Objekte", null]]],
  ["/haeuser", [["Objekte", "/objekte"], ["Häuser", null]]],
  ["/haeuser/h1", [...BIS_HAEUSER, ["Musterhaus", null]]],
  ["/haeuser/h1/finanzen", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["Finanzen", null]]],
  ["/haeuser/h1/abrechnungen", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["Abrechnungen", null]]],
  ["/haeuser/h1/zaehler", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["Zähler", null]]],
  ["/haeuser/h1/wohnungen", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["Wohnungen & Mieter", null]]],
  ["/haeuser/h1/wohnungen/w1", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["EG links", null]]],
  ["/haeuser/h1/wohnungen/w1/vertrag/v1", [...BIS_HAEUSER, ["Musterhaus", "/haeuser/h1"], ["EG links", "/haeuser/h1/wohnungen/w1"], ["Mietvertrag", null]]],
])("zeigt auf %s den Weg von der Karte bis hierher", (pathname, erwartet) => {
  expect(pfad(pathname)).toEqual(erwartet);
});
