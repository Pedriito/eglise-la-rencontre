import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ok, makeFakeSupabase } from '@/test/helpers/fakeSupabase'

const redirectMock = vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`) })
const createClientMock = vi.fn()
const createAdminClientMock = vi.fn()

vi.mock('next/navigation', () => ({ redirect: redirectMock }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ createClient: createClientMock }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: createAdminClientMock }))
vi.mock('@/lib/email', () => ({
  sendPlanAssignmentEmail: vi.fn(), sendCancellationNotificationEmail: vi.fn(), sendExternalGuestInvitationEmail: vi.fn(),
}))
vi.mock('@/lib/pushNotifications', () => ({ sendPushToUser: vi.fn(), sendPushToUsers: vi.fn() }))

const { createPlanUnified, duplicatePlanToDate, copyPlan, movePlan } = await import('./actions')

beforeEach(() => {
  vi.clearAllMocks()
  createClientMock.mockResolvedValue({
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'admin-1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { permission: 'admin' } }) }) }) }),
  })
})

const CULTE_DU_8 = { id: 'deja-la', service_date: '2026-11-08T09:00:00.000Z', plan_type: 'sunday_service' }

function useAdmin(...plans: ReturnType<typeof ok>[]) {
  const fake = makeFakeSupabase({ plans })
  createAdminClientMock.mockReturnValue(fake)
  return fake
}

function form(fields: Record<string, string | string[]>) {
  const fd = new FormData()
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) fd.append(key, v)
  return fd
}

describe('création d’un service à une date déjà présente', () => {
  const single = { date_mode: 'single', title: 'Culte', plan_type: 'sunday_service', service_date: '2026-11-08T11:00' }

  it('une date : prévient et n’insère rien', async () => {
    const fake = useAdmin(ok([CULTE_DU_8]))
    expect(await createPlanUnified(form(single))).toEqual({ error: expect.stringContaining('déjà présente') })
    expect(fake.calls).toEqual(['plans']) // la lecture seule : aucune insertion
  })

  it('une date libre : crée et redirige', async () => {
    useAdmin(ok([CULTE_DU_8]), ok({ id: 'nouveau' }))
    await expect(createPlanUnified(form({ ...single, service_date: '2026-11-15T11:00' })))
      .rejects.toThrow('REDIRECT:/benevoles/admin/plans/nouveau')
  })

  it('plusieurs dates dont une prise : n’en crée aucune', async () => {
    const fake = useAdmin(ok([CULTE_DU_8]))
    const result = await createPlanUnified(form({
      date_mode: 'multi', title: 'Culte', plan_type: 'sunday_service',
      service_dates: ['2026-11-01T11:00', '2026-11-08T11:00', '2026-11-15T11:00'],
    }))
    expect(result).toEqual({ error: expect.stringContaining('8 novembre 2026') })
    expect(fake.calls).toEqual(['plans'])
  })

  it('« Planifier une autre date » : prévient et n’insère rien', async () => {
    const fake = useAdmin(ok({ title: 'Culte', plan_type: 'sunday_service' }), ok([CULTE_DU_8]))
    const result = await duplicatePlanToDate(form({ from_plan_id: 'source', service_date: '2026-11-08T11:00' }))
    expect(result).toEqual({ error: expect.stringContaining('déjà présente') })
    expect(fake.calls).toEqual(['plans', 'plans'])
  })

  it('copie dans le calendrier : refusée', async () => {
    const fake = useAdmin(ok({ title: 'Culte', plan_type: 'sunday_service' }), ok([CULTE_DU_8]))
    expect(await copyPlan('source', '2026-11-08T11:00')).toEqual({ ok: false, error: expect.stringContaining('déjà présente') })
    expect(fake.calls).toEqual(['plans', 'plans'])
  })

  it('déplacement vers un jour déjà pris : refusé', async () => {
    const fake = useAdmin(ok({ service_date: '2026-11-01T09:00:00.000Z', plan_type: 'sunday_service' }), ok([CULTE_DU_8]))
    expect(await movePlan('source', '2026-11-08T11:00')).toEqual({ ok: false, error: expect.stringContaining('déjà présente') })
    expect(fake.calls).toEqual(['plans', 'plans'])
  })
})

describe('copie d’un service (Ctrl + glisser)', () => {
  it.each([[['t1', 't2']], [null]])('conserve les équipes choisies (%j)', async (team_ids) => {
    const fake = useAdmin(ok({ title: 'Culte', plan_type: 'sunday_service', team_id: 't1', team_ids }), ok([]), ok(null))
    const inserted: unknown[] = []
    const from = fake.from
    fake.from = (table: string) => {
      const builder = from(table)
      builder.insert = (row: unknown) => { inserted.push(row); return builder }
      return builder
    }

    expect(await copyPlan('source', '2026-11-15T11:00')).toEqual({ ok: true })
    expect(inserted).toEqual([expect.objectContaining({ team_ids })])
  })
})
