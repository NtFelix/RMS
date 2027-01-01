/** @jest-environment node */

import { isValidElement } from "react";
import { redirect } from "next/navigation";
import { RAIL_ROUTES } from "@/components/dashboard/shell/rail-routes";
import { ladeObjekteBestand } from "@/lib/server/objekte-bestand";
import { AuswertungLeiste } from "./leiste";
import AuswertungPage from "./page";

jest.mock("@/lib/server/objekte-bestand", () => ({ ladeObjekteBestand: jest.fn() }));
jest.mock("./leiste", () => ({ AuswertungLeiste: () => null }));

// Der Inhalt steckt als Server-Komponente im Suspense der Seite
const inhalt = () => {
  const { type } = AuswertungPage().props.children;
  return type() as Promise<React.ReactElement<{ children?: React.ReactNode; role?: string }>>;
};

beforeEach(() => {
  (redirect as unknown as jest.Mock).mockImplementation((ziel: string) => {
    throw new Error(`redirect ${ziel}`);
  });
});

describe("/objekte/uebersicht", () => {
  it("reserviert die Spalte der Rail", () => expect(RAIL_ROUTES).toContain("/objekte"));

  it("weist ohne haeuser:ansehen und wohnungen:ansehen ab", async () => {
    (ladeObjekteBestand as jest.Mock).mockResolvedValue({ status: "keinRecht" });
    await expect(inhalt()).rejects.toThrow("redirect /unauthorized");
  });

  it("zeigt nach einem Ladefehler eine Meldung statt Nullen", async () => {
    (ladeObjekteBestand as jest.Mock).mockResolvedValue({ status: "fehler" });
    expect((await inhalt()).props.role).toBe("alert");
  });

  it.each([true, false])("bietet Neues Haus nur mit haeuser:ansehen an (%s)", async (haeuserAnsehen) => {
    (ladeObjekteBestand as jest.Mock).mockResolvedValue({
      status: "ok", rechte: { haeuserAnsehen, wohnungenAnsehen: true }, haeuser: [], wohnungen: [],
    });
    const [leiste] = (await inhalt()).props.children as React.ReactNode[];
    expect(isValidElement(leiste) && leiste.type === AuswertungLeiste).toBe(haeuserAnsehen);
  });
});
