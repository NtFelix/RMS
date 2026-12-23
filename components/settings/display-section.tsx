"use client"

import { useState, useEffect } from "react"
import { useFeatureFlagEnabled } from 'posthog-js/react'
import { Info, Monitor, PanelLeft, PanelLeftDashed, Play, Maximize2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { getCookie, setCookie } from "@/utils/cookies";
import { BETRIEBSKOSTEN_GUIDE_COOKIE, BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED } from "@/constants/guide";
import { ThemeSwitcherCards } from "@/components/common/theme-switcher-cards";
import { SidebarSwitcherCards } from "@/components/common/sidebar-switcher-cards";
import { cn } from "@/lib/utils"
import { SWITCH_TOUCH_CLASS, SettingsCard, SettingsSection } from "@/components/settings/shared";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { useRailLabelsStore } from "@/hooks/use-rail-labels-store";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

const DisplaySection = () => {
  const darkModeEnabled = useFeatureFlagEnabled('dark-mode')
  const showRailLabels = useRailLabelsStore((state) => state.showLabels)
  const setShowRailLabels = useRailLabelsStore((state) => state.setShowLabels)
  const [betriebskostenGuideEnabled, setBetriebskostenGuideEnabled] = useState<boolean>(() => {
    const hidden = getCookie(BETRIEBSKOSTEN_GUIDE_COOKIE);
    return hidden !== 'true';
  });

  return (
    <div className="flex flex-col gap-6">
      <SettingsSection
        title="Darstellung"
        description="Passen Sie das Aussehen der Anwendung an Ihre Vorlieben an."
      >
        {darkModeEnabled && (
          <SettingsCard>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <Monitor className="size-4 text-muted-foreground" />
                  <span className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Design-Modus
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Wählen Sie zwischen hellem, dunklem Design oder folgen Sie den Systemeinstellungen.
                </p>
              </div>
              <ThemeSwitcherCards />
            </div>
          </SettingsCard>
        )}

        <SettingsCard>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <PanelLeft className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium leading-none">
                  Navigationsleiste
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Wählen Sie, ob die Seitenleiste standardmäßig ausgeklappt, eingeklappt bleibt oder sich automatisch beim Drüberfahren (Hover) erweitert.
              </p>
            </div>
            <SidebarSwitcherCards />
          </div>
        </SettingsCard>

        <SettingsCard>
          <div className="flex items-start justify-between gap-3 sm:gap-6">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <PanelLeftDashed className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium leading-none">
                  Beschriftung der Navigation
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Zeigt unter jedem Symbol der linken Navigationsleiste den Namen an. Ausgeschaltet bleiben nur die Symbole sichtbar, der Name erscheint beim Darüberfahren.
              </p>
            </div>
            <div className="shrink-0">
              <Switch
                checked={showRailLabels}
                onCheckedChange={setShowRailLabels}
                aria-label="Beschriftung der Navigation anzeigen"
                className={cn(SWITCH_TOUCH_CLASS, "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input hover:scale-105 transition-transform duration-150 ease-in-out")}
              />
            </div>
          </div>
        </SettingsCard>

        <SettingsCard>
          <div className="flex items-start justify-between gap-3 sm:gap-6">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <Info className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Anleitung auf Betriebskosten-Seite
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Blendet die Schritt-für-Schritt Anleitung für die Betriebskostenabrechnung ein oder aus.
              </p>
            </div>
            <div className="shrink-0">
              <Switch
                checked={betriebskostenGuideEnabled}
                aria-label="Anleitung auf Betriebskosten-Seite anzeigen"
                onCheckedChange={(checked) => {
                  setBetriebskostenGuideEnabled(checked);
                  setCookie(BETRIEBSKOSTEN_GUIDE_COOKIE, checked ? 'false' : 'true', 365);
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent(BETRIEBSKOSTEN_GUIDE_VISIBILITY_CHANGED, { detail: { hidden: !checked } }));
                  }
                }}
                className={cn(SWITCH_TOUCH_CLASS, "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input hover:scale-105 transition-transform duration-150 ease-in-out")}
              />
            </div>
          </div>
        </SettingsCard>

        <SettingsCard>
          <div className="flex justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-3 sm:items-center">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Play className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium leading-none">
                  Tutorial neu starten
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Startet die interaktive Einführungstour erneut.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => useOnboardingStore.getState().resetTour()}>
              Neustart
            </Button>
          </div>
        </SettingsCard>

        <SettingsCard>
          <div className="flex justify-between gap-6 max-sm:flex-col max-sm:items-start max-sm:gap-3 sm:items-center">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Maximize2 className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium leading-none">
                  Größe der Seitenfenster zurücksetzen
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Setzt die manuell angepasste Breite des Haus-Bearbeitungsfensters auf die Standardgröße zurück.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                localStorage.removeItem("house-modal-width");
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent("reset-house-modal-width"));
                }
                toast({
                  title: "Zurückgesetzt",
                  description: "Die Breite des Bearbeitungsfensters wurde auf die Standardgröße zurückgesetzt.",
                  variant: "success",
                });
              }}
            >
              Zurücksetzen
            </Button>
          </div>
        </SettingsCard>
      </SettingsSection>
    </div>
  );
};

export default DisplaySection;
