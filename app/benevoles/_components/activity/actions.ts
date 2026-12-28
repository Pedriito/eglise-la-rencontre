'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActivityScope } from '@/lib/activity.server'
import { deliverInvitation } from '@/app/benevoles/admin/plans/deliverInvitation'

type Result = { ok: boolean; error?: string }

const ITEM_KEY = /^(a:[0-9a-f-]{36}|w:[0-9a-f-]{36}:[0-9T:.+Z-]{10,40})$/i

async function requireScope() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const admin = createAdminClient()
  const scope = await getActivityScope(admin, user.id)
  return scope && { admin, scope, userId: user.id }
}

export async function markActivityRead(keys: string[]): Promise<Result> {
  const access = await requireScope()
  if (!access) return { ok: false, error: 'Accès refusé' }
  const valid = [...new Set(keys)].filter(k => typeof k === 'string' && ITEM_KEY.test(k)).slice(0, 200)
  if (valid.length === 0) return { ok: true }
  const { error } = await access.admin.from('plan_activity_reads')
    .upsert(valid.map(item_key => ({ user_id: access.userId, item_key })), { onConflict: 'user_id,item_key', ignoreDuplicates: true })
  return error ? { ok: false, error: error.message } : { ok: true }
}

/** Renvoie l'invitation d'une personne qui n'a pas répondu. */
export async function remindAssignment(assignmentId: string): Promise<Result> {
  const access = await requireScope()
  if (!access) return { ok: false, error: 'Accès refusé' }
  const { admin, scope } = access

  const { data } = await admin.from('plan_assignments')
    .select('status, team_id, plans(church_id, service_date), positions(team_id)')
    .eq('id', assignmentId).single()
  const plan = data?.plans as unknown as { church_id: string; service_date: string } | null
  const position = data?.positions as unknown as { team_id: string } | null
  const teamId = data?.team_id ?? position?.team_id ?? null

  if (!data || !plan || plan.church_id !== scope.churchId || (scope.teamIds && !scope.teamIds.includes(teamId ?? ''))) {
    return { ok: false, error: 'Affectation introuvable.' }
  }
  if (data.status !== 'pending') return { ok: false, error: 'Cette personne vient de répondre.' }
  if (new Date(plan.service_date) <= new Date()) return { ok: false, error: 'Ce service est déjà passé.' }

  const sent = await deliverInvitation(admin, assignmentId)
  return sent.ok ? { ok: true } : { ok: false, error: "L'e-mail n'a pas pu partir. Réessaie dans un instant." }
}
