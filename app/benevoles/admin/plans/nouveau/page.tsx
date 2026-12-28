import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { NouveauPlanForm } from '../NouveauPlanForm'
import { parisDay } from '@/lib/availability'
import { planTypeOf } from '@/lib/planDuplicates'

export default async function NouveauPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/benevoles/login')

  const { data: me } = await supabase.from('profiles').select('permission').eq('id', user.id).single()
  if (!['admin', 'editor', 'super_admin'].includes(me?.permission ?? '')) redirect('/benevoles/dashboard')

  // Services déjà planifiés (et ceux des deux derniers mois) : pour prévenir d'un doublon dès la
  // saisie. Le serveur revérifie à la création, y compris pour les dates plus anciennes.
  const since = new Date()
  since.setDate(since.getDate() - 60)
  const [{ data: teams }, { data: plans }] = await Promise.all([
    supabase.from('teams').select('id, name').order('name'),
    supabase.from('plans').select('service_date, plan_type').gte('service_date', since.toISOString()),
  ])
  const existing = (plans ?? []).map(p => ({ day: parisDay(p.service_date), planType: planTypeOf(p.plan_type) }))
  const params = await searchParams

  return <NouveauPlanForm teams={teams ?? []} existing={existing} error={params.error} />
}
