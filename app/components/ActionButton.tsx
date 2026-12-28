'use client'

import { useEffect, useState, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { useFormStatus } from 'react-dom'

export function Spinner({ className = 'w-[1.25em] h-[1.25em]' }: { className?: string }) {
  return (
    <svg aria-hidden className={`animate-spin motion-reduce:[animation-duration:2.5s] shrink-0 ${className}`} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="3" />
      <path d="M21.5 12A9.5 9.5 0 0 0 12 2.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  /** Peut renvoyer une promesse : le bouton reste occupé jusqu'à ce qu'elle se termine. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown
  /** Un traitement est en cours dans le composant parent (`isPending` partagé par plusieurs
   *  boutons) : seul le bouton qui vient d'être cliqué s'anime. */
  pending?: boolean
  /** Ce bouton précis est occupé, qu'il ait été cliqué ou non. */
  busy?: boolean
  /** Spinner à côté du texte (qui peut dire « Enregistrement… ») au lieu de le remplacer. */
  inline?: boolean
}

/** Délai laissé au traitement pour démarrer après le clic, avant d'oublier ce clic. */
const CLICK_MEMORY_MS = 250

/** Bouton qui déclenche un traitement : il montre un spinner et se verrouille tant que le
 *  traitement dure. Il suit tout seul le formulaire (`action`) qui le contient et la promesse
 *  renvoyée par `onClick` ; `pending` couvre les transitions du parent. Styles : globals.css. */
export function ActionButton({
  onClick, pending = false, busy = false, inline = false, disabled, children, ...rest
}: Props) {
  const [clicked, setClicked] = useState(false)
  const [running, setRunning] = useState(0)
  const form = useFormStatus()

  const isSubmit = rest.type === 'submit'
  const formPending = isSubmit && form.pending
  // Deux boutons d'un même formulaire (« Décliner » / « Je serai présent·e ») : seul celui dont la
  // valeur a été envoyée s'anime, l'autre est simplement verrouillé.
  const sentByThis = formPending && (!rest.name || form.data?.get(rest.name) === String(rest.value ?? ''))
  const isBusy = busy || running > 0 || sentByThis || (pending && clicked)

  useEffect(() => {
    if (!clicked || pending) return
    const timer = setTimeout(() => setClicked(false), CLICK_MEMORY_MS)
    return () => clearTimeout(timer)
  }, [clicked, pending])

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (!pending) setClicked(true)
    const result = onClick?.(event)
    if (result instanceof Promise) {
      setRunning(n => n + 1)
      const done = () => setRunning(n => n - 1)
      result.then(done, error => { done(); console.error('[ActionButton]', error) })
    }
  }

  return (
    <button
      {...rest}
      onClick={handleClick}
      disabled={disabled || isBusy || formPending}
      aria-busy={isBusy || undefined}
      data-busy={isBusy ? (inline ? 'inline' : 'cover') : undefined}
    >
      {isBusy && inline && <Spinner className="action-spinner inline-block align-[-0.2em] mr-1.5 w-[1.25em] h-[1.25em]" />}
      {children}
      {isBusy && !inline && (
        <span aria-hidden className="action-spinner absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  )
}
