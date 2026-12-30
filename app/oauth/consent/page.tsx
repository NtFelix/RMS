import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from "@/lib/supabase-server";
import ConsentUI, { ConsentLoading } from './ConsentUI';
import {
    getAuthorizationDetailsAction,
    getUserMcpOrganisationsAction,
    type AuthorizationDetails,
    type UserMcpOrganisationItem
} from './actions';

export const metadata: Metadata = {
    title: 'OAuth Autorisierung | Mietevo',
    robots: {
        index: false,
        follow: false,
    },
};



interface PageProps {
    searchParams: Promise<{
        authorization_id?: string;
        error?: string;
    }>;
}

// The URL may only contribute a short code. Free text would let any link put its own words on mietevo.de.
const ERROR_CODE_PATTERN = /^[a-z_]{1,40}$/;

// A Map, so that codes like "constructor" do not resolve to object internals.
const ERROR_TEXTS = new Map([
    ['invalid_redirect', 'Ungültige Weiterleitungs-URL. Zugriff verweigert aus Sicherheitsgründen.'],
]);

function getUrlErrorText(error: string): string {
    const code = typeof error === 'string' && ERROR_CODE_PATTERN.test(error) ? error : null;
    const text = (code && ERROR_TEXTS.get(code)) || 'Die Autorisierung konnte nicht abgeschlossen werden.';
    return code ? `${text} (Fehlercode: ${code})` : text;
}

// Static shell: searchParams is passed down un-awaited so the shell is not blocked by request data.
export default function ConsentPage({ searchParams }: PageProps) {
    return (
        <Suspense fallback={<ConsentLoading />}>
            <ConsentContent searchParams={searchParams} />
        </Suspense>
    );
}

async function ConsentContent({ searchParams }: PageProps) {
    const params = await searchParams;
    const authorizationId = params.authorization_id;
    const error = params.error;

    // Handle error state
    if (error) {
        return <ConsentUI
            type="error"
            error={getUrlErrorText(error)}
        />;
    }

    // If no authorization_id, show error
    if (!authorizationId) {
        return <ConsentUI
            type="error"
            error="Die Autorisierungsanfrage ist unvollständig. Bitte starten Sie die Verbindung in Ihrer Anwendung neu."
        />;
    }

    // Create Supabase server client safely
    const supabase = await createSupabaseServerClient();

    // Check if user is authenticated
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        // 1. Properly construct the path with its parameters
        const consentPath = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;

        // 2. Encode the ENTIRE path as a query parameter
        // Note: Use '/auth/login' as the base path and add the '?'
        const loginUrl = `/auth/login?redirect=${encodeURIComponent(consentPath)}`;

        // 3. Perform the redirect
        redirect(loginUrl);
    }

    // When Supabase has already auto-approved the app, it responds with a ConsentResponse
    // (which includes redirect_url) instead of an AuthorizationDetailsResponse.
    // It does NOT include an `auto_approved` property in the JSON, nor does it include `client`.
    // We must NOT POST a decision in this case — Supabase returns 405 Method Not Allowed
    // or 400 Validation Failed. Instead, redirect directly.
    const { success, data, error: fetchError, alreadyProcessed } = await getAuthorizationDetailsAction(authorizationId);

    // When the authorization was already consumed (400 from Supabase or already processed), it means
    // the auto_approved redirect already completed the OAuth flow successfully.
    // Show a success screen instead of an error.
    if (alreadyProcessed) {
        return <ConsentUI type="success" />;
    }

    // Detect auto-approval: Supabase successfully returned a payload without client details.
    // Instead of auto-redirecting (which silently completes the flow without user awareness),
    // show a manage screen where the user can review the app, manage it, or continue.
    const autoRedirectUrl = (data?.redirect_url || data?.redirect_to) as string | undefined;
    const isAutoApproved = success && !data?.client;

    if (isAutoApproved) {
        if (!autoRedirectUrl) {
            return (
                <ConsentUI
                    type="error"
                    error="Automatische Autorisierung fehlgeschlagen: Kein Weiterleitungs-Link gefunden."
                />
            );
        }
        return (
            <ConsentUI
                type="manage"
                authorizationId={authorizationId}
                initialData={data as AuthorizationDetails}
                autoRedirectUrl={autoRedirectUrl}
            />
        );
    }

    // Load initial user organisations for the consent screen
    let initialOrganisations: UserMcpOrganisationItem[] = [];
    if (user && success) {
        const orgsResult = await getUserMcpOrganisationsAction(data?.client?.id);
        if (orgsResult.success && orgsResult.data) {
            initialOrganisations = orgsResult.data;
        }
    }

    return (
        <ConsentUI
            type="consent"
            authorizationId={authorizationId}
            initialData={success ? (data || undefined) : undefined}
            initialError={!success ? (fetchError || undefined) : undefined}
            initialOrganisations={initialOrganisations}
        />
    );
}
