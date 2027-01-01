import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { NO_CACHE_HEADERS } from "@/lib/constants/http";
import { apiPermissionErrorResponse } from "@/lib/api-permission-response";

// GET specific house by ID
export async function GET(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
    try {
        const { id } = await params;
        const { requireApiPermission, verifyEntityInScope } = await import("@/lib/api-permissions");
        await requireApiPermission('haeuser', 'ansehen');

        if (!(await verifyEntityInScope(id))) {
            return NextResponse.json({ error: 'Permission denied' }, { 
                status: 403,
                headers: NO_CACHE_HEADERS
            });
        }

        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase
            .from('Haeuser')
            .select('*')
            .eq('id', id)
            .single();

        if (error) {
            console.error('GET /api/haeuser/%s error:', id, error);
            if (error.code === 'PGRST116') {
                return NextResponse.json({ error: 'Haus nicht gefunden.' }, { 
                    status: 404,
                    headers: NO_CACHE_HEADERS
                });
            }
            return NextResponse.json({ error: 'Serverfehler bei Haeuser-Abfrage.' }, { 
                status: 500,
                headers: NO_CACHE_HEADERS
            });
        }

        return NextResponse.json(data, { 
            status: 200,
            headers: NO_CACHE_HEADERS
        });
    } catch (e) {
        console.error('Server error GET /api/haeuser/[id]:', e);
        return apiPermissionErrorResponse(e) ?? NextResponse.json({ error: 'Serverfehler bei Haeuser-Abfrage.' }, { 
            status: 500,
            headers: NO_CACHE_HEADERS
        });
    }
}

// PATCH to update house
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
    try {
        const { id } = await params;
        const { requireApiPermission, verifyEntityInScope } = await import("@/lib/api-permissions");
        await requireApiPermission('haeuser', 'bearbeiten');

        if (!(await verifyEntityInScope(id))) {
            return NextResponse.json({ error: 'Permission denied' }, { 
                status: 403,
                headers: NO_CACHE_HEADERS
            });
        }

        const body = await request.json();

        const supabase = await createSupabaseServerClient();
        const { data, error } = await supabase
            .from('Haeuser')
            .update(body)
            .eq('id', id)
            .select();

        if (error) {
            console.error('PATCH /api/haeuser/%s error:', id, error);
            return NextResponse.json({ error: error.message }, { 
                status: 400,
                headers: NO_CACHE_HEADERS
            });
        }

        if (!data || data.length === 0) {
            return NextResponse.json({ error: 'Haus nicht gefunden.' }, { 
                status: 404,
                headers: NO_CACHE_HEADERS
            });
        }

        return NextResponse.json(data[0], { 
            status: 200,
            headers: NO_CACHE_HEADERS
        });
    } catch (e) {
        console.error('Server error PATCH /api/haeuser/[id]:', e);
        const status = (e as Error).message === 'Permission denied' ? 403 : 500
        return NextResponse.json({ error: (e as Error).message || 'Serverfehler beim Aktualisieren des Hauses.' }, { 
            status,
            headers: NO_CACHE_HEADERS
        });
    }
}

// PUT to update house
export const PUT = PATCH;

// DELETE to remove house
export async function DELETE(
    _request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
    try {
        const { id } = await params;
        const { requireApiPermission, verifyEntityInScope } = await import("@/lib/api-permissions");
        await requireApiPermission('haeuser', 'loeschen');

        if (!(await verifyEntityInScope(id))) {
            return NextResponse.json({ error: 'Permission denied' }, { 
                status: 403,
                headers: NO_CACHE_HEADERS
            });
        }

        const supabase = await createSupabaseServerClient();
        const { error } = await supabase.rpc('soft_delete_record', {
            p_table_name: 'Haeuser',
            p_record_id: id,
        });

        if (error) {
            console.error('DELETE /api/haeuser/%s error:', id, error);
            return NextResponse.json({ error: error.message }, { 
                status: 500,
                headers: NO_CACHE_HEADERS
            });
        }

        return NextResponse.json({ message: 'Haus gelöscht' }, { 
            status: 200,
            headers: NO_CACHE_HEADERS
        });
    } catch (e) {
        console.error('Server error DELETE /api/haeuser/[id]:', e);
        const status = (e as Error).message === 'Permission denied' ? 403 : 500
        return NextResponse.json({ error: (e as Error).message || 'Serverfehler beim Löschen des Hauses.' }, { 
            status,
            headers: NO_CACHE_HEADERS
        });
    }
}
