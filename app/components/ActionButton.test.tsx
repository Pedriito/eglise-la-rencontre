import { describe, it, expect, vi, afterEach } from 'vitest'
import { useState, useTransition } from 'react'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import { ActionButton } from './ActionButton'

afterEach(cleanup)

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>(r => { resolve = r })
  return { promise, resolve }
}
const btn = (name: string) => screen.getByRole('button', { name })
const isBusy = (name: string) => btn(name).getAttribute('aria-busy') === 'true'

describe('ActionButton', () => {
  it('suit la promesse renvoyée par onClick et bloque un second clic', async () => {
    const task = deferred()
    const onClick = vi.fn(() => task.promise)
    render(<ActionButton onClick={onClick}>Supprimer</ActionButton>)

    fireEvent.click(btn('Supprimer'))
    expect(isBusy('Supprimer')).toBe(true)
    fireEvent.click(btn('Supprimer'))
    expect(onClick).toHaveBeenCalledTimes(1)

    await act(async () => task.resolve())
    expect(isBusy('Supprimer')).toBe(false)
    expect(btn('Supprimer')).not.toBeDisabled()
  })

  it('se libère aussi quand le traitement échoue', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ActionButton onClick={() => Promise.reject(new Error('panne'))}>Envoyer</ActionButton>)
    await act(async () => { fireEvent.click(btn('Envoyer')) })
    expect(btn('Envoyer')).not.toBeDisabled()
    log.mockRestore()
  })

  it('transition partagée : seul le bouton cliqué s’anime', async () => {
    const task = deferred()
    function Two() {
      const [pending, start] = useTransition()
      const run = () => start(async () => { await task.promise })
      return <>{['A', 'B'].map(n => <ActionButton key={n} pending={pending} disabled={pending} onClick={run}>{n}</ActionButton>)}</>
    }
    render(<Two />)
    fireEvent.click(btn('A'))
    expect([isBusy('A'), isBusy('B')]).toEqual([true, false])
    expect(btn('B')).toBeDisabled()
    await act(async () => task.resolve())
    await waitFor(() => expect(isBusy('A')).toBe(false))
  })

  it('formulaire à deux réponses : s’anime sur la réponse envoyée, verrouille l’autre', async () => {
    const task = deferred()
    const received: unknown[] = []
    function Form() {
      const [sent, setSent] = useState(false)
      return (
        <form action={async data => { received.push(data.get('status')); await task.promise; setSent(true) }}>
          <ActionButton type="submit" name="status" value="declined">Décliner</ActionButton>
          <ActionButton type="submit" name="status" value="confirmed">Présent</ActionButton>
          {sent && 'envoyé'}
        </form>
      )
    }
    render(<Form />)
    await act(async () => { fireEvent.click(btn('Présent')) })
    expect(received).toEqual(['confirmed'])
    expect([isBusy('Décliner'), isBusy('Présent')]).toEqual([false, true])
    expect(btn('Décliner')).toBeDisabled()
    await act(async () => task.resolve())
    expect(await screen.findByText('envoyé')).toBeInTheDocument()
  })

  it('un clic sans traitement n’anime rien', () => {
    render(<ActionButton onClick={() => {}}>Ouvrir</ActionButton>)
    fireEvent.click(btn('Ouvrir'))
    expect(isBusy('Ouvrir')).toBe(false)
  })
})
