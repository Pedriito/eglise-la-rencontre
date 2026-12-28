import { describe, it, expect } from 'vitest'
import { checkPlanDuplicates, duplicateMessage, findDuplicateDays, type PlanSlot } from './planDuplicates'
import { ok, makeFakeSupabase } from '@/test/helpers/fakeSupabase'

const existing: PlanSlot[] = [{ day: '2026-11-08', planType: 'sunday_service' }]
const run = (rows: unknown[], options: Parameters<typeof checkPlanDuplicates>[1]) =>
  checkPlanDuplicates(makeFakeSupabase({ plans: [ok(rows)] }) as never, options)

describe('duplicateMessage', () => {
  it('signale un service du même type le même jour', () => {
    expect(duplicateMessage(['2026-11-08'], 'sunday_service', existing))
      .toBe('Cette date est déjà présente : un culte est déjà planifié le dimanche 8 novembre 2026.')
  })

  it('laisse passer un autre type le même jour, ou le même type un autre jour', () => {
    expect(duplicateMessage(['2026-11-08'], 'rehearsal', existing)).toBeNull()
    expect(duplicateMessage(['2026-11-08'], 'prayer_meeting', existing)).toBeNull()
    expect(duplicateMessage(['2026-11-15'], 'sunday_service', existing)).toBeNull()
  })

  it('accorde le message selon le type et liste toutes les dates prises', () => {
    const rehearsals = [{ day: '2026-11-07', planType: 'rehearsal' }, { day: '2026-11-14', planType: 'rehearsal' }]
    expect(duplicateMessage(['2026-11-14', '2026-11-07'], 'rehearsal', rehearsals))
      .toBe('Ces dates sont déjà présentes : une répétition est déjà planifiée le samedi 7 novembre 2026, samedi 14 novembre 2026.')
  })

  it('refuse le même jour saisi deux fois dans une série', () => {
    expect(findDuplicateDays(['2026-12-06', '2026-12-06'], 'sunday_service', []).repeated).toEqual(['2026-12-06'])
    expect(duplicateMessage(['2026-12-06', '2026-12-06'], 'sunday_service', [])).toContain('saisie plusieurs fois')
  })
})

describe('checkPlanDuplicates', () => {
  const culte = (service_date: string, extra = {}) => ({ id: 'p1', service_date, plan_type: 'sunday_service', ...extra })
  const options = { days: ['2026-11-08'], planType: 'sunday_service' }

  it('raisonne en heure de Paris : 23 h 30 UTC la veille est déjà le 8', async () => {
    expect(await run([culte('2026-11-07T23:30:00.000Z')], options)).toContain('déjà présente')
  })

  it('ne confond pas le 8 au soir UTC (déjà le 9 à Paris)', async () => {
    expect(await run([culte('2026-11-08T23:30:00.000Z')], options)).toBeNull()
  })

  it('traite un ancien service sans type comme un culte', async () => {
    expect(await run([culte('2026-11-08T09:00:00.000Z', { plan_type: null })], options)).toContain('déjà présente')
  })

  it('ignore le service en cours de déplacement', async () => {
    expect(await run([culte('2026-11-08T09:00:00.000Z')], { ...options, excludeId: 'p1' })).toBeNull()
  })

  it('échoue fermé si la lecture des services échoue', async () => {
    const fake = makeFakeSupabase({ plans: [{ data: null, error: { message: 'connection reset' } }] })
    expect(await checkPlanDuplicates(fake as never, options)).toContain('connection reset')
  })
})
