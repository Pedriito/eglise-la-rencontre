import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

const createPlanUnified = vi.fn()
const duplicatePlanToDate = vi.fn()
vi.mock('./actions', () => ({ createPlanUnified, duplicatePlanToDate }))

const { NouveauPlanForm } = await import('./NouveauPlanForm')
const { AddPlanDateForm } = await import('./[id]/AddPlanDateForm')

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

const teams = [{ id: 't1', name: 'Louange' }]
const dateInput = (c: HTMLElement) => c.querySelector('input[name="service_date"]') as HTMLInputElement

describe('NouveauPlanForm — date déjà présente', () => {
  it('prévient dès la saisie et bloque le bouton, puis se débloque sur une autre date', () => {
    const { container } = render(<NouveauPlanForm teams={teams} existing={[{ day: '2027-03-07', planType: 'sunday_service' }]} />)
    const button = screen.getByRole('button', { name: 'Créer le service' }) as HTMLButtonElement

    fireEvent.change(dateInput(container), { target: { value: '2027-03-07T10:00' } })
    expect(screen.getByRole('alert').textContent).toContain('Cette date est déjà présente')
    expect(button.disabled).toBe(true)

    fireEvent.change(dateInput(container), { target: { value: '2027-03-14T10:00' } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(button.disabled).toBe(false)
  })

  it('affiche le refus du serveur sans perdre les équipes cochées ni les notes', async () => {
    createPlanUnified.mockResolvedValue({ error: 'Cette date est déjà présente : un culte est déjà planifié.' })
    const { container } = render(<NouveauPlanForm teams={teams} />)
    const checkbox = screen.getByRole('checkbox') as HTMLInputElement
    const notes = container.querySelector('textarea') as HTMLTextAreaElement
    fireEvent.click(checkbox)
    fireEvent.change(notes, { target: { value: 'Thème de Pâques' } })

    fireEvent.click(screen.getByRole('button', { name: 'Créer le service' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('déjà présente'))
    expect(checkbox.checked).toBe(true)
    expect(notes.value).toBe('Thème de Pâques')
    expect(createPlanUnified.mock.calls[0][0].getAll('team_ids[]')).toEqual(['t1'])
  })
})

describe('AddPlanDateForm — date déjà présente', () => {
  it('affiche le message et garde la date saisie', async () => {
    duplicatePlanToDate.mockResolvedValue({ error: 'Cette date est déjà présente : un culte est déjà planifié.' })
    const { container } = render(<AddPlanDateForm planId="p1" currentServiceDate="2027-03-07T09:00:00.000Z" />)
    fireEvent.click(screen.getByRole('button', { name: '+ Planifier une autre date' }))
    fireEvent.change(dateInput(container), { target: { value: '2027-03-21T10:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Créer →' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('déjà présente'))
    expect(dateInput(container).value).toBe('2027-03-21T10:00')
  })
})
