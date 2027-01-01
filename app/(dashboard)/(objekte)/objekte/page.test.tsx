/** @jest-environment node */

import { redirect } from "next/navigation";
import { RAIL_ROUTES } from "@/components/dashboard/shell/rail-routes";
import { ladeHaeuserListe } from "@/lib/server/haeuser-liste";
import { ladeObjekteBestand } from "@/lib/server/objekte-bestand";
import type { ObjekteClientView } from "./client-wrapper";
import ObjektePage from "./page";

jest.mock("@/lib/server/haeuser-liste", () => ({ ladeHaeuserListe: jest.fn() }));
jest.mock("@/lib/server/objekte-bestand", () => ({ ladeObjekteBestand: jest.fn() }));
jest.mock("./client-wrapper", () => ({ ObjekteClientView: () => null }));
jest.mock("./laden", () => ({ ObjekteLaden: () => null }));

const RECHTE = { canCreate: true, canEdit: true, canDelete: true };
const WOHNUNG = { id: "w1", name: "Geheim", hausId: "h1", groesse: 50, miete: 500, belegt: false };

function daten(haeuserAnsehen: boolean, wohnungenAnsehen: boolean) {
  (ladeHaeuserListe as jest.Mock).mockResolvedValue(haeuserAnsehen ? { status: "ok", haeuser: [], rechte: RECHTE } : { status: "keinRecht" });
  (ladeObjekteBestand as jest.Mock).mockResolvedValue(
    haeuserAnsehen || wohnungenAnsehen
      ? { status: "ok", rechte: { haeuserAnsehen, wohnungenAnsehen }, haeuser: [], wohnungen: [WOHNUNG] }
      : { status: "keinRecht" },
  );
}

// Der Inhalt steckt als Server-Komponente im Suspense der Seite
const inhalt = (tab?: string) => {
  const { type, props } = ObjektePage({ searchParams: Promise.resolve(tab ? { tab } : {}) }).props.children;
  return type(props) as Promise<React.ReactElement<React.ComponentProps<typeof ObjekteClientView>>>;
};

beforeEach(() => {
  (redirect as unknown as jest.Mock).mockImplementation((ziel: string) => {
    throw new Error(`redirect ${ziel}`);
  });
});

describe("/objekte", () => {
  it("reserviert die Spalte der Rail", () => expect(RAIL_ROUTES).toContain("/objekte"));

  it.each([undefined, "overview"])("weist ohne beide Leserechte ab (tab=%s)", async (tab) => {
    daten(false, false);
    await expect(inhalt(tab)).rejects.toThrow("redirect /unauthorized");
  });

  it("führt ohne haeuser:ansehen von der Karte zu den Wohnungen", async () => {
    daten(false, true);
    await expect(inhalt()).rejects.toThrow("redirect /wohnungen");
  });

  it("zeigt ohne haeuser:ansehen die Übersicht, aber keine Häuser", async () => {
    daten(false, true);
    const { haeuser, auswertung } = (await inhalt("overview")).props;
    expect(haeuser).toEqual({ status: "keinRecht" });
    expect(auswertung?.haeuser).toBeNull();
    expect(auswertung?.wohnungen).not.toBeNull();
  });

  it("gibt ohne wohnungen:ansehen keine einzelne Wohnung an den Browser", async () => {
    daten(true, false);
    expect(JSON.stringify((await inhalt()).props)).not.toContain("Geheim");
  });

  it("zeigt die Karte auch, wenn die Zahlen der Übersicht fehlen", async () => {
    daten(true, true);
    (ladeObjekteBestand as jest.Mock).mockResolvedValue({ status: "fehler" });
    const { haeuser, auswertung } = (await inhalt()).props;
    expect(haeuser.status).toBe("ok");
    expect(auswertung).toBeNull();
  });
});
