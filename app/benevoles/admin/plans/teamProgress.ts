import type { TeamDetail } from './getPlanDetail'

export type TeamProgress = {
  id: string
  name: string
  /** Postes nommés pourvus, sur `total`. Une équipe sans poste à pourvoir a `total` à 0. */
  filled: number
  total: number
  /** Nombre d'affectations, seul repère pour une équipe sans poste nommé. */
  people: number
}

/**
 * Avancement des équipes que le viewer a le droit de voir sur ce service.
 * Un poste retiré de ce service ne compte pas, sauf si quelqu'un y est quand même affecté :
 * sans cela une équipe ne pourrait jamais atteindre son maximum.
 */
export function teamProgress(teams: TeamDetail[], excludedPositionIds: readonly string[] = []) {
  const excluded = new Set(excludedPositionIds)
  const rows: TeamProgress[] = teams.filter(t => t.visible).map(t => {
    const filledIds = new Set(t.assignments.map(a => a.position_id).filter(Boolean))
    const counted = t.positions.filter(p => filledIds.has(p.id) || !excluded.has(p.id))
    return {
      id: t.id,
      name: t.name,
      filled: counted.filter(p => filledIds.has(p.id)).length,
      total: counted.length,
      people: t.assignments.length,
    }
  })
  return {
    rows,
    filled: rows.reduce((sum, r) => sum + r.filled, 0),
    total: rows.reduce((sum, r) => sum + r.total, 0),
  }
}
