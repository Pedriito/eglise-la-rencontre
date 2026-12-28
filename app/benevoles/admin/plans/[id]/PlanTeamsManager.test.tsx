import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react'

const { setPlanTeamsMock, deletePlanMock } = vi.hoisted(() => ({
  setPlanTeamsMock: vi.fn<(fd: FormData) => Promise<void>>(async () => {}),
  deletePlanMock: vi.fn<(fd: FormData) => Promise<void>>(async () => {}),
}))
vi.mock('../actions', () => ({ setPlanTeams: setPlanTeamsMock, deletePlan: deletePlanMock }))

const { PlanTeamsManager } = await import('./PlanTeamsManager')
const { DeletePlanButton } = await import('./DeletePlanButton')

const teams = [{ id: 't1', name: 'Accueil' }, { id: 't2', name: 'Louange' }]
const progress = {
  rows: [
    { id: 't1', name: 'Accueil', filled: 1, total: 4, people: 1 },
    { id: 't2', name: 'Louange', filled: 0, total: 0, people: 2 },
  ],
  filled: 1,
  total: 4,
}

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks() })

describe('PlanTeamsManager — liste des équipes', () => {
  it('montre l’avancement de chaque équipe, avec ou sans postes nommés', () => {
    render(<PlanTeamsManager planId="p1" teams={teams} currentTeamIds={['t1', 't2']} progress={progress} pendingCount={2} />)

    const [accueil, louange] = screen.getAllByRole('listitem')
    expect(within(accueil).getByText('1 sur 4')).toBeInTheDocument()
    expect(within(louange).getByText('2 inscrits')).toBeInTheDocument()
    expect(screen.getByText('Équipes · 1 poste sur 4')).toBeInTheDocument()
    expect(screen.getByText('2 réponses en attente')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Ajouter une équipe' })).toBeInTheDocument()
  })

  it('propose de choisir les équipes tant qu’aucune n’est sélectionnée', () => {
    render(<PlanTeamsManager planId="p1" teams={teams} currentTeamIds={null} progress={progress} pendingCount={0} />)
    expect(screen.getByRole('button', { name: '+ Choisir les équipes' })).toBeInTheDocument()
  })

  it('oublie une saisie annulée à la réouverture, puis enregistre la sélection', async () => {
    render(<PlanTeamsManager planId="p1" teams={teams} currentTeamIds={['t1']} progress={progress} pendingCount={0} />)
    const open = () => fireEvent.click(screen.getByRole('button', { name: '+ Ajouter une équipe' }))

    open()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Louange' }))
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    open()
    expect(screen.getByRole('checkbox', { name: 'Louange' })).not.toBeChecked()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Louange' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' })) })
    expect(setPlanTeamsMock.mock.calls[0][0].getAll('team_ids[]')).toEqual(['t1', 't2'])
  })
})

describe('DeletePlanButton', () => {
  it.each([[false, 0], [true, 1]])('confirmation = %s → %i suppression', async (answer, calls) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(answer)
    render(<DeletePlanButton planId="p1" label="« Culte »" />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Supprimer le service' })) })

    expect(confirm).toHaveBeenCalledWith('Supprimer « Culte » ? Cette action est définitive.')
    expect(deletePlanMock).toHaveBeenCalledTimes(calls)
  })
})
