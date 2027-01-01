import { NextResponse } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { formatNumber } from "@/utils/format"
import { NO_CACHE_HEADERS } from "@/lib/constants/http"
import { parsePlz } from "@/lib/address"
import { apiPermissionErrorResponse } from "@/lib/api-permission-response"
import { mieteProQm } from "@/lib/objekte-auswertung"
import { pickCurrentTenantPerApartment } from "@/lib/tenant-access"
import { getTodayISOString, isTenantActive } from "@/utils/date-calculations"

export async function POST(request: Request) {
  try {
    const { requireApiPermission } = await import("@/lib/api-permissions")
    await requireApiPermission('haeuser', 'erstellen')

    const supabase = await createSupabaseServerClient()
    const { name, strasse, ort, plz } = await request.json()
    if (!name || !strasse || !ort) {
      return NextResponse.json({ error: "Alle Felder (Name, Straße, Ort) sind erforderlich." }, { 
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }
    const parsedPlz = parsePlz(plz)
    if ('error' in parsedPlz) {
      return NextResponse.json({ error: parsedPlz.error }, {
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }
    // Absent key leaves the stored PLZ untouched; an explicit null/'' clears it
    const plzValue = plz === undefined ? undefined : parsedPlz.value
    const { data, error } = await supabase.from('Haeuser').insert({ name, strasse, ort, plz: plzValue })
    if (error) {
      console.error("Supabase Insert Error:", error)
      return NextResponse.json({ error: error.message }, { 
        status: 500,
        headers: NO_CACHE_HEADERS
      })
    }
    return NextResponse.json(data, { 
      status: 201,
      headers: NO_CACHE_HEADERS
    })
  } catch (e) {
    console.error("POST /api/haeuser error:", e)
    const status = (e as Error).message === 'Permission denied' ? 403 : 500
    return NextResponse.json({ error: (e as Error).message || "Serverfehler beim Speichern des Hauses." }, { 
      status,
      headers: NO_CACHE_HEADERS
    })
  }
}

export async function GET() {
  try {
    // RLS trennt nur Organisationen: Häuser, Mieten und Leerstand nur mit haeuser:ansehen, wie auf /haeuser
    const { requireApiPermission } = await import("@/lib/api-permissions")
    await requireApiPermission('haeuser', 'ansehen')
    return await ladeHaeuser()
  } catch (e) {
    console.error("GET /api/haeuser error:", e)
    // 403 PERMISSION_DENIED (Recht fehlt) oder 503 PERMISSION_CHECK_FAILED (die Prüfung selbst ist gescheitert)
    return apiPermissionErrorResponse(e) ?? NextResponse.json({ error: "Serverfehler bei Haeuser-Abfrage." }, {
      status: 500,
      headers: NO_CACHE_HEADERS
    })
  }
}

async function ladeHaeuser() {
  const supabase = await createSupabaseServerClient()
  const { getAccessibleHaeuserIds } = await import("@/lib/object-scope")

  // Apply object scope filtering
  const accessibleIds = await getAccessibleHaeuserIds()
  let q = supabase.from('Haeuser').select("*")
  if (accessibleIds !== null) {
    q = q.in('id', accessibleIds)
  }
  const { data: houses, error: housesError } = await q
  
  if (housesError) throw housesError
  
  // Get apartments with their related houses
  let aptsQuery = supabase
    .from('Wohnungen')
    .select('id, name, groesse, miete, haus_id')
  if (accessibleIds !== null) {
    aptsQuery = aptsQuery.in('haus_id', accessibleIds)
  }
  const { data: apartments, error: aptsError } = await aptsQuery
  
  if (aptsError) throw aptsError
  
  // Get tenants to check apartment occupancy
  let tenantsQuery = supabase
    .from('Mieter')
    .select('id, wohnung_id, auszug')
  if (accessibleIds !== null && apartments) {
    const accessibleWohnungIds = apartments.map((a: any) => a.id)
    tenantsQuery = tenantsQuery.in('wohnung_id', accessibleWohnungIds)
  }
  const { data: tenants, error: tenantsError } = await tenantsQuery
  
  if (tenantsError) throw tenantsError

  const todayStr = getTodayISOString()
  // Nach einem Mieterwechsel hat die Wohnung mehrere Mieter: es zählt der aktuelle, nicht der erste
  const currentTenants = pickCurrentTenantPerApartment(tenants || [], todayStr)

  // Calculate statistics for each house
  const enrichedHouses = houses.map(house => {
    // Filter apartments for this house
    const houseApartments = (apartments || []).filter(apt => apt.haus_id === house.id)
    
    // Calculate stats if there are apartments
    if (houseApartments.length > 0) {
      const totalRent = houseApartments.reduce((sum, apt) => sum + (apt.miete || 0), 0)
      const totalSize = houseApartments.reduce((sum, apt) => sum + (apt.groesse || 0), 0)
      // Dieselben Regeln wie lib/server/haeuser-liste: die Tabelle ersetzt deren Zahlen nach dem Neuladen durch diese
      const pricePerSqm = mieteProQm(houseApartments.map(apt => ({ groesse: apt.groesse || 0, miete: apt.miete || 0 }))) ?? 0
      const freeApartments = houseApartments.filter(apt => {
        const tenant = currentTenants.get(apt.id)
        return !tenant || !isTenantActive(tenant.auszug, todayStr)
      }).length
      
      return {
        ...house,
        rent: formatNumber(totalRent),
        size: formatNumber(totalSize),
        pricePerSqm: formatNumber(pricePerSqm),
        totalApartments: houseApartments.length,
        freeApartments: freeApartments
      }
    }
    
    // Return house without stats if no apartments
    return house
  })
  
  return NextResponse.json(enrichedHouses, { 
    status: 200,
    headers: NO_CACHE_HEADERS
  })
}

export async function DELETE(request: Request) {
  try {
    const { requireApiPermission, verifyEntityInScope } = await import("@/lib/api-permissions")
    await requireApiPermission('haeuser', 'loeschen')

    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json({ error: "Haus-ID ist erforderlich." }, { 
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }

    if (!(await verifyEntityInScope(id))) {
      return NextResponse.json({ error: "Permission denied" }, { 
        status: 403,
        headers: NO_CACHE_HEADERS
      })
    }

    const { error } = await supabase.rpc('soft_delete_record', {
      p_table_name: 'Haeuser',
      p_record_id: id,
    })

    if (error) {
      console.error("Supabase Delete Error:", error)
      return NextResponse.json({ error: error.message }, { 
        status: 500,
        headers: NO_CACHE_HEADERS
      })
    }

    return NextResponse.json({ message: "Haus erfolgreich gelöscht." }, { 
      status: 200,
      headers: NO_CACHE_HEADERS
    })
  } catch (e) {
    console.error("DELETE /api/haeuser error:", e)
    const status = (e as Error).message === 'Permission denied' ? 403 : 500
    return NextResponse.json({ error: (e as Error).message || "Serverfehler beim Löschen des Hauses." }, { 
      status,
      headers: NO_CACHE_HEADERS
    })
  }
}

export async function PUT(request: Request) {
  try {
    const { requireApiPermission, verifyEntityInScope } = await import("@/lib/api-permissions")
    await requireApiPermission('haeuser', 'bearbeiten')

    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")
    const { name, strasse, ort, plz } = await request.json()

    if (!id) {
      return NextResponse.json({ error: "Haus-ID ist erforderlich." }, { 
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }
    if (!name || !strasse || !ort) {
      return NextResponse.json({ error: "Alle Felder (Name, Straße, Ort) sind erforderlich." }, { 
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }
    const parsedPlz = parsePlz(plz)
    if ('error' in parsedPlz) {
      return NextResponse.json({ error: parsedPlz.error }, {
        status: 400,
        headers: NO_CACHE_HEADERS
      })
    }
    // Absent key leaves the stored PLZ untouched; an explicit null/'' clears it
    const plzValue = plz === undefined ? undefined : parsedPlz.value

    if (!(await verifyEntityInScope(id))) {
      return NextResponse.json({ error: "Permission denied" }, { 
        status: 403,
        headers: NO_CACHE_HEADERS
      })
    }

    const { data, error } = await supabase
      .from('Haeuser')
      .update({ name, strasse, ort, plz: plzValue })
      .match({ id })
      .select() // Select the updated row to return it

    if (error) {
      console.error("Supabase Update Error:", error)
      return NextResponse.json({ error: error.message }, { 
        status: 500,
        headers: NO_CACHE_HEADERS
      })
    }

    if (!data || data.length === 0) {
        return NextResponse.json({ error: "Haus nicht gefunden oder Update fehlgeschlagen." }, { 
          status: 404,
          headers: NO_CACHE_HEADERS
        })
    }

    return NextResponse.json(data[0], { 
      status: 200,
      headers: NO_CACHE_HEADERS
    })
  } catch (e) {
    console.error("PUT /api/haeuser error:", e)
    const status = (e as Error).message === 'Permission denied' ? 403 : 500
    return NextResponse.json({ error: (e as Error).message || "Serverfehler beim Aktualisieren des Hauses." }, { 
      status,
      headers: NO_CACHE_HEADERS
    })
  }
}
