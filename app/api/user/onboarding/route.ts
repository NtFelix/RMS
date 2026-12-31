import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { NO_CACHE_HEADERS } from "@/lib/constants/http";
import { loadOnboardingProgress } from "@/lib/server/onboarding-progress";
import { requireAuthenticatedUserForApi } from "@/lib/server/route-access";

const bodySchema = z.object({ completed: z.boolean() });

const failed = (message: string) => NextResponse.json({ error: message }, { status: 500, headers: NO_CACHE_HEADERS });

/**
 * POST /api/user/onboarding
 * Remembers whether the onboarding is over (`true`) or was started again in the settings (`false`)
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAuthenticatedUserForApi();
  if (authResult instanceof NextResponse) return authResult;
  const { supabase, user } = authResult;

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400, headers: NO_CACHE_HEADERS });
  }

  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_completed: body.data.completed })
    .eq("id", user.id);
  if (error) {
    console.error("Error updating onboarding status:", error);
    return failed("Failed to update onboarding status");
  }
  return NextResponse.json({ success: true }, { headers: NO_CACHE_HEADERS });
}

/**
 * GET /api/user/onboarding
 * Whether the onboarding is over and, if not, how far the user is. `?progress=always` loads the progress in any case
 * (restart in the settings); without it the many users who are done cost only one query.
 */
export async function GET(request: NextRequest) {
  const authResult = await requireAuthenticatedUserForApi();
  if (authResult instanceof NextResponse) return authResult;
  const { supabase, user } = authResult;

  const { data, error } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", user.id)
    .single();
  if (error) {
    console.error("Error fetching onboarding status:", error);
    return failed("Failed to fetch onboarding status");
  }

  const completed = Boolean(data?.onboarding_completed);
  const always = new URL(request.url).searchParams.get("progress") === "always";
  try {
    const progress = completed && !always ? null : await loadOnboardingProgress(supabase);
    return NextResponse.json({ completed, progress }, { headers: NO_CACHE_HEADERS });
  } catch (progressError) {
    console.error("Error loading onboarding progress:", progressError);
    return failed("Failed to load onboarding progress");
  }
}
