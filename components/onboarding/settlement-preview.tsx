import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ausgefuellteKosten, mieterName, zeitraumHinweis, type Felder } from "@/lib/onboarding/felder";
import { berechneVorschau, verteilflaeche, type Abrechnungsergebnis } from "@/lib/onboarding/preview";
import type { OnboardingProgress } from "@/lib/onboarding/progress";
import { formatEuro, formatZahl, parseZahl } from "@/lib/onboarding/zahlen";

interface SettlementPreviewProps {
  felder: Felder;
  progress: OnboardingProgress | null;
  /** Name of the focused input: its place on the sheet is marked. */
  aktivesFeld: string | null;
  /** Amounts of the saved settlement; until then they are calculated from the inputs. */
  ergebnis: Abrechnungsergebnis | null;
}

const zeile = (...teile: string[]) => teile.map((teil) => teil.trim()).filter(Boolean).join(" ");

/** Sheet that fills up with the inputs of the quick start. */
export function SettlementPreview({ felder, progress, aktivesFeld, ergebnis: gespeichert }: SettlementPreviewProps) {
  const groesse = parseZahl(felder.wohnungGroesse);
  const hausflaeche = parseZahl(felder.hausFlaeche);
  // Before the apartment is saved, the sum of the house does not contain it yet
  const wohnungsflaeche = progress?.wohnung ? progress.wohnungsflaeche : (progress?.wohnungsflaeche ?? 0) + (groesse ?? 0);
  const flaeche = verteilflaeche(hausflaeche, wohnungsflaeche);
  const mehrereMieter = (progress?.mieterInWohnung ?? 0) > 1;
  const kosten = ausgefuellteKosten(felder.kosten).flatMap(({ id, art, betrag }) => {
    const zahl = parseZahl(betrag);
    return zahl === null ? [] : [{ id, art, betrag: zahl }];
  });

  const ergebnis =
    gespeichert ??
    (groesse && felder.mieterEinzug && !mehrereMieter
      ? berechneVorschau({
          jahr: Number(felder.jahr),
          hausflaeche,
          wohnungsflaeche,
          wohnung: { name: felder.wohnungName, groesse },
          mieter: {
            einzug: felder.mieterEinzug,
            auszug: progress?.mieter?.auszug ?? null,
            vorauszahlungen: vorauszahlungen(felder, progress),
          },
          kosten,
        })
      : null);
  const posten = gespeichert ? gespeichert.posten.map((eintrag, index) => ({ id: String(index), art: eintrag.art, betrag: eintrag.gesamt })) : kosten;
  const hinweis = zeitraumHinweis(felder);
  const aktiv = (...namen: string[]) => aktivesFeld !== null && namen.includes(aktivesFeld);

  const absender = [
    zeile(felder.absenderVorname, felder.absenderNachname),
    felder.absenderStrasse.trim(),
    zeile(felder.absenderPlz, felder.absenderOrt),
  ].filter(Boolean);
  const hausOrt = zeile(felder.hausPlz, felder.hausOrt);
  const name = mieterName(felder);

  return (
    <section aria-label="Vorschau der Abrechnung" className="flex w-full max-w-[500px] flex-col items-center gap-6">
      <div className="flex min-h-[620px] w-full flex-col bg-card px-9 py-10 text-xs leading-relaxed text-card-foreground shadow-2xl xl:min-h-[700px] xl:px-11">
        <p className="text-[10px] text-muted-foreground">
          <Stelle aktiv={aktiv("absenderVorname", "absenderNachname", "absenderStrasse", "absenderPlz", "absenderOrt")}>
            {absender.length > 0 ? absender.join(", ") : <Platzhalter className="w-52" />}
          </Stelle>
        </p>

        <address className="mt-5 flex min-h-[60px] flex-col items-start not-italic">
          <Stelle aktiv={aktiv("mieterVorname", "mieterNachname")}>{name || <Platzhalter className="w-28" />}</Stelle>
          <Stelle aktiv={aktiv("hausStrasse")}>{felder.hausStrasse.trim() || <Platzhalter className="w-24" />}</Stelle>
          <Stelle aktiv={aktiv("hausPlz", "hausOrt")}>{hausOrt || <Platzhalter className="w-32" />}</Stelle>
        </address>

        <h2 className="mt-7 text-[17px] font-semibold">
          Betriebskostenabrechnung <Stelle aktiv={aktiv("jahr")}>{felder.jahr}</Stelle>
        </h2>
        <p className="tabular-nums text-muted-foreground">01.01.{felder.jahr} bis 31.12.{felder.jahr}</p>

        <dl className="mt-5 grid grid-cols-[110px_minmax(0,1fr)] gap-y-1 tabular-nums [&_dt]:text-muted-foreground">
          <dt>Haus</dt>
          <dd>
            <Stelle aktiv={aktiv("hausStrasse", "hausFlaeche")}>
              {felder.hausStrasse.trim() ? (
                `${felder.hausStrasse.trim()}${flaeche ? `, ${formatZahl(flaeche)} m²` : ""}`
              ) : (
                <Platzhalter className="w-36" />
              )}
            </Stelle>
          </dd>
          <dt>Wohnung</dt>
          <dd>
            <Stelle aktiv={aktiv("wohnungName", "wohnungGroesse")}>
              {felder.wohnungName.trim() || groesse ? (
                [felder.wohnungName.trim(), groesse ? `${formatZahl(groesse)} m²` : ""].filter(Boolean).join(", ")
              ) : (
                <Platzhalter className="w-28" />
              )}
            </Stelle>
          </dd>
          <dt>Ihr Anteil</dt>
          <dd>
            <Stelle aktiv={aktiv("wohnungGroesse", "hausFlaeche")}>
              {groesse && flaeche ? (
                `${formatZahl(groesse)} von ${formatZahl(flaeche)} m² = ${formatZahl((groesse / flaeche) * 100)} %`
              ) : (
                <Platzhalter className="w-40" />
              )}
            </Stelle>
          </dd>
          {ergebnis && ergebnis.tageBewohnt < ergebnis.tageGesamt && (
            <>
              <dt>Mietzeit</dt>
              <dd>
                <Stelle aktiv={aktiv("mieterEinzug")}>
                  {ergebnis.tageBewohnt} von {ergebnis.tageGesamt} Tagen
                </Stelle>
              </dd>
            </>
          )}
        </dl>

        <table className="mt-5 w-full table-fixed tabular-nums [&_td]:border-b [&_td]:py-1.5 [&_td]:align-top [&_th]:border-b [&_th]:py-1.5 [&_th]:text-[11px] [&_th]:font-normal [&_th]:text-muted-foreground">
          <thead>
            <tr>
              <th scope="col" className="w-[44%] text-left">Kostenart</th>
              <th scope="col" className="text-right">Gesamt</th>
              <th scope="col" className="text-right">Ihr Anteil</th>
            </tr>
          </thead>
          <tbody>
            {posten.length === 0 &&
              ["w-24", "w-16", "w-28"].map((breite) => (
                <tr key={breite} aria-hidden="true">
                  <td><Platzhalter className={breite} /></td>
                  <td className="text-right"><Platzhalter className="w-12" /></td>
                  <td className="text-right"><Platzhalter className="w-12" /></td>
                </tr>
              ))}
            {posten.map(({ id, art, betrag }, index) => {
              const markiert = aktiv(`art-${id}`, `betrag-${id}`);
              return (
                <tr key={id}>
                  <td className="break-words pr-2">
                    <Stelle aktiv={markiert}>{art.trim() || <Platzhalter className="w-20" />}</Stelle>
                  </td>
                  <td className="text-right"><Stelle aktiv={markiert}>{formatEuro(betrag)}</Stelle></td>
                  <td className="text-right">
                    <Stelle aktiv={markiert}>{ergebnis ? formatEuro(ergebnis.posten[index].anteil) : "–"}</Stelle>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {ergebnis && posten.length > 0 && (
            <tfoot className="[&_td]:border-0">
              <tr className="font-semibold">
                <td>Summe</td>
                <td className="text-right">{formatEuro(ergebnis.summeGesamt)}</td>
                <td className="text-right">{formatEuro(ergebnis.summeAnteil)}</td>
              </tr>
              <tr>
                <td className="text-muted-foreground" colSpan={2}>Vorauszahlungen</td>
                <td className="text-right">
                  <Stelle aktiv={aktiv("mieterVorauszahlung")}>− {formatEuro(ergebnis.vorauszahlung)}</Stelle>
                </td>
              </tr>
            </tfoot>
          )}
        </table>

        {ergebnis && posten.length > 0 && (
          <p className="mt-1.5 flex justify-between border-t-2 border-primary pt-3 text-[15px] font-semibold tabular-nums">
            <span>{ergebnis.saldo > 0 ? "Nachzahlung" : "Guthaben"}</span>
            <span>{formatEuro(Math.abs(ergebnis.saldo))}</span>
          </p>
        )}
      </div>

      <p className="max-w-[420px] text-center text-[13px] text-muted-foreground">
        {hinweis ??
          (mehrereMieter && !gespeichert
            ? "In dieser Wohnung gibt es mehrere Mieter. Die Anteile berechnet Mietevo nach dem Speichern."
            : gespeichert
              ? "So steht die Abrechnung jetzt in Mietevo"
              : "Vorschau mit Ihren Eingaben, noch keine fertige Abrechnung")}
      </p>
    </section>
  );
}

/** The typed amount counts from the move-in, as it will be saved. A schedule from the tenant form stays as it is. */
function vorauszahlungen(felder: Felder, progress: OnboardingProgress | null) {
  const mieter = progress?.mieter;
  const ausFormular = mieter && (mieter.vorauszahlungen.length > 1 || mieter.vorauszahlungen.some(({ date }) => date !== mieter.einzug));
  if (ausFormular) return mieter.vorauszahlungen;
  const betrag = parseZahl(felder.mieterVorauszahlung);
  return betrag ? [{ amount: String(betrag), date: felder.mieterEinzug }] : [];
}

function Stelle({ aktiv, children }: { aktiv: boolean; children: ReactNode }) {
  return (
    <span className={cn("rounded-xs transition-colors duration-200", aktiv && "bg-amber-200/80 ring-4 ring-amber-200/80 dark:bg-amber-400/25 dark:ring-amber-400/25")}>
      {children}
    </span>
  );
}

function Platzhalter({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2 rounded-full bg-muted align-middle", className)} />;
}
