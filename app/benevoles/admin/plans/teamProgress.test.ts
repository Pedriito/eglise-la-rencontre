import { describe, it, expect } from 'vitest'
import { teamProgress } from './teamProgress'
import type { TeamDetail } from './getPlanDetail'

function team(id: string, positionIds: string[], filled: string[], visible = true) {
  return {
    id,
    name: id,
    visible,
    positions: positionIds.map(p => ({ id: p })),
    assignments: filled.map(p => ({ position_id: p })),
  } as unknown as TeamDetail
}

describe('teamProgress — postes retirés d’un service', () => {
  it('ne compte pas un poste retiré : l’équipe peut atteindre son maximum', () => {
    const { rows, filled, total } = teamProgress([team('louange', ['piano', 'basse'], ['piano'])], ['basse'])
    expect(rows[0]).toMatchObject({ filled: 1, total: 1 })
    expect({ filled, total }).toEqual({ filled: 1, total: 1 })
  })

  it('compte toujours un poste retiré où quelqu’un est affecté', () => {
    const { rows } = teamProgress([team('louange', ['piano', 'basse'], ['basse'])], ['basse'])
    expect(rows[0]).toMatchObject({ filled: 1, total: 2 })
  })

  it('sans retrait, garde tous les postes et ignore les équipes non visibles', () => {
    const { rows, total } = teamProgress([
      team('louange', ['piano', 'basse'], []),
      team('cachee', ['son'], [], false),
    ])
    expect(rows.map(r => r.id)).toEqual(['louange'])
    expect(total).toBe(2)
  })
})
