"use client"

import { useState } from "react";
import { format as formatDate } from "date-fns";
import { DownloadCloud, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDataExport } from '@/hooks/useDataExport';
import { SettingsCard, SettingsSection, SWITCH_TOUCH_CLASS } from "@/components/settings/shared";
import {
  EXPORT_FORMATE,
  EXPORT_KATEGORIE_IDS,
  EXPORT_KATEGORIEN,
  EXPORT_ZEITRAUM_BEZUEGE,
  type ExportFormat,
  type ExportKategorieId,
  type ExportZeitraumBezug,
} from "@/lib/export/optionen";

const alsIsoDatum = (datum: Date | undefined) => (datum ? formatDate(datum, "yyyy-MM-dd") : undefined);

const ExportSection = () => {
  const { isExporting, handleDataExport } = useDataExport();
  const [kategorien, setKategorien] = useState<ExportKategorieId[]>(EXPORT_KATEGORIE_IDS);
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [von, setVon] = useState<Date>();
  const [bis, setBis] = useState<Date>();
  const [zeitraumNach, setZeitraumNach] = useState<ExportZeitraumBezug>("eintrag");
  const [zuordnungen, setZuordnungen] = useState(true);

  const vonIso = alsIsoDatum(von);
  const bisIso = alsIsoDatum(bis);
  const zeitraumUngueltig = Boolean(vonIso && bisIso && vonIso > bisIso);
  const alleGewaehlt = kategorien.length === EXPORT_KATEGORIEN.length;

  const waehleKategorie = (id: ExportKategorieId, gewaehlt: boolean) =>
    setKategorien((bisher) => (gewaehlt ? [...bisher, id] : bisher.filter((kategorie) => kategorie !== id)));

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Daten exportieren"
        description="Laden Sie Ihre Daten herunter. Ohne weitere Auswahl enthält der Export alle Bereiche und den gesamten Zeitraum."
      >
        <SettingsCard className="@container">
          <div className="space-y-6">
            <fieldset disabled={isExporting} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <legend className="float-left text-sm font-medium">Bereiche</legend>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setKategorien(alleGewaehlt ? [] : EXPORT_KATEGORIE_IDS)}
                >
                  {alleGewaehlt ? "Alle abwählen" : "Alle auswählen"}
                </Button>
              </div>
              <div className="grid gap-3 @md:grid-cols-2">
                {EXPORT_KATEGORIEN.map(({ id, label, beschreibung }) => (
                  <div key={id} className="flex items-start gap-3">
                    <Checkbox
                      id={`export-${id}`}
                      className="mt-0.5"
                      checked={kategorien.includes(id)}
                      onCheckedChange={(gewaehlt) => waehleKategorie(id, gewaehlt === true)}
                      aria-describedby={`export-${id}-beschreibung`}
                    />
                    <div className="min-w-0 space-y-1">
                      <Label htmlFor={`export-${id}`}>{label}</Label>
                      <p id={`export-${id}-beschreibung`} className="text-xs text-muted-foreground">{beschreibung}</p>
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <div className="space-y-3">
              <div className="grid gap-4 @md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="export-von">Von (optional)</Label>
                  <DatePicker id="export-von" value={von} onChange={setVon} disabled={isExporting} aria-describedby="export-zeitraum-hinweis" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="export-bis">Bis (optional)</Label>
                  <DatePicker
                    id="export-bis"
                    value={bis}
                    onChange={setBis}
                    disabled={isExporting}
                    aria-invalid={zeitraumUngueltig}
                    aria-describedby={zeitraumUngueltig ? "export-zeitraum-fehler" : "export-zeitraum-hinweis"}
                  />
                </div>
              </div>
              {zeitraumUngueltig && (
                <p id="export-zeitraum-fehler" role="alert" className="text-sm text-destructive">
                  Das Enddatum liegt vor dem Startdatum.
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="export-zeitraum-nach">Zeitraum filtern nach</Label>
                <Select value={zeitraumNach} onValueChange={(wert) => setZeitraumNach(wert as ExportZeitraumBezug)} disabled={isExporting}>
                  <SelectTrigger id="export-zeitraum-nach" aria-describedby="export-zeitraum-hinweis">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXPORT_ZEITRAUM_BEZUEGE.map(({ id, label }) => (
                      <SelectItem key={id} value={id}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p id="export-zeitraum-hinweis" className="text-xs text-muted-foreground">
                {zeitraumNach === "erstellung"
                  ? "Der Zeitraum gilt für alle Bereiche. Bei Einträgen aus der Zeit vor Juni 2026 ist das Erstellungsdatum nicht bekannt, sie zählen zum Tag der damaligen Umstellung. Aufgaben und Zähler sind davon nicht betroffen."
                  : "Der Zeitraum gilt für Finanzen, Betriebskosten und Zählerablesungen. Einträge ohne Datum fehlen dann. Alle anderen Daten werden immer vollständig exportiert."}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="export-format">Dateiformat</Label>
              <Select value={format} onValueChange={(wert) => setFormat(wert as ExportFormat)} disabled={isExporting}>
                <SelectTrigger id="export-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPORT_FORMATE.map(({ id, label }) => (
                    <SelectItem key={id} value={id}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0 space-y-1">
                <Label htmlFor="export-zuordnungen">Zuordnungen mitexportieren</Label>
                <p id="export-zuordnungen-beschreibung" className="text-xs text-muted-foreground">
                  Ergänzt Spalten mit den Namen von Haus, Wohnung, Mieter und Zähler, zum Beispiel zu welcher Wohnung eine Buchung gehört.
                </p>
              </div>
              <Switch
                id="export-zuordnungen"
                checked={zuordnungen}
                onCheckedChange={setZuordnungen}
                disabled={isExporting}
                className={SWITCH_TOUCH_CLASS}
                aria-describedby="export-zuordnungen-beschreibung"
              />
            </div>

            <div className="space-y-2">
              <Button
                onClick={() => handleDataExport({ kategorien, format, von: vonIso, bis: bisIso, zeitraumNach, zuordnungen })}
                disabled={isExporting || kategorien.length === 0 || zeitraumUngueltig}
                className="w-full sm:w-auto"
                size="sm"
              >
                {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DownloadCloud className="mr-2 h-4 w-4" />}
                {isExporting ? "Exportiere..." : "Daten herunterladen"}
              </Button>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {isExporting
                  ? "Der Export kann je nach Datenmenge einige Augenblicke dauern."
                  : kategorien.length === 0
                    ? "Wählen Sie mindestens einen Bereich aus."
                    : "Die Datei enthält personenbezogene Daten. Bewahren Sie sie geschützt auf."}
              </p>
            </div>
          </div>
        </SettingsCard>
      </SettingsSection>
    </div>
  )
};

export default ExportSection;
