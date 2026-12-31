import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { updateBillingAddress, getBillingAddress } from "@/app/user-billing-actions";
import { requireAuthenticatedUserForApi } from "@/lib/server/route-access";
import { z } from "zod";
import { NO_CACHE_HEADERS } from "@/lib/constants/http";
import { getStripeZugriff } from "@/lib/server/organisation-abo";


// Zod schema for request body validation with conditional validation
const setupBodySchema = z.object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    // An address replaces the stored one as a whole, so a partial one would delete data
    address: z.object({
        line1: z.string().trim().min(1).max(200),
        line2: z.string().trim().max(200).optional().nullable(),
        city: z.string().trim().min(1).max(100),
        postalCode: z.string().trim().min(1).max(20),
        country: z.string().trim().length(2).optional(),
    }).optional().nullable(),
    skipSetup: z.boolean().optional(),
}).superRefine((data, ctx) => {
    if (!data.skipSetup) {
        if (!data.firstName) {
            ctx.addIssue({
                code: "custom",
                path: ["firstName"],
                message: "First name is required when not skipping setup.",
            });
        }
        if (!data.lastName) {
            ctx.addIssue({
                code: "custom",
                path: ["lastName"],
                message: "Last name is required when not skipping setup.",
            });
        }
    }
});

/**
 * Stripe-Kunde der aktiven Organisation, nur für den Inhaber: nur er darf die Rechnungsadresse ändern.
 * Bei einem Fehler wie ohne Kunde, damit die Einrichtung nicht daran scheitert.
 */
async function inhaberKundenId(): Promise<string | null> {
    try {
        return (await getStripeZugriff("verwalten"))?.customerId ?? null;
    } catch (error) {
        console.error("Error fetching organisation subscription:", error);
        return null;
    }
}

/**
 * GET /api/user/setup
 * Returns the current setup status and pre-filled data for the setup wizard
 */
export async function GET() {
    const authResult = await requireAuthenticatedUserForApi()
    if (authResult instanceof NextResponse) {
        return authResult;
    }
    const { supabase, user } = authResult;

    try {
        // Get profile to check setup_completed status
        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("setup_completed")
            .eq("id", user.id)
            .single();

        if (profileError) {
            console.error("Error fetching profile:", profileError);
            return NextResponse.json(
                { error: "Failed to fetch profile" },
                { status: 500, headers: NO_CACHE_HEADERS }
            );
        }

        // Get user metadata for name
        const firstName = user.user_metadata?.first_name || "";
        const lastName = user.user_metadata?.last_name || "";

        // Get billing address from Stripe if customer exists
        let billingAddress = null;
        const stripeCustomerId = await inhaberKundenId();
        if (stripeCustomerId) {
            const addressResult = await getBillingAddress(stripeCustomerId);
            if (!('error' in addressResult)) {
                billingAddress = addressResult;
            }
        }

        return NextResponse.json(
            {
                setupCompleted: !!profile?.setup_completed,
                stripeCustomerId,
                firstName,
                lastName,
                billingAddress,
            },
            { headers: NO_CACHE_HEADERS }
        );
    } catch (error) {
        console.error("Error in GET /api/user/setup:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500, headers: NO_CACHE_HEADERS }
        );
    }
}

/**
 * POST /api/user/setup
 * Saves user setup data (name to auth, address to Stripe) and marks setup as complete
 */
export async function POST(request: NextRequest) {
    const authResult = await requireAuthenticatedUserForApi()
    if (authResult instanceof NextResponse) {
        return authResult;
    }
    const { supabase, user } = authResult;

    try {
        const body: unknown = await request.json().catch(() => null);

        // Validate request body with Zod (includes conditional firstName/lastName check)
        const parseResult = setupBodySchema.safeParse(body);
        if (!parseResult.success) {
            return NextResponse.json(
                { error: "Invalid request body", issues: parseResult.error.issues },
                { status: 400, headers: NO_CACHE_HEADERS }
            );
        }

        const { firstName, lastName, address, skipSetup } = parseResult.data;

        let addressSaved = true;

        // Only process user data if not skipping
        if (!skipSetup) {
            // 1. Update name in auth user_metadata
            const { error: authError } = await supabase.auth.updateUser({
                data: { first_name: firstName, last_name: lastName }
            });

            if (authError) {
                console.error("Error updating user metadata:", authError);
                return NextResponse.json(
                    { error: "Failed to update name" },
                    { status: 500, headers: NO_CACHE_HEADERS }
                );
            }

            // 2. Stripe customer of the organisation (owner only)
            const stripeCustomerId = address ? await inhaberKundenId() : null;

            // 3. Update billing address in Stripe if customer exists and address provided
            if (stripeCustomerId && address) {
                const fullName = `${firstName} ${lastName}`.trim();
                const addressResult = await updateBillingAddress(
                    stripeCustomerId,
                    {
                        name: fullName,
                        address: {
                            line1: address.line1,
                            line2: address.line2 || null,
                            city: address.city,
                            state: null,
                            postal_code: address.postalCode,
                            country: address.country || "DE",
                        },
                    }
                );

                if (!addressResult.success) {
                    console.error("Error updating billing address:", addressResult.error);
                    // Don't fail the entire request if billing address update fails, but let the wizard tell the user
                    addressSaved = false;
                }
            }
        }

        // 4. Mark setup as completed in profiles for both skip and success cases
        const { error: updateError } = await supabase
            .from("profiles")
            .update({ setup_completed: true })
            .eq("id", user.id);

        if (updateError) {
            console.error("Error updating setup_completed:", updateError);
            return NextResponse.json(
                { error: "Failed to update setup status" },
                { status: 500, headers: NO_CACHE_HEADERS }
            );
        }

        return NextResponse.json(
            { success: true, skipped: !!skipSetup, addressSaved },
            { headers: NO_CACHE_HEADERS }
        );
    } catch (error) {
        console.error("Error in POST /api/user/setup:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500, headers: NO_CACHE_HEADERS }
        );
    }
}
