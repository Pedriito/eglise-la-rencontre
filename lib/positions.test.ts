import { describe, it, expect } from 'vitest'
import { isMultiPosition, withAllowMultiple } from './positions'

describe('postes multi-bénévoles', () => {
  it.each([
    'Chorale', 'Choriste', 'Choristes', 'choriste', 'Cadreur', 'Cadreurs',
    'Hôtesse', 'Hôtesses', 'hotesse', 'Hôte', 'Hôtes', 'Hôte / Hôtesse', 'Sécurité', 'Agent de sécurité',
  ])('« %s » accepte plusieurs personnes', name => expect(isMultiPosition(name)).toBe(true))

  it.each(['Piano', 'Basse', 'DM', 'Réalisateur', 'Conducteur de louange', ''])(
    '« %s » reste à une seule personne', name => expect(isMultiPosition(name)).toBe(false))

  it('tous les postes des équipes Accueil et Sécurité acceptent plusieurs personnes', () => {
    expect(isMultiPosition('Parking', 'Sécurité')).toBe(true)
    expect(isMultiPosition('Porte', 'Accueil')).toBe(true)
    expect(isMultiPosition('Piano', 'Louange')).toBe(false)
  })

  it('un `true` en base est respecté, quel que soit le nom', () => {
    expect(withAllowMultiple([{ name: 'Piano', allow_multiple: true }])[0].allow_multiple).toBe(true)
  })

  it('un `false` en base (valeur par défaut) ne bloque pas un poste collectif', () => {
    const out = withAllowMultiple([{ name: 'Hôtesse', allow_multiple: false }, { name: 'Piano', allow_multiple: false }])
    expect(out.map(p => p.allow_multiple)).toEqual([true, false])
  })

  it('conserve les autres champs et ne modifie pas l’entrée', () => {
    const input = [{ id: 'p1', name: 'Choriste', archived: false }]
    expect(withAllowMultiple(input)[0]).toEqual({ id: 'p1', name: 'Choriste', archived: false, allow_multiple: true })
    expect(input[0]).toEqual({ id: 'p1', name: 'Choriste', archived: false })
  })
})
