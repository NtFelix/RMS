import { requireAuthenticatedUser } from "@/lib/server/route-access";
import { requirePermission } from "@/lib/permissions";
import { Suspense } from "react";
import MailsClientView from "./client-wrapper";
import { MailsSkeleton } from "./skeleton";
import type { LegacyMail } from "@/types/Mail";
import { convertToLegacyMail } from "@/types/Mail";
import type { Mail } from "@/types/Mail";
import type { EmailSummary } from "@/lib/email-utils";
import { PAGINATION } from "@/constants";

export default function MailsPage() {
  return (
    <Suspense fallback={<MailsSkeleton />}>
      <MailsContent />
    </Suspense>
  );
}

async function MailsContent() {
  const [{ supabase, user }] = await Promise.all([
    requireAuthenticatedUser(),
    requirePermission('organisation', 'ansehen'),
  ]);

  // Erste Seite und Kennzahlen gleichzeitig vom Server: die Liste hat dieselbe Seitengröße wie das Nachladen, und die
  // Rail zeigt ihre Zahlen von Anfang an (kein Nachladen im Browser, keine Zeilen, die nach dem Rendern wieder verschwinden)
  const [{ data: emails, error: emailsError, count }, { data: summary, error: summaryError }] = await Promise.all([
    supabase
      .from('Mail_Metadaten')
      .select('*', { count: 'exact' })
      .order('datum_erhalten', { ascending: false })
      .range(0, PAGINATION.DEFAULT_PAGE_SIZE - 1),
    supabase.rpc('get_mail_summary'),
  ]);

  // Convert to legacy format for UI compatibility
  const mails: LegacyMail[] = emails && !emailsError
    ? emails.map((email: Mail) => convertToLegacyMail(email))
    : [];

  return (
    <MailsClientView
      initialMails={mails}
      initialTotal={emailsError ? null : count ?? null}
      initialSummary={summaryError || !summary ? null : (summary as EmailSummary)}
      userId={user.id}
    />
  );
}
