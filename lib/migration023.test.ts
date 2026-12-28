// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MULTI_POSITION_NAMES } from './positions'

// Garde-fou : la migration 023 (base) et le repli par nom (code) doivent rester d'accord, sinon
// « Cadreur » serait multi-bénévoles d'un côté et à occupant unique de l'autre.
const sql = readFileSync(join(__dirname, '../supabase/migrations/023_production_cadreurs.sql'), 'utf8')
  .split('\n').filter(l => !l.trim().startsWith('--')).join('\n')

describe('migration 023 — Cadreur dans Production', () => {
  it('crée le poste « Cadreur » ouvert à plusieurs bénévoles dans l’équipe Production', () => {
    expect(sql).toMatch(/INSERT INTO positions \(team_id, name, allow_multiple\)/)
    expect(sql).toMatch(/SELECT id, 'Cadreur', true/)
    expect(sql).toMatch(/WHERE name = 'Production'/)
  })

  it('est rejouable : poste déjà présent remis en multi, colonne créée si absente', () => {
    expect(sql).toMatch(/ON CONFLICT \(team_id, name\) DO UPDATE SET allow_multiple = true/)
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS allow_multiple/)
  })

  it('reste cohérente avec le repli par nom du code', () => {
    expect(MULTI_POSITION_NAMES).toContain('Cadreur')
  })
})
