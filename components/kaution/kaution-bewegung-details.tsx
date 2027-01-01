import { formatBetrag, formatDatum } from "@/components/kaution/kaution-format";
import { KautionZinsSegmenteTabelle } from "@/components/kaution/kaution-zins-segmente";
import { KAUTION_ZINSMETHODE_LABELS } from "@/lib/kautionen-constants";
import type { KautionBewegung, KautionZinsGrundlage } from "@/types/Kaution";

/** Everything about a booking that does not fit into its row: reason, recipient, note, cancellation, calculation basis. */
export function KautionBewegungDetails({ bewegung }: { bewegung: KautionBewegung }) {
  return (
    <>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {bewegung.grund ? <DetailEintrag label="Grund" wert={bewegung.grund} /> : null}
        {bewegung.empfaenger ? <DetailEintrag label="Empfänger" wert={bewegung.empfaenger} /> : null}
        {bewegung.interne_notiz ? <DetailEintrag label="Notiz" wert={bewegung.interne_notiz} /> : null}
        {bewegung.storniert_am !== null ? <DetailEintrag label="Storniert am" wert={formatDatum(bewegung.storniert_am)} /> : null}
        {bewegung.storno_grund ? <DetailEintrag label="Storno-Grund" wert={bewegung.storno_grund} /> : null}
      </dl>
      {bewegung.berechnungsgrundlage ? <KautionBerechnungsgrundlage grundlage={bewegung.berechnungsgrundlage} /> : null}
    </>
  );
}

function DetailEintrag({ label, wert }: { label: string; wert: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-sm">{wert}</dd>
    </div>
  );
}

/**
 * "Berechnungsgrundlage" of an interest credit (server snapshot, never recalculated here): method, proposal against
 * the booked amount, the deviation and the sections. A manual credit has no proposal and says so.
 */
function KautionBerechnungsgrundlage({ grundlage }: { grundlage: KautionZinsGrundlage }) {
  const manuell = grundlage.manuell || grundlage.methode === "manuell";
  return (
    <div className="mt-3 space-y-2" data-testid="kaution-berechnungsgrundlage">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Berechnungsgrundlage</p>
      {manuell ? <p className="text-sm">Manuell erfasst, kein Zinssatz hinterlegt.</p> : null}
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {!manuell && grundlage.methode !== "manuell" ? (
          <DetailEintrag label="Zinsmethode" wert={KAUTION_ZINSMETHODE_LABELS[grundlage.methode]} />
        ) : null}
        {grundlage.vorschlag_betrag !== undefined ? (
          <DetailEintrag label="Vorschlag" wert={formatBetrag(grundlage.vorschlag_betrag)} />
        ) : null}
        <DetailEintrag label="Gebucht" wert={formatBetrag(grundlage.gebucht_betrag)} />
        {grundlage.abweichung !== undefined ? <DetailEintrag label="Abweichung" wert={formatBetrag(grundlage.abweichung)} /> : null}
      </dl>
      {grundlage.segmente && grundlage.segmente.length > 0 ? <KautionZinsSegmenteTabelle segmente={grundlage.segmente} /> : null}
    </div>
  );
}
