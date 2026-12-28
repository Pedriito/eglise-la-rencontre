import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import type { ActivityItem } from '@/lib/activity'

const markActivityRead = vi.hoisted(() => vi.fn())
const remindAssignment = vi.hoisted(() => vi.fn())
vi.mock('./actions', () => ({ markActivityRead, remindAssignment }))
import { ActivityBell } from './ActivityBell'

const at = new Date().toISOString()
const base = { detail: 'Chant', at, planId: 'p1' }
let items: ActivityItem[]
const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ items }) }))

beforeEach(() => {
  items = [
    { ...base, key: 'w:1', kind: 'waiting', title: "Sara n'a pas répondu", unread: true, remindId: 'as1' },
    { ...base, key: 'a:1', kind: 'confirmed', title: 'Marie a confirmé', unread: true },
    { ...base, key: 'a:2', kind: 'declined', title: 'Paul a décliné', unread: false, needsReplacement: true },
  ]
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  fetchMock.mockClear()
  markActivityRead.mockReset().mockResolvedValue({ ok: true })
  remindAssignment.mockReset().mockResolvedValue({ ok: true })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const bell = () => screen.getByRole('button', { name: /^Activité/ })
async function openBell() { render(<ActivityBell />); await settle(); fireEvent.click(bell()); await settle() }

describe('ActivityBell', () => {
  it('compte les non lues et marque une ligne lue, sans la rallumer au rafraîchissement', async () => {
    await openBell()
    expect(bell()).toHaveAccessibleName('Activité, 2 non lues')
    fireEvent.click(screen.getByText('Marie a confirmé'))
    await settle()
    expect(markActivityRead).toHaveBeenCalledWith(['a:1'])
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(bell()).toHaveAccessibleName('Activité, 1 non lue')
  })

  it('rétablit la ligne si l’enregistrement échoue', async () => {
    markActivityRead.mockResolvedValue({ ok: false })
    await openBell()
    fireEvent.click(screen.getByText('Marie a confirmé'))
    await settle()
    expect(bell()).toHaveAccessibleName('Activité, 2 non lues')
    expect(screen.getByRole('status')).toHaveTextContent("n'a pas pu être enregistrée")
  })

  it('une nouvelle réponse apparaît toute seule et fait tinter la cloche', async () => {
    await openBell()
    const before = bell().querySelector('.bell-ring')
    items = [{ ...base, key: 'a:9', kind: 'confirmed', title: 'Jean a confirmé', unread: true }, ...items]
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(screen.getByText('Jean a confirmé')).toBeInTheDocument()
    expect(bell().querySelector('.bell-ring')).not.toBe(before)
  })

  it('filtre, relance et se ferme avec Échap', async () => {
    await openBell()
    fireEvent.click(screen.getByRole('button', { name: 'Refus' }))
    expect(screen.queryByText('Marie a confirmé')).toBeNull()
    expect(screen.getByRole('link', { name: 'Trouver un remplaçant' })).toHaveAttribute('href', '/benevoles/admin/plans?plan=p1')
    fireEvent.click(screen.getByRole('button', { name: 'Sans réponse' }))
    fireEvent.click(screen.getByRole('button', { name: 'Relancer' }))
    await settle()
    expect(remindAssignment).toHaveBeenCalledWith('as1')
    expect(screen.getByRole('status')).toHaveTextContent('Relance envoyée.')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Activité' })).toBeNull()
  })

  it("n'interroge pas le serveur quand cette cloche est masquée", async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    render(<ActivityBell media="(min-width: 1024px)" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
