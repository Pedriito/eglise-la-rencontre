import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActivityScope, loadActivity } from '@/lib/activity.server'

/** Contenu de la cloche « Activité », interrogé régulièrement par les pages ouvertes. */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Non connecté' }, { status: 401 })

  const admin = createAdminClient()
  const scope = await getActivityScope(admin, user.id)
  if (!scope) return Response.json({ error: 'Accès refusé' }, { status: 403 })

  try {
    const items = await loadActivity(admin, scope, user.id)
    return Response.json({ items }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[activite]', err)
    return Response.json({ error: 'Activité indisponible' }, { status: 500 })
  }
}
