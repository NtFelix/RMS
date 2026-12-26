import { useFeatureFlagEnabled } from "posthog-js/react";
import { useModalStore } from "@/hooks/use-modal-store";

/** Menüpunkte "Vorlagen": Feature Flag UND Modulrecht `vorlagen: ansehen`. */
export function useVorlagenSichtbar(): boolean {
  const flag = useFeatureFlagEnabled("template-modal-enabled");
  const rechte = useModalStore((state) => state.vorlagenRechte);
  return !!flag && rechte.ansehen === true;
}
