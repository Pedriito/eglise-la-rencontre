'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/** Au-delà, on considère que la navigation n'aura pas lieu (annulée, téléchargement…). */
const GIVE_UP_MS = 10_000

/** Lien qui va vraiment changer de page dans cet onglet. */
function leavesPage(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
  const hit = event.target instanceof Element ? event.target.closest('a[href], button, select, input') : null
  if (!(hit instanceof HTMLAnchorElement) || hit.target === '_blank' || hit.hasAttribute('download')) return false
  const url = new URL(hit.href, location.href)
  return url.origin === location.origin
    && !url.pathname.startsWith('/api/')
    && url.pathname + url.search !== location.pathname + location.search
}

/** Fine barre en haut de l'écran entre le clic sur un lien (ou une recherche) et l'arrivée de la
 *  page. Elle disparaît d'elle-même : elle n'est active que pour l'adresse d'où l'on est parti. */
export function NavigationProgress() {
  const here = `${usePathname()}?${useSearchParams()}`
  const [leaving, setLeaving] = useState<string | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const stop = () => setLeaving(null)
    const start = () => {
      clearTimeout(timer)
      setLeaving(here)
      timer = setTimeout(stop, GIVE_UP_MS)
    }
    const onClick = (e: MouseEvent) => { if (leavesPage(e)) start() }
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement
      if (!e.defaultPrevented && form.method === 'get' && form.target !== '_blank') start()
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('submit', onSubmit)
    window.addEventListener('pageshow', stop)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('submit', onSubmit)
      window.removeEventListener('pageshow', stop)
    }
  }, [here])

  if (leaving !== here) return null
  return (
    <div role="progressbar" aria-label="Chargement de la page" className="nav-progress">
      <span />
    </div>
  )
}
