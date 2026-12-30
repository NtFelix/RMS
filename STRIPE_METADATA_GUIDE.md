# Stripe-Metadata der Tarife

Preisseite, Startseite, App und MCP-Server lesen die Tarife aus Stripe (`GET /api/stripe/plans` und `lib/stripe-server.ts`). Änderungen wirken ohne Redeploy.

Die Schlüssel stehen in Stripe am **Product**: Produktkatalog, Produkt öffnen, Abschnitt „Metadata“. Test- und Live-Modus haben getrennte Produkte.

## Schlüssel

| Schlüssel | Beispiel | Wirkung |
| :--- | :--- | :--- |
| `status` | `preview` | Ob der Tarif buchbar ist, siehe unten |
| `position` | `1` | Reihenfolge der Tarife |
| `limit_wohnungen` | `5` | **Grenze, die App und MCP-Server durchsetzen.** Steht auch auf der Preisseite. |
| `feat_units` | `Bis zu 5` | Nur Anzeige: Größe des Hauses, passender Tarif am Regler und Wohnungszahl auf der Startseite. Gelesen wird die erste Zahl, ohne Zahl gilt `limit_wohnungen`. |
| `feat_storage` | `100MB`, `1 GB`, `Nicht enthalten` | Speicherplatz für Dokumente. Ist er voll oder nicht enthalten, sperrt die Oberfläche das Hochladen. Auf dem Server wird er nicht geprüft. Steht auch auf der Preisseite. |
| `features` | `Mail Support` | Weitere Zeilen auf der Tarifkarte, durch Kommas getrennt. Einträge mit „Wohnungen“ oder „alle Funktionen“ blendet die Preisseite aus, weil sie dort schon stehen. |

Andere Schlüssel wertet der Code nicht aus.

- **Fehlt `limit_wohnungen` oder steht dort `0`, ist die Zahl der Wohnungen unbegrenzt.**
- Fehlt `feat_storage` oder ist die Angabe nicht lesbar, hat der Tarif keinen Speicherplatz. Lesbar ist eine Zahl mit `B`, `KB`, `MB`, `GB` oder `TB`, Kommazahlen mit Punkt.
- `limit_wohnungen`, `feat_storage` und `features` dürfen auch am Price stehen und gehen dann vor. Ausnahme: Den Speicherplatz zeigt die Preisseite immer vom Product.

## Status

| Wert | Bedeutung | Preisseite |
| :--- | :--- | :--- |
| `active` | Buchbar. **Standard**, wenn der Schlüssel fehlt oder leer ist. | Knopf zum Buchen |
| `preview` | Vorschau, noch nicht buchbar | „etwa“ vor dem Preis, „Noch nicht buchbar“ statt Knopf |
| `paused` | **Neuanmeldungen pausiert.** Bestehende Abonnements laufen weiter. | „Neuanmeldungen pausiert“ statt Knopf |
| `inactive` | Nicht verfügbar | Tarif wird **nicht angezeigt** |

- Groß- und Kleinschreibung sowie Leerzeichen am Rand spielen keine Rolle (`Preview ` = `preview`).
- **Unbekannte Werte (z. B. `actve`) gelten als `paused`.** Ein Tippfehler macht einen Tarif also nie versehentlich buchbar.
- Der Checkout (`POST /api/stripe/checkout-session`) prüft den Status auf dem Server und antwortet bei `preview`, `paused` und `inactive` mit `403` und `code: "plan_not_available"`.
- Hat die Organisation einen Tarif schon, steht dort weiterhin „Abonnement verwalten“, auch bei `paused`. Die Plans-API liefert `inactive`-Tarife weiter aus, weil bestehende Abonnenten ihre Grenzen brauchen.
- **Kundenportal:** Der Status gilt nur für den Checkout dieser App. Ist im Stripe-Kundenportal „Abonnement ändern“ aktiviert, dürfen dort keine Produkte mit `preview`, `paused` oder `inactive` hinterlegt sein, sonst könnten Abonnenten darüber wechseln.

## Abo und Organisation

Tarif, Grenzen und Testphase gelten für die **Organisation**, nicht für einzelne Nutzer. Mitglieder brauchen kein eigenes Abo. Buchen, wechseln und verwalten kann es nur der Inhaber.

Der Checkout setzt diese Metadata selbst, sie gehört nicht ans Product und wird nicht von Hand gepflegt:

| Schlüssel | Wo | Wirkung |
| :--- | :--- | :--- |
| `organisationId` | Checkout-Session | Der Webhook ordnet das Abo damit der Organisation zu. |
| `organisationId` | Subscription | Zeigt in Stripe, zu welcher Organisation das Abo gehört. Der Code wertet sie nicht aus, ältere Abos haben sie nicht. |
| `userId` | Checkout-Session | Übergangsweise: Der Webhook füllt damit weiterhin auch `profiles`. |

## Vorschau-Phase und Release

In der Vorschau-Phase ist der kostenlose Tarif `active`, alle bezahlten sind `preview`. Der kostenlose Tarif erlaubt dabei mehr Wohnungen (`limit_wohnungen`: `25`), als für später angekündigt sind (`feat_units`: `Bis zu 2`).

Zum Release:

1. Bezahlte Tarife auf `active` setzen.
2. Entscheiden, ob `limit_wohnungen` des kostenlosen Tarifs auf den angekündigten Wert sinkt. Das trifft auch bestehende Nutzer.
3. Die Texte umstellen, siehe Checkliste in `lib/constants/preview-phase.ts`.
