import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const { keyMock, removeMock, reorderMock } = vi.hoisted(() => ({
  removeMock: vi.fn(async (_fd: FormData) => {}),
  reorderMock: vi.fn(async (_planId: string, _ids: string[]) => {}),
  keyMock: vi.fn(async (..._args: any[]) => ({ ok: true })),
}))
vi.mock('../actions', () => ({
  reorderPlanSongs: reorderMock,
  removePlanSong: removeMock,
  updatePlanSongKey: keyMock,
}))
vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
}))

const { MobileSongsList } = await import('./MobileSongsList')

afterEach(() => { cleanup(); keyMock.mockClear(); removeMock.mockClear(); reorderMock.mockClear() })

const songs = [
  { id: 'ps-1', key_selected: 'G', songs: { id: 1, title: 'Grâce infinie' }, arrangements: { chord_chart_key: 'G', keys_available: ['G', 'A'] } },
  { id: 'ps-2', key_selected: null, songs: { id: 2, title: 'Roi de gloire' }, arrangements: { chord_chart_key: 'D', keys_available: [] } },
]

describe('MobileSongsList — changement de tonalité après coup', () => {
  it('affiche un sélecteur de tonalité par chant, pré-rempli', () => {
    render(<MobileSongsList planId="plan-1" planSongs={songs as any} canManage />)
    const selects = screen.getAllByLabelText('Tonalité') as HTMLSelectElement[]
    expect(selects.map(s => s.value)).toEqual(['G', 'D'])
  })

  it('met à jour immédiatement et enregistre la nouvelle tonalité', async () => {
    render(<MobileSongsList planId="plan-1" planSongs={songs as any} canManage />)
    const [first] = screen.getAllByLabelText('Tonalité') as HTMLSelectElement[]
    fireEvent.change(first, { target: { value: 'A' } })
    expect((screen.getAllByLabelText('Tonalité')[0] as HTMLSelectElement).value).toBe('A')
    await waitFor(() => expect(keyMock).toHaveBeenCalledWith('ps-1', 'A', 'plan-1'))
  })

  it('en lecture seule pour un bénévole : pas de menu, juste la tonalité en texte', () => {
    render(<MobileSongsList planId="plan-1" planSongs={songs as any} canManage={false} />)
    expect(screen.queryByLabelText('Tonalité')).toBeNull()
    expect(screen.getByText('Tonalité : G')).toBeTruthy()
  })
})

describe('MobileSongsList — retrait d\'un chant', () => {
  it('demande confirmation avant de retirer', async () => {
    render(<MobileSongsList planId="plan-1" planSongs={songs as any} canManage />)
    fireEvent.click(screen.getByLabelText('Retirer Grâce infinie'))
    expect(removeMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Retirer'))
    expect(screen.queryByText('Grâce infinie')).toBeNull()
    await waitFor(() => expect(removeMock).toHaveBeenCalledTimes(1))
    expect(removeMock.mock.calls[0][0].get('plan_song_id')).toBe('ps-1')
  })

  it('« Annuler » laisse le chant en place', () => {
    render(<MobileSongsList planId="plan-1" planSongs={songs as any} canManage />)
    fireEvent.click(screen.getByLabelText('Retirer Grâce infinie'))
    fireEvent.click(screen.getByText('Annuler'))
    expect(screen.getByText('Grâce infinie')).toBeTruthy()
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('un bénévole ne voit ni poignée ni bouton de retrait', () => {
    const { container } = render(<MobileSongsList planId="plan-1" planSongs={songs as any} />)
    expect(container.querySelector('[data-drag-handle]')).toBeNull()
    expect(screen.queryByLabelText('Retirer Grâce infinie')).toBeNull()
  })
})

describe('MobileSongsList — réorganisation au doigt', () => {
  const three = [...songs, { id: 'ps-3', key_selected: 'C', songs: { id: 3, title: 'Fidèle' }, arrangements: null }]

  /** Lignes de 60px empilées à partir de y = 0 ; glisse la ligne `from` jusqu'à `y`. */
  function drag(from: number, y: number) {
    const { container } = render(<MobileSongsList planId="plan-1" planSongs={three as any} canManage />)
    const handles = [...container.querySelectorAll('[data-drag-handle]')]
    handles.forEach((h, i) => {
      h.parentElement!.getBoundingClientRect = () => ({ top: i * 60, height: 60 }) as DOMRect
    })
    fireEvent.touchStart(handles[from], { touches: [{ clientY: from * 60 + 30 }] })
    fireEvent.touchMove(handles[from], { touches: [{ clientY: y }] })
    fireEvent.touchEnd(handles[from])
  }

  it('vers le bas : dépose exactement entre les deux chants visés', () => {
    drag(0, 100) // sous le milieu du 2e chant, au-dessus de celui du 3e
    expect(reorderMock).toHaveBeenCalledWith('plan-1', ['ps-2', 'ps-1', 'ps-3'])
  })

  it('vers le bas : jusqu\'en fin de liste', () => {
    drag(0, 175)
    expect(reorderMock).toHaveBeenCalledWith('plan-1', ['ps-2', 'ps-3', 'ps-1'])
  })

  it('vers le haut', () => {
    drag(2, 10)
    expect(reorderMock).toHaveBeenCalledWith('plan-1', ['ps-3', 'ps-1', 'ps-2'])
  })

  it('relâché à sa place : aucun enregistrement', () => {
    drag(1, 95)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})
