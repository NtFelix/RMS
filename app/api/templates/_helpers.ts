import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NO_CACHE_HEADERS } from "@/lib/constants/http";
import { sanitizeTemplateData, validateTemplate } from "@/lib/template-validation";
import { TemplatePayload } from "@/types/template";
import { requireApiPermission } from "@/lib/api-permissions";
import { PermissionCheckError } from "@/lib/permissions-core";
import type { Aktion } from "@/lib/permissions";

type SupabaseServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type AuthenticatedUser = NonNullable<
  Awaited<ReturnType<SupabaseServerClient["auth"]["getUser"]>>["data"]["user"]
>;

export interface TemplateDatabaseError {
  code?: string | null;
  message?: string;
}

export interface MapTemplateDatabaseErrorOptions {
  logContext: string;
  fallbackMessage: string;
  accessDeniedMessage?: string;
}

export type AuthenticatedTemplateClientResult =
  | { supabase: SupabaseServerClient; user: AuthenticatedUser; response?: never }
  | { response: NextResponse; supabase?: never; user?: never };

export type ParsedTemplatePayloadResult =
  | { data: TemplatePayload; response?: never }
  | { response: NextResponse; data?: never };

export function templateJsonResponse<T>(body: T, status: number = 200): NextResponse<T> {
  return NextResponse.json(body, { status, headers: NO_CACHE_HEADERS });
}

export function validateTemplateId(id: unknown): NextResponse | null {
  if (!id || typeof id !== "string" || !id.trim()) {
    return templateJsonResponse(
      {
        error: "Ungültige Template-ID.",
        code: "INVALID_ID",
      },
      400
    );
  }

  return null;
}

/** Angemeldet UND Recht `vorlagen: <aktion>`; sonst die fertige Antwort (401, 403, 503 bei gescheiterter Prüfung). */
export async function requireAuthenticatedTemplateClient(
  routeLabel: string,
  aktion: Aktion
): Promise<AuthenticatedTemplateClientResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    console.error('%s auth error:', routeLabel, authError);
    return {
      response: templateJsonResponse(
        {
          error: "Nicht autorisiert. Bitte melden Sie sich an.",
          code: "UNAUTHORIZED",
        },
        401
      ),
    };
  }

  try {
    await requireApiPermission("vorlagen", aktion);
  } catch (permissionError) {
    if (permissionError instanceof PermissionCheckError) {
      return {
        response: templateJsonResponse(
          { error: "Die Berechtigung konnte nicht geprüft werden. Bitte versuchen Sie es erneut.", code: "PERMISSION_CHECK_FAILED" },
          503
        ),
      };
    }
    if (permissionError instanceof Error && permissionError.message === "Permission denied") {
      return {
        response: templateJsonResponse({ error: "Keine Berechtigung für Vorlagen.", code: "ACCESS_DENIED" }, 403),
      };
    }
    throw permissionError;
  }

  return { supabase, user };
}

export async function parseAndValidateTemplatePayload(
  request: Request,
  routeLabel: string
): Promise<ParsedTemplatePayloadResult> {
  let rawBody: unknown;

  try {
    rawBody = await request.json();
  } catch (parseError) {
    console.error('%s JSON parse error:', routeLabel, parseError);
    return {
      response: templateJsonResponse(
        {
          error: "Ungültiges JSON-Format in der Anfrage.",
          code: "INVALID_JSON",
        },
        400
      ),
    };
  }

  if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
    return {
      response: templateJsonResponse(
        {
          error: "Ungültiges JSON-Format in der Anfrage.",
          code: "INVALID_JSON",
        },
        400
      ),
    };
  }

  const validation = validateTemplate(rawBody as Partial<TemplatePayload>);
  if (!validation.isValid) {
    return {
      response: templateJsonResponse(
        {
          error: "Validierungsfehler in den Eingabedaten.",
          code: "VALIDATION_ERROR",
          details: validation.errors.map((err) => err.message),
        },
        400
      ),
    };
  }

  return {
    data: sanitizeTemplateData(rawBody as TemplatePayload),
  };
}

export function mapTemplateDatabaseError(
  error: TemplateDatabaseError,
  {
    logContext,
    fallbackMessage,
    accessDeniedMessage = "Keine Berechtigung zum Zugriff auf diese Vorlage.",
  }: MapTemplateDatabaseErrorOptions
): NextResponse {
  console.error('%s:', logContext, error);

  switch (error.code) {
    case "PGRST116":
      return templateJsonResponse(
        {
          error: "Vorlage nicht gefunden oder keine Berechtigung.",
          code: "NOT_FOUND",
        },
        404
      );
    case "PGRST301":
      return templateJsonResponse(
        {
          error: accessDeniedMessage,
          code: "ACCESS_DENIED",
        },
        403
      );
    case "23505":
      return templateJsonResponse(
        {
          error: "Eine Vorlage mit diesem Namen existiert bereits.",
          code: "DUPLICATE_TITLE",
        },
        409
      );
    case "23514":
      return templateJsonResponse(
        {
          error: "Die Eingabedaten entsprechen nicht den Anforderungen.",
          code: "CONSTRAINT_VIOLATION",
        },
        400
      );
    case "23503":
      return templateJsonResponse(
        {
          error: "Die Vorlage kann nicht gelöscht werden, da sie noch verwendet wird.",
          code: "FOREIGN_KEY_CONSTRAINT",
        },
        409
      );
    default:
      return templateJsonResponse(
        {
          error: fallbackMessage,
          code: "DATABASE_ERROR",
          details: error.message,
        },
        500
      );
  }
}

export function handleUnexpectedTemplateError(
  error: unknown,
  routeLabel: string,
  message: string
): NextResponse {
  console.error('Server error %s:', routeLabel, error);
  return templateJsonResponse(
    {
      error: message,
      code: "INTERNAL_SERVER_ERROR",
    },
    500
  );
}
