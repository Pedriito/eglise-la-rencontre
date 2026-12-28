import { parisDaysUntil } from './timezone'

/** Une invitation restée sans réponse devient une alerte après ce délai… */
export const WAITING_AFTER_DAYS = 3
/** …ou dès que le service est dans moins de ce nombre de jours. */
export const URGENT_SERVICE_DAYS = 7
/** Des invitations d'un même service envoyées à moins de 10 min d'écart forment une seule ligne. */
const GROUP_WINDOW_MS = 10 * 60_000
const DAY_MS = 86_400_000

export type ActivityKind = 'invited' | 'confirmed' | 'declined' | 'waiting'

export type ActivityItem = {
  key: string
  kind: ActivityKind
  title: string
  detail: string
  /** Date de l'événement (pour « sans réponse » : date de l'invitation). */
  at: string
  planId: string
  unread: boolean
  /** Alerte « sans réponse » : affectation à relancer. */
  remindId?: string
  /** Refus dont le poste est toujours à repourvoir. */
  needsReplacement?: boolean
}

export type JournalRow = {
  id: string
  kind: 'invited' | 'confirmed' | 'declined'
  person_name: string
  position_name: string | null
  user_id: string | null
  assignment_id: string
  plan_id: string
  created_at: string
  plan: { title: string; service_date: string } | null
}

export type WaitingRow = {
  id: string
  person_name: string
  position_name: string | null
  user_id: string | null
  plan_id: string
  invitation_sent_at: string
  plan: { title: string; service_date: string }
}

const serviceDay = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'long' })

function describe(position: string | null, plan: { title: string; service_date: string } | null) {
  return [position, plan && `${plan.title}, ${serviceDay(plan.service_date)}`].filter(Boolean).join(' · ')
}

/** Met en forme le journal et les alertes : alertes d'abord, puis événements du plus récent au plus ancien. */
export function buildActivity({ journal, waiting, stillDeclined, readKeys, viewerId, now }: {
  /** Du plus récent au plus ancien. */
  journal: JournalRow[]
  waiting: WaitingRow[]
  /** Affectations encore déclinées aujourd'hui. */
  stillDeclined: Set<string>
  readKeys: Set<string>
  viewerId: string
  now: Date
}): ActivityItem[] {
  const alerts = waiting
    .filter(w => {
      const service = new Date(w.plan.service_date)
      if (service <= now) return false
      return now.getTime() - new Date(w.invitation_sent_at).getTime() >= WAITING_AFTER_DAYS * DAY_MS
        || parisDaysUntil(w.plan.service_date, now) < URGENT_SERVICE_DAYS
    })
    .sort((a, b) => a.plan.service_date.localeCompare(b.plan.service_date))
    .map((w): ActivityItem => {
      // La date d'envoi fait partie de la clé : après une relance, une nouvelle alerte sera non lue.
      const key = `w:${w.id}:${w.invitation_sent_at}`
      return {
        key, kind: 'waiting', title: `${w.person_name} n'a pas répondu`,
        detail: describe(w.position_name, w.plan), at: w.invitation_sent_at, planId: w.plan_id,
        unread: w.user_id !== viewerId && !readKeys.has(key), remindId: w.id,
      }
    })

  const events: ActivityItem[] = []
  const seenDecline = new Set<string>()
  const groups: { item: ActivityItem; names: Set<string>; oldest: number; plan: JournalRow['plan'] }[] = []

  for (const row of journal) {
    const key = `a:${row.id}`
    if (row.kind === 'invited') {
      const time = new Date(row.created_at).getTime()
      const group = groups.find(g => g.item.planId === row.plan_id && g.oldest - time <= GROUP_WINDOW_MS)
      if (group) {
        group.oldest = time
        group.names.add(row.person_name)
        if (group.names.size > 1) {
          group.item.title = `Invitations envoyées à ${group.names.size} bénévoles`
          group.item.detail = `${[...group.names].join(', ')} · ${describe(null, group.plan)}`
        }
        continue
      }
      // Un envoi vient de l'équipe elle-même : il figure dans l'historique sans compter comme « non lu ».
      const item: ActivityItem = {
        key, kind: 'invited', title: `Invitation envoyée à ${row.person_name}`,
        detail: describe(row.position_name, row.plan), at: row.created_at, planId: row.plan_id, unread: false,
      }
      groups.push({ item, names: new Set([row.person_name]), oldest: time, plan: row.plan })
      events.push(item)
      continue
    }

    const isLatestDecline = row.kind === 'declined' && !seenDecline.has(row.assignment_id)
    if (row.kind === 'declined') seenDecline.add(row.assignment_id)
    events.push({
      key, kind: row.kind,
      title: `${row.person_name} a ${row.kind === 'confirmed' ? 'confirmé' : 'décliné'}`,
      detail: describe(row.position_name, row.plan), at: row.created_at, planId: row.plan_id,
      unread: row.user_id !== viewerId && !readKeys.has(key),
      needsReplacement: isLatestDecline && stillDeclined.has(row.assignment_id)
        && !!row.plan && new Date(row.plan.service_date) > now,
    })
  }
  return [...alerts, ...events]
}

/** « à l'instant », « il y a 5 min », « il y a 2 h », puis l'heure. */
export function sinceLabel(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  if (parisDaysUntil(iso, now) === 0) return `il y a ${Math.floor(minutes / 60)} h`
  return new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
}

export function dayLabel(iso: string, now: Date): string {
  const days = parisDaysUntil(iso, now)
  if (days >= 0) return "Aujourd'hui"
  if (days === -1) return 'Hier'
  const label = new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' })
  return label[0].toUpperCase() + label.slice(1)
}
