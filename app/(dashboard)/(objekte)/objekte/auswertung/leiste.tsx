"use client";

import { useRouter } from "next/navigation";
import { AddHouseButton } from "@/components/houses/add-house-button";
import { ObjektePageBar } from "@/components/objekte/objekte-top-bar";
import { useModalStore } from "@/hooks/use-modal-store";

/** "Neues Haus" in der festen Top-Bar, wie auf der Häuserseite. */
export function AuswertungLeiste({ darfAnlegen }: { darfAnlegen: boolean }) {
  const router = useRouter();
  const openHouseModal = useModalStore((s) => s.openHouseModal);
  return (
    <ObjektePageBar
      breadcrumbs={[{ label: "Objekte" }, { label: "Auswertung" }]}
      actions={<AddHouseButton canCreate={darfAnlegen} onAdd={() => openHouseModal(undefined, () => router.refresh())} />}
    />
  );
}
