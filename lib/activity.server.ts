import type { createAdminClient } from './supabase/admin'
import { buildActivity, type ActivityItem, type JournalRow, type WaitingRow } from './activity'

type Admin = ReturnType<typeof createAdminClient>
/** `teamIds: null` = toutes les équipes de l'église (admin). */
export type ActivityScope = { churchId: string; teamIds: string[] | null }

const JOURNAL_LIMIT = 80
const JOURNAL_DAYS = 60

/** Ce qu'une personne a le droit de voir : un admin son église, un éditeur les équipes dont il est
 *  responsable, les autres rien (null). */
export async function getActivityScope(admin: Admin, userId: string): Promise<ActivityScope | null> {
  const { data: profile } = await admin.from('profiles').select('permission, church_id').eq('id', userId).single()
  if (!profile?.church_id) return null
  if (['admin', 'super_admin'].includes(profile.permission)) return { churchId: profile.church_id, teamIds: null }
  if (profile.permission !== 'editor') return null
  const { data: led } = await admin.from('team_members').select('team_id').eq('user_id', userId).eq('role', 'leader')
  const teamIds = (led ?? []).map(t => t.team_id as string)
  return teamIds.length ? { churchId: profile.church_id, teamIds } : null
}

type AssignmentRow = {
  id: string; user_id: string; plan_id: string; team_id: string | null
  invitation_sent_at: string; external_name: string | null
  plans: { title: string; service_date: string }
  positions: { name: string; team_id: string } | null
  profiles: { first_name: string; last_name: string } | null
}

export async function loadActivity(admin: Admin, scope: ActivityScope, userId: string, now = new Date()): Promise<ActivityItem[]> {
  const since = new Date(now.getTime() - JOURNAL_DAYS * 86_400_000).toISOString()
  let journalQuery = admin
    .from('plan_activity')
    .select('id, kind, person_name, position_name, user_id, assignment_id, plan_id, created_at, plan:plans(title, service_date)')
    .eq('church_id', scope.churchId)
    .gte('created_at', since)
  if (scope.teamIds) journalQuery = journalQuery.in('team_id', scope.teamIds)

  const [journalResult, waitingResult] = await Promise.all([
    journalQuery.order('created_at', { ascending: false }).limit(JOURNAL_LIMIT),
    admin
      .from('plan_assignments')
      .select('id, user_id, plan_id, team_id, invitation_sent_at, external_name, plans!inner(title, service_date, church_id), positions(name, team_id), profiles(first_name, last_name)')
      .eq('status', 'pending')
      .not('invitation_sent_at', 'is', null)
      .eq('plans.church_id', scope.churchId)
      .gte('plans.service_date', now.toISOString()),
  ])
  if (journalResult.error) throw new Error(journalResult.error.message)
  if (waitingResult.error) throw new Error(waitingResult.error.message)

  const journal = (journalResult.data ?? []) as unknown as JournalRow[]
  const waiting = ((waitingResult.data ?? []) as unknown as AssignmentRow[])
    .filter(a => !scope.teamIds || scope.teamIds.includes(a.team_id ?? a.positions?.team_id ?? ''))
    .map((a): WaitingRow => ({
      id: a.id, user_id: a.user_id, plan_id: a.plan_id, invitation_sent_at: a.invitation_sent_at,
      person_name: a.external_name?.trim() || `${a.profiles?.first_name ?? ''} ${a.profiles?.last_name ?? ''}`.trim() || 'Un·e bénévole',
      position_name: a.positions?.name ?? null,
      plan: a.plans,
    }))

  const declinedIds = [...new Set(journal.filter(r => r.kind === 'declined').map(r => r.assignment_id))]
  const [{ data: declined }, { data: reads }] = await Promise.all([
    declinedIds.length
      ? admin.from('plan_assignments').select('id').in('id', declinedIds).eq('status', 'declined')
      : Promise.resolve({ data: [] as { id: string }[] }),
    admin.from('plan_activity_reads').select('item_key').eq('user_id', userId)
      .order('read_at', { ascending: false }).limit(1000),
  ])

  return buildActivity({
    journal, waiting, viewerId: userId, now,
    stillDeclined: new Set((declined ?? []).map(d => d.id as string)),
    readKeys: new Set((reads ?? []).map(r => r.item_key as string)),
  })
}
