# Stripe Metadata Configuration for Pricing Table

To populate the feature comparison table on the pricing page dynamically, you need to add the following **Metadata** key-value pairs to your **Products** in the Stripe Dashboard.

## How to add Metadata in Stripe

1.  Go to your [Stripe Dashboard > Product Catalog](https://dashboard.stripe.com/products).
2.  Click on a Product (e.g., "Starter", "Professional", "Enterprise").
3.  Click "Edit" or scroll down to the "Metadata" section.
4.  Click "Add metadata".
5.  Enter the **Key** and **Value** as described below.
6.  Save the product.

Repeat this for all your products.

## Plan Status (`status`)

Der Metadata-Key `status` wird am **Product** gesetzt (nicht am Price) und steuert, ob ein Plan gebucht werden kann. Änderungen in Stripe wirken ohne Redeploy (die Preisseite lädt die Pläne bei jedem Aufruf).

| Wert | Bedeutung | Pricing-Seite |
| :--- | :--- | :--- |
| `active` | Plan ist buchbar. **Standard**, wenn der Key fehlt oder leer ist. | Normaler Kaufen-Button |
| `preview` | Vorschau-Plan, noch nicht buchbar. | Karte ausgegraut, Preis als `~ 10,00 €` mit "Möglicher Preis (Vorschau)", Button "Bald verfügbar" (deaktiviert) |
| `paused` | **Neuanmeldungen pausiert.** Bestehende Abonnements laufen unverändert weiter. | Karte sichtbar, Button "Neuanmeldungen pausiert" (deaktiviert) mit Tooltip |
| `inactive` | Plan ist aktuell nicht verfügbar. | Plan wird **nicht angezeigt** (weder Karte noch Vergleichstabelle) |

- Groß-/Kleinschreibung und Leerzeichen werden ignoriert (`Preview ` = `preview`).
- **Unbekannte Werte (z. B. `actve`) gelten als `paused`.** Ein Tippfehler macht einen Plan also nie versehentlich buchbar.
- Der Checkout (`POST /api/stripe/checkout-session`) prüft den Status serverseitig und antwortet bei `preview`, `paused` und `inactive` mit `403` und `code: "plan_not_available"`.
- Bestehende Abonnenten sehen für ihren aktuellen Plan weiterhin "Abonnement verwalten", auch wenn der Plan später auf `paused` gesetzt wird. Die Plans-API liefert `inactive`-Pläne weiterhin aus (Wohnungslimits bestehender Abonnenten), nur die Preisseite blendet sie aus.
- **Kundenportal:** Der Status gilt nur für den Checkout dieser App. Ist im Stripe-Kundenportal "Abonnement ändern" aktiviert, dürfen dort keine `preview`/`paused`/`inactive`-Produkte hinterlegt sein, sonst könnten Abonnenten darüber wechseln.
- Empfohlene Belegung in der Vorschau-Phase: kostenloser Plan `active`, alle bezahlten Pläne `preview`. Zum Release alle bezahlten Pläne auf `active` setzen (oder den Key entfernen).

## Metadata Keys

### General Features (Allgemeine Funktionen)

| Feature Name | Metadata Key | Example Value (Starter) | Example Value (Pro) | Example Value (Enterprise) |
| :--- | :--- | :--- | :--- | :--- |
| **Anzahl Einheiten** | `feat_units` | `Bis zu 5` | `Bis zu 50` | `Unbegrenzt` |
| **Benutzerzugänge** | `feat_users` | `1` | `3` | `Unbegrenzt` |
| **Dokumentenspeicher** | `feat_storage` | `1 GB` | `10 GB` | `1 TB` |
| **Mobile App** | `feat_mobile_app` | `true` | `true` | `true` |

### Management & Organization (Verwaltung & Organisation)

| Feature Name | Metadata Key | Value Type |
| :--- | :--- | :--- |
| **Digitale Mieterakte** | `feat_tenant_files` | `true` / `false` |
| **Vertragsmanagement** | `feat_contracts` | `true` / `false` |
| **Aufgabenmanagement** | `feat_tasks` | `true` / `false` |
| **Wartungsplaner** | `feat_maintenance` | `true` / `false` |

### Finance & Accounting (Finanzen & Buchhaltung)

| Feature Name | Metadata Key | Value Type |
| :--- | :--- | :--- |
| **Mieteingangskontrolle** | `feat_rent_check` | `true` / `false` |
| **Nebenkostenabrechnung** | `feat_utility_costs` | `Basis`, `Erweitert`, `Premium` |
| **Automatische Mahnungen** | `feat_dunning` | `true` / `false` |
| **DATEV Export** | `feat_datev` | `true` / `false` |
| **Bankintegration** | `feat_banking` | `true` / `false` |

### Support & Service

| Feature Name | Metadata Key | Example Values |
| :--- | :--- | :--- |
| **Support-Level** | `feat_support` | `Email`, `Email & Chat`, `24/7 Priority` |
| **Onboarding-Hilfe** | `feat_onboarding` | `true` / `false` |
| **Dedizierter Ansprechpartner** | `feat_account_manager` | `true` / `false` |

## Notes

*   **Boolean Values**: For features that are either included or not (checked/unchecked), use `true` or `false` as string values.
*   **Text Values**: For features with specific limits or descriptions, enter the text exactly as you want it to appear (e.g., "10 GB").
*   **Missing Keys**: If a key is missing for a product, it will appear as a "minus" (not included) in the table.
