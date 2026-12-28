// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLE_OUVERTURE, lancerOuverture } from './lancerOuverture'

function lancer(url = '/benevoles/dashboard') {
  history.replaceState(null, '', url)
  const el = document.createElement('div')
  el.appendChild(document.createElement('span'))
  lancerOuverture(el, CLE_OUVERTURE)
  return el
}

describe('lancerOuverture', () => {
  let telephone = true
  beforeEach(() => {
    telephone = true
    sessionStorage.clear()
    vi.stubGlobal('matchMedia', () => ({ matches: telephone }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('ne joue pas hors téléphone', () => {
    telephone = false
    expect(lancer().dataset.etat).toBeUndefined()
  })

  it('joue au premier lancement, puis plus de la session', () => {
    expect(lancer().dataset.etat).toBe('joue')
    expect(lancer().dataset.etat).toBeUndefined()
  })

  it('ne retient pas les pages ouvertes depuis un e-mail', () => {
    expect(lancer('/benevoles/repondre-ext/12').dataset.etat).toBeUndefined()
    expect(lancer('/benevoles/login').dataset.etat).toBe('joue')
  })

  it("s'écourte d'un appui", () => {
    const el = lancer()
    el.dispatchEvent(new Event('pointerdown'))
    expect(el.dataset.etat).toBe('sortie')
  })

  it("disparaît à la fin du fondu, pas à la fin d'une lettre", () => {
    const el = lancer()
    el.firstChild!.dispatchEvent(new Event('animationend', { bubbles: true }))
    expect(el.dataset.etat).toBe('joue')
    el.dispatchEvent(new Event('animationend', { bubbles: true }))
    expect(el.dataset.etat).toBeUndefined()
  })
})
