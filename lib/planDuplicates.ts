import type { SupabaseClient } from '@supabase/supabase-js'
import { parisDay } from '@/lib/availability'

/** Règle anti-doublon de la planification : pas deux services du MÊME TYPE le MÊME JOUR
 *  (jour calendaire en heure de Paris). Une répétition ou une réunion de prière reste possible
 *  le jour d'un culte. Partagée entre le serveur (qui fait foi) et les formulaires (qui
 *  préviennent avant même l'envoi). */

export type PlanSlot = { day: string; planType: string }

const ALREADY_PLANNED: Record<string, string> = {
  sunday_service: 'un culte est déjà planifié',
  prayer_meeting: 'une réunion de prière est déjà planifiée',
  rehearsal:      'une répétition est déjà planifiée',
}

/** Les anciens services sans type sont des cultes (valeur par défaut à la création). */
export const planTypeOf = (planType: string | null | undefined) => planType || 'sunday_service'

/** Jour "YYYY-MM-DD" d'une saisie `datetime-local` (déjà en heure de Paris). */
export const dayOfLocal = (local: string) => local.split('T')[0]

export function formatDay(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

/** Parmi `days`, ceux où un service du même type existe déjà (`taken`) et ceux demandés
 *  plusieurs fois dans la même saisie (`repeated`). */
export function findDuplicateDays(days: string[], planType: string, existing: PlanSlot[]) {
  const occupied = new Set(existing.filter(s => s.planType === planType).map(s => s.day))
  const unique = [...new Set(days)].sort()
  return {
    taken: unique.filter(d => occupied.has(d)),
    repeated: unique.filter(d => days.indexOf(d) !== days.lastIndexOf(d)),
  }
}

/** Message à afficher à l'utilisateur, ou `null` s'il n'y a aucun doublon. */
export function duplicateMessage(days: string[], planType: string, existing: PlanSlot[]): string | null {
  const { taken, repeated } = findDuplicateDays(days, planType, existing)
  const list = (d: string[]) => d.map(formatDay).join(', ')
  if (taken.length > 0) {
    const head = taken.length > 1 ? 'Ces dates sont déjà présentes' : 'Cette date est déjà présente'
    const what = ALREADY_PLANNED[planType] ?? 'un service est déjà planifié'
    return `${head} : ${what} le ${list(taken)}.`
  }
  if (repeated.length > 0) {
    return `Une même date est saisie plusieurs fois : ${list(repeated)}.`
  }
  return null
}

const DAY_MS = 86_400_000

/** Vérification serveur, à appeler avant toute création ou tout changement de jour.
 *  Échoue FERMÉ : si la lecture échoue, on ne crée rien. Renvoie le message d'erreur ou `null`. */
export async function checkPlanDuplicates(
  admin: SupabaseClient,
  { days, planType, excludeId }: { days: string[]; planType: string; excludeId?: string },
): Promise<string | null> {
  const sorted = [...days].sort()
  // Un jour de marge de chaque côté : le jour de Paris déborde du jour UTC.
  const from = new Date(Date.parse(`${sorted[0]}T00:00:00Z`) - DAY_MS).toISOString()
  const to = new Date(Date.parse(`${sorted[sorted.length - 1]}T00:00:00Z`) + 2 * DAY_MS).toISOString()

  const { data, error } = await admin
    .from('plans')
    .select('id, service_date, plan_type')
    .gte('service_date', from)
    .lt('service_date', to)
  if (error) return `Impossible de vérifier les dates existantes : ${error.message}`

  const existing = (data ?? [])
    .filter(p => p.id !== excludeId)
    .map(p => ({ day: parisDay(p.service_date), planType: planTypeOf(p.plan_type) }))
  return duplicateMessage(days, planType, existing)
}
