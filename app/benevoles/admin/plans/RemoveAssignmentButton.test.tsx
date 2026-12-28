import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const { removeMock, refresh } = vi.hoisted(() => ({
  removeMock: vi.fn(async (_id: string, _planId: string): Promise<{ ok: boolean; error?: string }> => ({ ok: true })),
  refresh: vi.fn(),
}))
vi.mock('./actions', () => ({ removeAssignmentAsync: removeMock }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const { RemoveAssignmentButton } = await import('./RemoveAssignmentButton')

afterEach(() => { cleanup(); removeMock.mockClear(); refresh.mockClear() })

function openConfirm() {
  render(<RemoveAssignmentButton assignmentId="a-1" planId="plan-1" name="Paul Piano" />)
  fireEvent.click(screen.getByLabelText('Retirer Paul Piano'))
}

describe('RemoveAssignmentButton — confirmation', () => {
  it('le premier appui demande confirmation sans rien retirer', () => {
    openConfirm()
    expect(screen.getByText('Retirer Paul Piano ?')).toBeTruthy()
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('« Retirer » retire la personne puis rafraîchit', async () => {
    openConfirm()
    fireEvent.click(screen.getByText('Retirer'))
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    expect(removeMock).toHaveBeenCalledWith('a-1', 'plan-1')
  })

  it('« Annuler » referme sans rien retirer', () => {
    openConfirm()
    fireEvent.click(screen.getByText('Annuler'))
    expect(screen.queryByText('Retirer Paul Piano ?')).toBeNull()
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('referme la confirmation si le serveur refuse', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    removeMock.mockResolvedValueOnce({ ok: false, error: 'Refusé' })
    openConfirm()
    fireEvent.click(screen.getByText('Retirer'))
    await waitFor(() => expect(screen.queryByText('Retirer Paul Piano ?')).toBeNull())
    log.mockRestore()
  })
})
