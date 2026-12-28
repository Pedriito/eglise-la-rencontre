import { describe, it, expect } from 'vitest'
import { isMultiPositionName, withAllowMultiple, MULTI_POSITION_NAMES } from './positions'

describe('positions multi-bénévoles', () => {
  it('Chorale, Choriste (migration 012) et Cadreur (migration 023) — et eux seuls — sont multi par nom', () => {
    expect(MULTI_POSITION_NAMES).toEqual(['Chorale', 'Choriste', 'Cadreur'])
    for (const name of ['Chorale', 'Choriste', 'Cadreur']) expect(isMultiPositionName(name)).toBe(true)
    for (const name of ['Piano', 'Basse', 'DM', 'choriste', 'Choristes', 'cadreur', 'Cadreurs', 'Réalisateur', '']) expect(isMultiPositionName(name)).toBe(false)
  })

  it('Cadreur : colonne absente → multi ; colonne présente → la base fait foi', () => {
    const flagFor = (allow_multiple?: boolean | null) =>
      withAllowMultiple<{ name: string; allow_multiple?: boolean | null }>([{ name: 'Cadreur', allow_multiple }])[0].allow_multiple
    expect(flagFor(undefined)).toBe(true)
    expect(flagFor(null)).toBe(true)
    expect(flagFor(true)).toBe(true)
    expect(flagFor(false)).toBe(false)
  })

  it('colonne absente (undefined/null) : le drapeau est reconstitué par nom', () => {
    const input: { name: string; allow_multiple?: boolean | null }[] = [
      { name: 'Choriste' }, { name: 'Piano' }, { name: 'Chorale', allow_multiple: null },
    ]
    const out = withAllowMultiple(input)
    expect(out.map(p => p.allow_multiple)).toEqual([true, false, true])
  })

  it('colonne présente : la valeur de la base fait foi, dans les deux sens', () => {
    const out = withAllowMultiple([
      { name: 'Choriste', allow_multiple: false }, { name: 'Piano', allow_multiple: true },
    ])
    expect(out.map(p => p.allow_multiple)).toEqual([false, true])
  })

  it('conserve les autres champs et ne modifie pas l’entrée', () => {
    const input = [{ id: 'p1', name: 'Choriste', archived: false }]
    const out = withAllowMultiple(input)
    expect(out[0]).toEqual({ id: 'p1', name: 'Choriste', archived: false, allow_multiple: true })
    expect(input[0]).toEqual({ id: 'p1', name: 'Choriste', archived: false })
  })
})
