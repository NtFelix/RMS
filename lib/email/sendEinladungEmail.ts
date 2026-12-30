/**
 * Sends an organisation invitation email via the Resend REST API.
 *
 * Uses native `fetch` instead of the Resend Node.js SDK to avoid SDK overhead.
 *
 * Design intent: fire-and-forget.  Errors are logged but NEVER propagate to
 * the caller – the invitation record in the DB is already the source of truth.
 *
 * NOTE: We generate HTML directly instead of using React Email / react-dom/server
 * because Next.js 15's server actions bundle their own version of React, which
 * conflicts with react-dom/server internals (recentlyCreatedOwnerStacks).
 */

import { posthogLogger } from "@/lib/posthog-logger";

async function hashEmail(email: string): Promise<string> {
  const data = new TextEncoder().encode(email.toLowerCase().trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface SendEinladungEmailOptions {
  /** Email address of the invitee */
  toEmail: string;
  /** Display name (or email) of the person sending the invite */
  einladerName: string;
  /** Name of the organisation */
  organisationsName: string;
  /** Role the invitee will receive */
  rolle: "admin" | "mitarbeiter";
  /** The invitation token from the DB */
  token: string;
  /** Base URL for the acceptance link (e.g. "https://app.mietevo.de").
   *  When provided, NEXT_PUBLIC_APP_URL is not used. */
  appUrl?: string;
}

export type SendEmailResult =
  | { sent: true; id?: string }
  | { sent: false; error: string };

function buildHtml(options: {
  einladerName: string;
  organisationsName: string;
  rolle: string;
  akzeptierenUrl: string;
}): string {
  const { einladerName, organisationsName, rolle, akzeptierenUrl } = options;
  const rolleLabel = rolle === "admin" ? "Administrator" : "Mitarbeiter";

  return `<!doctype html>
<html lang="de" dir="ltr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>Du wurdest zu ${escapeHtml(organisationsName)} eingeladen</title>
    <style>
      @media (max-width: 480px) {
        .rand {
          padding: 0 !important;
        }
        .karte {
          border-radius: 0 !important;
        }
        .innen {
          padding-left: 24px !important;
          padding-right: 24px !important;
        }
        .kopf {
          padding-top: 24px !important;
          padding-bottom: 20px !important;
        }
        h1 {
          font-size: 27px !important;
          line-height: 32px !important;
        }
      }
    </style>
  </head>
  <body style="margin: 0; padding: 0; background-color: #eaf0f4">
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all">
      ${escapeHtml(einladerName)} lädt dich zu Mietevo ein.
    </div>
    <div class="email-container" lang="de" dir="ltr">
      <table
        role="presentation"
        width="100%"
        cellspacing="0"
        cellpadding="0"
        border="0"
        bgcolor="#eaf0f4"
      >
        <tr>
          <td class="rand" align="center" style="padding: 28px 12px">
            <table
              role="presentation"
              class="karte"
              width="600"
              cellspacing="0"
              cellpadding="0"
              border="0"
              bgcolor="#ffffff"
              style="
                width: 100%;
                max-width: 600px;
                border-radius: 24px;
                overflow: hidden;
                font-family:
                  Inter,
                  -apple-system,
                  BlinkMacSystemFont,
                  'Segoe UI',
                  Helvetica,
                  Arial,
                  sans-serif;
                font-size: 17px;
                line-height: 27px;
                color: #2c3e50;
              "
            >
              <tr>
                <td class="innen kopf" style="padding: 32px 32px 24px">
                  <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      <td>
                        <img
                          src="https://ocubnwzybybcbrhsnqqs.supabase.co/storage/v1/object/public/pwa-images/brand/mietevo-icon-2026.png"
                          width="36"
                          height="36"
                          alt="Mietevo-Logo"
                          style="display: block; border: 0"
                        />
                      </td>
                      <td
                        style="
                          padding-left: 10px;
                          font-size: 20px;
                          line-height: 36px;
                          font-weight: 800;
                          letter-spacing: -0.02em;
                          color: #1d2a42;
                        "
                      >
                        Mietevo
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="font-size: 0; line-height: 0">
                  <img
                    src="https://ocubnwzybybcbrhsnqqs.supabase.co/storage/v1/object/public/pwa-images/mail/hofarbeit-2026.png"
                    width="600"
                    height="163"
                    alt=""
                    style="display: block; width: 100%; height: auto; border: 0"
                  />
                </td>
              </tr>
              <tr>
                <td class="innen" style="padding: 36px 32px 22px">
                  <h1
                    style="
                      margin: 0 0 14px;
                      font-size: 34px;
                      line-height: 39px;
                      font-weight: 800;
                      letter-spacing: -0.03em;
                      color: #1d2a42;
                      overflow-wrap: break-word;
                      word-break: break-word;
                      -webkit-hyphens: auto;
                      hyphens: auto;
                    "
                  >
                    Du wurdest zu ${escapeHtml(organisationsName)} eingeladen!
                  </h1>
                  <p style="margin: 0 0 16px">
                    <strong>${escapeHtml(einladerName)}</strong> hat dich eingeladen, der
                    Organisation <strong>${escapeHtml(organisationsName)}</strong> auf Mietevo als
                    <strong>${escapeHtml(rolleLabel)}</strong> beizutreten.
                  </p>
                  <table
                    role="presentation"
                    cellspacing="0"
                    cellpadding="0"
                    border="0"
                    style="margin: 26px 0 28px"
                  >
                    <tr>
                      <td bgcolor="#2c3e50" style="border-radius: 14px; mso-padding-alt: 16px 30px">
                        <a
                          href="${escapeHtml(akzeptierenUrl)}"
                          style="
                            display: inline-block;
                            padding: 16px 30px;
                            font-family:
                              Inter,
                              -apple-system,
                              BlinkMacSystemFont,
                              'Segoe UI',
                              Helvetica,
                              Arial,
                              sans-serif;
                            font-size: 17px;
                            line-height: 22px;
                            font-weight: 700;
                            color: #ffffff;
                            text-decoration: none;
                          "
                          >Einladung annehmen</a
                        >
                      </td>
                    </tr>
                  </table>
                  <p style="margin: 0 0 14px; font-size: 15px; line-height: 24px; color: #4e5d74">
                    Falls der Button nicht funktioniert, kannst du diesen Link in deinen Browser
                    kopieren:<br /><a
                      href="${escapeHtml(akzeptierenUrl)}"
                      style="color: #2c3e50; word-break: break-all"
                      >${escapeHtml(akzeptierenUrl)}</a
                    >
                  </p>
                  <p style="margin: 0 0 14px; font-size: 15px; line-height: 24px; color: #4e5d74">
                    Diese Einladung ist <strong>7 Tage</strong> gültig.
                  </p>
                </td>
              </tr>
              <tr>
                <td
                  class="innen"
                  bgcolor="#f1f3f3"
                  style="
                    padding: 24px 32px 28px;
                    font-size: 14px;
                    line-height: 22px;
                    color: #4e5d74;
                  "
                >
                  <p style="margin: 0 0 10px">
                    Falls du diese Einladung nicht erwartet hast, kannst du diese E-Mail ignorieren.
                  </p>
                  <p style="margin: 0 0 10px">
                    Bei Fragen erreichst du uns unter
                    <a href="mailto:support@mietevo.de" style="color: #2c3e50">support@mietevo.de</a
                    >.
                  </p>
                  <p style="margin: 0">&copy; Mietevo</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  </body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function sendEinladungEmail(
  options: SendEinladungEmailOptions
): Promise<SendEmailResult> {
  const { toEmail, einladerName, organisationsName, rolle, token, appUrl: explicitAppUrl } = options;
  const emailHash = await hashEmail(toEmail);

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    const msg = "RESEND_API_KEY is not set";
    posthogLogger.warn(`[sendEinladungEmail] ${msg} – skipping email.`);
    return { sent: false, error: msg };
  }

  const appUrl =
    explicitAppUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? undefined;
  if (!appUrl) {
    const msg = "No app URL available to build the acceptance link";
    posthogLogger.warn(`[sendEinladungEmail] ${msg} – skipping email.`);
    return { sent: false, error: msg };
  }
  const akzeptierenUrl = `${appUrl}/einladung/annehmen?token=${encodeURIComponent(token)}`;

  const html = buildHtml({ einladerName, organisationsName, rolle, akzeptierenUrl });

  const from =
    process.env.RESEND_FROM_EMAIL ?? "Mietevo <service@mietevo.de>";
  const subject = `Du wurdest zu ${organisationsName} auf Mietevo eingeladen`;

  let response: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: toEmail, subject, html }),
      signal: controller.signal,
    });
  } catch (networkError) {
    const msg =
      networkError instanceof Error ? networkError.message : String(networkError);
    posthogLogger.error("[sendEinladungEmail] Network error calling Resend API", {
      error: msg,
      emailHash,
      organisationsName,
      component: "sendEinladungEmail",
    });
    return { sent: false, error: `Network error: ${msg}` };
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    let body = "(empty)";
    try {
      body = await response.text();
    } catch {
      // ignore
    }
    posthogLogger.error("[sendEinladungEmail] Resend API returned non-OK status", {
      status: response.status,
      responseBody: body,
      emailHash,
      organisationsName,
      from,
      component: "sendEinladungEmail",
    });
    return { sent: false, error: `Resend API returned ${response.status}` };
  }

  const responseBody = await response.json().catch(() => ({}));
  posthogLogger.info("[sendEinladungEmail] Sent successfully", {
    emailHash,
    organisationsName,
    tokenPrefix: token.slice(0, 8),
    resendId: responseBody.id,
    component: "sendEinladungEmail",
  });
  return { sent: true, id: responseBody.id };
}
