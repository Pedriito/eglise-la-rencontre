// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { buildActivity, dayLabel, sinceLabel, type JournalRow, type WaitingRow } from './activity'

const now = new Date('2026-12-28T16:00:00Z')
const plan = { title: 'Culte', service_date: '2027-01-10T09:00:00Z' }
const row = (id: string, over: Partial<JournalRow> = {}): JournalRow => ({
  id, kind: 'confirmed', person_name: 'Marie D.', position_name: 'Chant', user_id: 'u1',
  assignment_id: `as-${id}`, plan_id: 'p1', created_at: '2026-12-28T15:55:00Z', plan, ...over,
})
const wait = (over: Partial<WaitingRow> = {}): WaitingRow => ({
  id: 'w1', person_name: 'Sara M.', position_name: 'Basse', user_id: 'u2', plan_id: 'p1',
  invitation_sent_at: '2026-12-25T10:00:00Z', plan, ...over,
})
const build = (over: Partial<Parameters<typeof buildActivity>[0]> = {}) =>
  buildActivity({ journal: [], waiting: [], stillDeclined: new Set(), readKeys: new Set(), viewerId: 'moi', now, ...over })

describe('buildActivity', () => {
  it('regroupe les invitations envoyées à la suite, sans les compter comme non lues', () => {
    const items = build({ journal: [
      row('3', { kind: 'invited', person_name: 'Ana', created_at: '2026-12-28T10:12:00Z' }),
      row('2', { kind: 'invited', person_name: 'Bob', created_at: '2026-12-28T10:11:00Z' }),
      row('1', { kind: 'invited', person_name: 'Cléo', created_at: '2026-12-28T08:00:00Z' }),
    ] })
    expect(items.map(i => i.title)).toEqual(['Invitations envoyées à 2 bénévoles', 'Invitation envoyée à Cléo'])
    expect(items.every(i => !i.unread)).toBe(true)
  })

  it('ne regroupe pas deux services différents', () => {
    expect(build({ journal: [row('2', { kind: 'invited' }), row('1', { kind: 'invited', plan_id: 'p2' })] })).toHaveLength(2)
  })

  it('une réponse est non lue, sauf si elle a été lue ou vient de la personne qui regarde', () => {
    const items = build({ journal: [row('1'), row('2'), row('3', { user_id: 'moi' })], readKeys: new Set(['a:2']) })
    expect(items.map(i => i.unread)).toEqual([true, false, false])
  })

  it('propose un remplaçant seulement sur le dernier refus, encore valable, d’un service à venir', () => {
    const declined = (id: string, over = {}) => row(id, { kind: 'declined', assignment_id: 'x', ...over })
    const items = build({
      journal: [declined('2'), declined('1'), declined('0', { assignment_id: 'y' }), declined('9', { assignment_id: 'z', plan: { ...plan, service_date: '2026-12-20T09:00:00Z' } })],
      stillDeclined: new Set(['x', 'z']),
    })
    expect(items.map(i => i.needsReplacement)).toEqual([true, false, false, false])
  })

  it('alerte après 3 jours, ou plus tôt si le service est dans moins de 7 jours, jamais pour un service passé', () => {
    const recent = '2026-12-28T09:00:00Z'
    expect(build({ waiting: [wait()] })).toHaveLength(1)
    expect(build({ waiting: [wait({ invitation_sent_at: recent })] })).toHaveLength(0)
    expect(build({ waiting: [wait({ invitation_sent_at: recent, plan: { ...plan, service_date: '2027-01-03T09:00:00Z' } })] })).toHaveLength(1)
    expect(build({ waiting: [wait({ plan: { ...plan, service_date: '2026-12-27T09:00:00Z' } })] })).toHaveLength(0)
  })

  it('une alerte lue redevient non lue après une nouvelle relance restée sans réponse', () => {
    const readKeys = new Set([build({ waiting: [wait()] })[0].key])
    expect(build({ waiting: [wait()], readKeys })[0].unread).toBe(false)
    expect(build({ waiting: [wait({ invitation_sent_at: '2026-12-25T12:00:00Z' })], readKeys })[0].unread).toBe(true)
  })
})

describe('libellés de date', () => {
  it('suit le jour de Paris', () => {
    expect(dayLabel('2026-12-27T23:30:00Z', now)).toBe("Aujourd'hui")
    expect(dayLabel('2026-12-27T12:00:00Z', now)).toBe('Hier')
    expect(dayLabel('2026-12-21T12:00:00Z', now)).toBe('Lundi 21 décembre')
    expect(sinceLabel('2026-12-28T15:55:00Z', now)).toBe('il y a 5 min')
    expect(sinceLabel('2026-12-27T12:00:00Z', now)).toBe('13:00')
  })
})
