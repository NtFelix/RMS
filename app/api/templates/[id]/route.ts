import {
  handleUnexpectedTemplateError,
  mapTemplateDatabaseError,
  parseAndValidateTemplatePayload,
  requireAuthenticatedTemplateClient,
  templateJsonResponse,
  validateTemplateId,
} from "../_helpers";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;

    const invalidIdResponse = validateTemplateId(resolvedParams.id);
    if (invalidIdResponse) return invalidIdResponse;

    const auth = await requireAuthenticatedTemplateClient("GET /api/templates/[id]", "ansehen");
    if (auth.response) return auth.response;

    const { data, error } = await auth.supabase
      .from("Vorlagen")
      .select("*")
      .eq("id", resolvedParams.id)
      .single();

    if (error) {
      return mapTemplateDatabaseError(error, {
        logContext: "GET /api/templates/[id] database error",
        fallbackMessage: "Datenbankfehler beim Laden der Vorlage.",
      });
    }

    return templateJsonResponse(data, 200);
  } catch (e) {
    return handleUnexpectedTemplateError(
      e,
      "GET /api/templates/[id]",
      "Unerwarteter Serverfehler beim Laden der Vorlage."
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;

    const invalidIdResponse = validateTemplateId(resolvedParams.id);
    if (invalidIdResponse) return invalidIdResponse;

    const auth = await requireAuthenticatedTemplateClient("PUT /api/templates/[id]", "bearbeiten");
    if (auth.response) return auth.response;

    const payload = await parseAndValidateTemplatePayload(request, "PUT /api/templates/[id]");
    if (payload.response) return payload.response;

    const updateData = {
      ...payload.data,
      aktualisiert_am: new Date().toISOString(),
    };

    const { data, error } = await auth.supabase
      .from("Vorlagen")
      .update(updateData)
      .eq("id", resolvedParams.id)
      .select()
      .single();

    if (error) {
      return mapTemplateDatabaseError(error, {
        logContext: "PUT /api/templates/[id] database error",
        fallbackMessage: "Datenbankfehler beim Aktualisieren der Vorlage.",
      });
    }

    return templateJsonResponse(data, 200);
  } catch (e) {
    return handleUnexpectedTemplateError(
      e,
      "PUT /api/templates/[id]",
      "Unerwarteter Serverfehler beim Aktualisieren der Vorlage."
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;

    const invalidIdResponse = validateTemplateId(resolvedParams.id);
    if (invalidIdResponse) return invalidIdResponse;

    const auth = await requireAuthenticatedTemplateClient("DELETE /api/templates/[id]", "loeschen");
    if (auth.response) return auth.response;

    // First check if template exists and belongs to user
    const { data: existingTemplate, error: checkError } = await auth.supabase
      .from("Vorlagen")
      .select("id, titel")
      .eq("id", resolvedParams.id)
      .single();

    if (checkError) {
      return mapTemplateDatabaseError(checkError, {
        logContext: "DELETE /api/templates/[id] check error",
        fallbackMessage: "Fehler beim Überprüfen der Vorlage.",
      });
    }

    // Perform the deletion
    const { error } = await auth.supabase.rpc("soft_delete_record", {
      p_table_name: "Vorlagen",
      p_record_id: resolvedParams.id,
    });

    if (error) {
      return mapTemplateDatabaseError(error, {
        logContext: "DELETE /api/templates/[id] database error",
        fallbackMessage: "Datenbankfehler beim Löschen der Vorlage.",
      });
    }

    console.log(`Template deleted successfully: ${existingTemplate.titel} (${resolvedParams.id})`);

    return templateJsonResponse(
      {
        message: "Vorlage erfolgreich gelöscht.",
        deletedTemplate: {
          id: resolvedParams.id,
          titel: existingTemplate.titel,
        },
      },
      200
    );
  } catch (e) {
    return handleUnexpectedTemplateError(
      e,
      "DELETE /api/templates/[id]",
      "Unerwarteter Serverfehler beim Löschen der Vorlage."
    );
  }
}