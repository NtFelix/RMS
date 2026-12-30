import { AVV_KLAUSELN, type AvvBaustein } from '@/lib/legal/avv-klauseln';
import { AVV_ANCHOR, CONTACT_EMAIL } from '@/lib/constants';

/** Bei jeder inhaltlichen Änderung anpassen: Kunden müssen erkennen, welche Fassung sie angenommen haben. */
export const AVV_FASSUNG = 'Fassung 1.0 vom 31. Dezember 2026';

const UNTERAUFTRAGSVERARBEITER = [
  {
    name: 'Supabase',
    aufgabe: 'Datenbank, Anmeldung und Dateiablage',
    daten: 'Alle in Mietevo gespeicherten Daten',
    ort: 'Deutschland (Frankfurt)',
  },
  {
    name: 'Google Cloud',
    aufgabe: 'Betrieb der Webanwendung und des KI-Assistenten',
    daten: 'Alle Daten, die bei der Nutzung übertragen werden',
    ort: 'Belgien',
  },
  {
    name: 'Google Gemini',
    aufgabe: 'KI-Assistent, Zusammenfassung von E-Mails und Auswertung von Bewerbungen, soweit diese Funktionen genutzt werden',
    daten: 'Eingaben, dafür abgerufene Daten und E-Mail-Inhalte einschließlich Bewerbungen',
    ort: 'EU und Drittländer, insbesondere USA',
  },
  {
    name: 'Cloudflare',
    aufgabe: 'Auslieferung und Schutz der Website, Schnittstellen (API und MCP), Erstellung von Dokumenten, Empfang von E-Mails',
    daten: 'Alle Daten, die über diese Dienste übertragen werden',
    ort: 'Weltweites Netz, auch USA',
  },
  {
    name: 'PostHog',
    aufgabe: 'Protokolle, Fehlersuche, Nutzungsanalyse und Support-Anfragen',
    daten: 'Nutzungs- und Protokolldaten, Support-Nachrichten, Eingaben und Antworten der KI-Funktionen und der MCP-Schnittstelle, Sitzungsaufzeichnungen bei Einwilligung des Nutzers',
    ort: 'EU',
  },
  {
    name: 'Resend',
    aufgabe: 'Versand von Einladungen und Anmelde-E-Mails',
    daten: 'E-Mail-Adresse, Name der Organisation, Inhalt der E-Mail',
    ort: 'USA',
  },
  {
    name: 'Notion',
    aufgabe: 'Bearbeitung von Support-Anfragen',
    daten: 'Name, E-Mail-Adresse und Nachrichten aus Support-Anfragen',
    ort: 'USA',
  },
];

const MASSNAHMEN: { titel: string; punkte: string[] }[] = [
  {
    titel: 'Verschlüsselung',
    punkte: [
      'Übertragung ausschließlich über TLS; Browser werden per HSTS auf verschlüsselte Verbindungen festgelegt.',
      'Datenbank und Dateien liegen beim Hosting-Anbieter verschlüsselt.',
      'Passwörter werden nur als Hash gespeichert. Zugangsdaten verbundener Outlook-Postfächer werden vor dem Speichern zusätzlich verschlüsselt.',
    ],
  },
  {
    titel: 'Zugriffsschutz und Trennung der Kunden',
    punkte: [
      'Row Level Security ist auf allen Tabellen des Anwendungsschemas aktiv. Jede Abfrage wird in der Datenbank auf die Organisation des Nutzers begrenzt.',
      'Der Verantwortliche vergibt Rechte je Mitglied und Bereich, getrennt nach Ansehen und Bearbeiten.',
      'Anmeldung mit Passwort, Passkey oder über Google und Microsoft. Verbundene Anwendungen erhalten nur die freigegebenen Rechte.',
    ],
  },
  {
    titel: 'Nachvollziehbarkeit',
    punkte: [
      'Änderungen an Datensätzen werden protokolliert. Die geänderten Inhalte werden nach 30 Tagen entfernt, die Protokolleinträge nach 90 Tagen gelöscht.',
    ],
  },
  {
    titel: 'Verfügbarkeit und Wiederherstellung',
    punkte: [
      'Änderungen der Datenbank werden fortlaufend beim Hosting-Anbieter archiviert.',
      'Gelöschte Datensätze bleiben 30 Tage im Papierkorb wiederherstellbar.',
    ],
  },
  {
    titel: 'Regelmäßige Überprüfung',
    punkte: [
      'Änderungen am Programm durchlaufen automatische Tests und Sicherheitsprüfungen von Quelltext und verwendeten Bibliotheken.',
    ],
  },
  {
    titel: 'Physische Sicherheit',
    punkte: ['Die Verarbeitung findet in Rechenzentren der in Anhang IV genannten Anbieter statt.'],
  },
  {
    titel: 'Unterstützung des Verantwortlichen',
    punkte: [
      'Auskunft, Berichtigung, Löschung und Export kann der Verantwortliche selbst in Mietevo vornehmen. Darüber hinaus hilft der Auftragsverarbeiter auf Anfrage per E-Mail.',
      'Verletzungen des Schutzes personenbezogener Daten meldet der Auftragsverarbeiter an die im Konto des Verantwortlichen hinterlegte E-Mail-Adresse.',
    ],
  },
];

const EINRUECKUNG = ['', 'pl-4 sm:pl-6', 'pl-8 sm:pl-12'];

function Klausel({ baustein }: { baustein: AvvBaustein }) {
  switch (baustein.art) {
    case 'abschnitt':
      return <h4 className="text-lg font-semibold mt-8 mb-2">{baustein.text}</h4>;
    case 'klausel':
      return <h5 className="font-semibold mt-6 mb-2">{baustein.text}</h5>;
    case 'unterpunkt':
      return <h6 className="font-medium mt-4 mb-1">{baustein.text}</h6>;
    case 'absatz':
      return (
        <p className={`mt-2 ${EINRUECKUNG[baustein.ebene]}`}>
          {baustein.marke ? `${baustein.marke} ` : ''}
          {baustein.text}
        </p>
      );
  }
}

const H3 = 'text-xl font-semibold mt-8 mb-2';
const LISTE = 'list-disc pl-6 mt-2 space-y-1';

export function Auftragsverarbeitung() {
  return (
    <section
      id={AVV_ANCHOR}
      aria-labelledby="avv-titel"
      className="prose dark:prose-invert max-w-none bg-card p-8 rounded-lg shadow-xs mt-8 scroll-mt-24 hyphens-auto wrap-break-word"
    >
      <h2 id="avv-titel" className="text-3xl font-bold mb-2">Vertrag zur Auftragsverarbeitung</h2>
      <p className="text-muted-foreground italic mb-8">{AVV_FASSUNG}</p>

      <p>
        Wenn Sie in Mietevo Daten Ihrer Mieter verwalten, sind Sie dafür verantwortlich, und wir verarbeiten diese Daten in
        Ihrem Auftrag. Dafür schreibt Art. 28 DSGVO einen Vertrag vor. Sie schließen ihn mit der Registrierung ab.
      </p>
      <p className="mt-4">
        Der Vertrag besteht aus den Standardvertragsklauseln der Europäischen Kommission (Durchführungsbeschluss (EU)
        2021/915) und den folgenden vier Anhängen.
      </p>

      <h3 className={H3}>Standardvertragsklauseln</h3>
      {AVV_KLAUSELN.map((baustein, index) => (
        <Klausel key={index} baustein={baustein} />
      ))}

      <h3 className={H3}>Anhang I: Liste der Parteien</h3>
      <p><strong>Verantwortlicher:</strong> der Nutzer, der das Konto registriert, oder das Unternehmen, für das er handelt. Name und Kontaktdaten ergeben sich aus dem Konto. Beitrittsdatum ist der Tag der Registrierung.</p>
      <p className="mt-2"><strong>Auftragsverarbeiter:</strong> Felix Plant (Mietevo), Kirchbrändelring 21a, 76669 Bad Schönborn, Deutschland. Kontakt: {CONTACT_EMAIL}</p>

      <h3 className={H3}>Anhang II: Beschreibung der Verarbeitung</h3>
      <p><strong>Betroffene Personen:</strong></p>
      <ul className={LISTE}>
        <li>Mieter, frühere Mieter und Mietinteressenten</li>
        <li>Mitglieder der Organisation des Verantwortlichen</li>
        <li>Weitere Personen, die in Dokumenten, Notizen, Aufgaben oder E-Mails vorkommen, zum Beispiel Handwerker</li>
      </ul>
      <p className="mt-4"><strong>Personenbezogene Daten:</strong></p>
      <ul className={LISTE}>
        <li>Name, Anschrift, E-Mail-Adresse und Telefonnummer</li>
        <li>Mietverhältnis: Wohnung, Ein- und Auszug, Kündigung, Miete und Notizen</li>
        <li>Zahlungen, Betriebskosten, Verbrauch und Zählerstände</li>
        <li>Kaution einschließlich Bankverbindung</li>
        <li>Bewerbungen: Beruf, Einkommen, Bonität, Haushalt, Geburtsdatum und Staatsangehörigkeit, soweit angegeben</li>
        <li>Hochgeladene Dokumente und eingebundene E-Mails</li>
      </ul>
      <p className="mt-4"><strong>Sensible Daten:</strong> Mietevo ist nicht dafür vorgesehen. Der Verantwortliche speichert solche Daten nur, wenn er dazu berechtigt ist. Für sie gelten die Zugriffsbeschränkungen aus Anhang III.</p>
      <p className="mt-2"><strong>Art der Verarbeitung:</strong> Speichern, Ordnen, Anzeigen, Auswerten, Übermitteln und Löschen in der Webanwendung und ihren Schnittstellen.</p>
      <p className="mt-2"><strong>Zweck:</strong> Verwaltung von Immobilien, Mietverhältnissen, Finanzen und Betriebskosten für den Verantwortlichen, einschließlich Support und Fehlersuche.</p>
      <p className="mt-2"><strong>Dauer:</strong> Solange das Konto besteht.</p>

      <h3 className={H3}>Anhang III: Technische und organisatorische Maßnahmen</h3>
      {MASSNAHMEN.map(({ titel, punkte }) => (
        <div key={titel} className="mt-4">
          <p><strong>{titel}:</strong></p>
          <ul className={LISTE}>
            {punkte.map((punkt) => <li key={punkt}>{punkt}</li>)}
          </ul>
        </div>
      ))}

      <h3 className={H3}>Anhang IV: Unterauftragsverarbeiter</h3>
      <p>Der Verantwortliche genehmigt den Einsatz dieser Anbieter. Über Änderungen informieren wir mindestens 14 Tage vorher per E-Mail.</p>
      {UNTERAUFTRAGSVERARBEITER.map(({ name, aufgabe, daten, ort }) => (
        <div key={name}>
          <h4 className="text-lg font-semibold mt-6 mb-2">{name}</h4>
          <p><strong>Aufgabe:</strong> {aufgabe}</p>
          <p><strong>Daten:</strong> {daten}</p>
          <p><strong>Ort:</strong> {ort}</p>
        </div>
      ))}
    </section>
  );
}
