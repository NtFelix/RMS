import {
  handleUnexpectedTemplateError,
  mapTemplateDatabaseError,
  parseAndValidateTemplatePayload,
  requireAuthenticatedTemplateClient,
  templateJsonResponse,
} from "./_helpers";

export async function GET() {
  try {
    const auth = await requireAuthenticatedTemplateClient("GET /api/templates", "ansehen");
    if (auth.response) return auth.response;

    const { data, error } = await auth.supabase
      .from("Vorlagen")
      .select("*")
      .order("aktualisiert_am", { ascending: false });

    if (error) {
      return mapTemplateDatabaseError(error, {
        logContext: "GET /api/templates database error",
        fallbackMessage: "Datenbankfehler beim Laden der Vorlagen.",
        accessDeniedMessage: "Keine Berechtigung zum Zugriff auf die Vorlagen.",
      });
    }

    return templateJsonResponse(data || [], 200);
  } catch (e) {
    return handleUnexpectedTemplateError(
      e,
      "GET /api/templates",
      "Unerwarteter Serverfehler beim Laden der Vorlagen."
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedTemplateClient("POST /api/templates", "erstellen");
    if (auth.response) return auth.response;

    const payload = await parseAndValidateTemplatePayload(request, "POST /api/templates");
    if (payload.response) return payload.response;

    const { data, error } = await auth.supabase
      .from("Vorlagen")
      .insert(payload.data)
      .select()
      .single();

    if (error) {
      return mapTemplateDatabaseError(error, {
        logContext: "POST /api/templates database error",
        fallbackMessage: "Datenbankfehler beim Erstellen der Vorlage.",
        accessDeniedMessage: "Keine Berechtigung zum Erstellen der Vorlage.",
      });
    }

    return templateJsonResponse(data, 201);
  } catch (e) {
    return handleUnexpectedTemplateError(
      e,
      "POST /api/templates",
      "Unerwarteter Serverfehler beim Erstellen der Vorlage."
    );
  }
}