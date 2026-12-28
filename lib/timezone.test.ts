import { describe, it, expect } from 'vitest'
import { parisDaysUntil, parisLocalToUtcIso } from './timezone'

describe('parisLocalToUtcIso', () => {
  it('convertit une heure d\'été (CEST, UTC+2) — 10:00 Paris en septembre → 08:00 UTC', () => {
    expect(parisLocalToUtcIso('2026-09-20T10:00')).toBe('2026-09-20T08:00:00.000Z')
  })

  it('convertit une heure d\'hiver (CET, UTC+1) — 10:00 Paris en janvier → 09:00 UTC', () => {
    expect(parisLocalToUtcIso('2026-01-11T10:00')).toBe('2026-01-11T09:00:00.000Z')
  })

  it('gère une chaîne avec secondes', () => {
    expect(parisLocalToUtcIso('2026-09-20T10:00:30')).toBe('2026-09-20T08:00:30.000Z')
  })

  it('reste cohérent au ré-affichage en heure de Paris (round-trip)', () => {
    const utcIso = parisLocalToUtcIso('2026-09-20T10:00')
    const parisTime = new Date(utcIso).toLocaleTimeString('fr-FR', {
      timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
    expect(parisTime).toBe('10:00')
  })

  it('gère le changement de date autour du passage à minuit (heure tardive)', () => {
    // 23h30 Paris en hiver (CET, +1) → 22h30 UTC, même jour
    expect(parisLocalToUtcIso('2026-01-11T23:30')).toBe('2026-01-11T22:30:00.000Z')
  })
})

describe('parisDaysUntil', () => {
  const samedi = '2027-01-02T18:30:00Z' // samedi 2 janvier, 19h30 à Paris

  it('compte les jours du calendrier, quelle que soit l\'heure de la journée', () => {
    expect(parisDaysUntil(samedi, new Date('2026-12-28T07:00:00Z'))).toBe(5)
    expect(parisDaysUntil(samedi, new Date('2026-12-28T21:00:00Z'))).toBe(5)
  })

  it('distingue aujourd\'hui et demain', () => {
    expect(parisDaysUntil(samedi, new Date('2027-01-02T08:00:00Z'))).toBe(0)
    expect(parisDaysUntil(samedi, new Date('2027-01-01T22:00:00Z'))).toBe(1)
  })

  it('change de jour à minuit à Paris, pas à minuit UTC', () => {
    expect(parisDaysUntil(samedi, new Date('2027-01-01T23:30:00Z'))).toBe(0)
  })

  it('n\'est pas faussé par le changement d\'heure', () => {
    // Passage à l'heure d'été le 28 mars 2027
    expect(parisDaysUntil('2027-03-29T08:00:00Z', new Date('2027-03-27T12:00:00Z'))).toBe(2)
  })
})
