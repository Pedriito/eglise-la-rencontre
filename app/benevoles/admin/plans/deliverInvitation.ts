import type { createAdminClient } from '@/lib/supabase/admin'
import { sendExternalGuestInvitationEmail, sendPlanAssignmentEmail } from '@/lib/email'
import { sendPushToUser } from '@/lib/pushNotifications'

const INVITE_EXT_ID = '00000000-0000-0000-0000-000000000001'

/** Envoie (ou renvoie) l'invitation d'une affectation et note la date d'envoi. L'appelant a déjà
 *  vérifié les droits. */
export async function deliverInvitation(
  admin: ReturnType<typeof createAdminClient>,
  assignmentId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: a, error } = await admin
    .from('plan_assignments')
    .select('id, user_id, team_id, external_name, external_email, plans(title, service_date), positions(name), teams(name)')
    .eq('id', assignmentId)
    .single()
  if (error || !a) return { ok: false, error: 'Affectation introuvable' }

  const plan = a.plans as unknown as { title: string; service_date: string } | null
  const position = a.positions as unknown as { name: string } | null
  const team = a.teams as unknown as { name: string } | null
  if (!plan) return { ok: false, error: 'Données manquantes' }

  const details = {
    planTitle: plan.title,
    serviceDate: plan.service_date,
    positionName: position?.name ?? null,
    teamName: team?.name ?? null,
    assignmentId,
  }
  const isExternal = a.user_id === INVITE_EXT_ID

  try {
    if (isExternal) {
      if (!a.external_email) return { ok: false, error: 'E-mail de l’invité manquant' }
      await sendExternalGuestInvitationEmail({ to: a.external_email, guestName: a.external_name ?? 'Invité', ...details })
    } else {
      const [{ data: profile }, { data: authData }] = await Promise.all([
        admin.from('profiles').select('first_name').eq('id', a.user_id).single(),
        admin.auth.admin.getUserById(a.user_id),
      ])
      const email = authData?.user?.email
      if (!email || !profile) {
        console.error('[deliverInvitation] données manquantes', { assignmentId, email: !!email, profile: !!profile })
        return { ok: false, error: 'Données manquantes' }
      }
      await sendPlanAssignmentEmail({ to: email, firstName: profile.first_name, ...details })
    }
    await admin.from('plan_assignments').update({ invitation_sent_at: new Date().toISOString() }).eq('id', assignmentId)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur envoi email'
    console.error('[deliverInvitation] envoi échoué :', message, { assignmentId })
    return { ok: false, error: message }
  }

  if (!isExternal) {
    // Notification push en complément de l'e-mail (non bloquante).
    const date = new Date(plan.service_date).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' })
    sendPushToUser(a.user_id, {
      title: `📅 ${plan.title}`,
      body: `Tu es planifié(e) le ${date}${team?.name ? ` · ${team.name}` : ''}`,
      url: '/benevoles/dashboard',
      tag: `assignment-${assignmentId}`,
    }).catch(() => {})
  }
  return { ok: true }
}
