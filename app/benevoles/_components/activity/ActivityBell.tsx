'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { ActionButton } from '@/app/components/ActionButton'
import { IconBell, IconCheck, IconClock, IconClose, IconEnvelope } from '@/app/benevoles/_components/Icons'
import { dayLabel, sinceLabel, type ActivityItem, type ActivityKind } from '@/lib/activity'
import { markActivityRead, remindAssignment } from './actions'

const REFRESH_MS = 10_000

const FILTERS: { value: 'all' | ActivityKind; label: string; empty: string }[] = [
  { value: 'all', label: 'Tout', empty: "Aucune activité pour l'instant. Les prochaines invitations et réponses apparaîtront ici." },
  { value: 'confirmed', label: 'Confirmés', empty: 'Aucune confirmation récente.' },
  { value: 'declined', label: 'Refus', empty: 'Aucun refus récent.' },
  { value: 'waiting', label: 'Sans réponse', empty: 'Tout le monde a répondu.' },
  { value: 'invited', label: 'Invitations', empty: 'Aucune invitation envoyée récemment.' },
]

const LOOK: Record<ActivityKind, { Icon: typeof IconBell; tone: string }> = {
  confirmed: { Icon: IconCheck, tone: 'bg-green-50 text-green-700' },
  declined: { Icon: IconClose, tone: 'bg-red-50 text-red-600' },
  waiting: { Icon: IconClock, tone: 'bg-amber-50 text-amber-700' },
  invited: { Icon: IconEnvelope, tone: 'bg-teal-50 text-teal-dark' },
}

/** `media` : écrans sur lesquels cette cloche est affichée. Une page qui en rend deux (mise en page
 *  mobile et ordinateur) évite ainsi que la cloche masquée interroge aussi le serveur.
 *  Le menu est un volet en bas d'écran sur téléphone, un menu déroulant ailleurs (globals.css). */
export function ActivityBell({ media, className = '' }: { media?: string; className?: string }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | ActivityKind>('all')
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [rings, setRings] = useState(0)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const bellRef = useRef<HTMLButtonElement>(null)
  const knownUnread = useRef<Set<string>>(new Set())
  // Lignes lues ici : un rafraîchissement parti avant l'enregistrement ne doit pas les rallumer.
  const readHere = useRef<Set<string>>(new Set())

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/benevoles/activite', { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const next = ((await response.json()) as { items: ActivityItem[] }).items
        .map(item => readHere.current.has(item.key) ? { ...item, unread: false } : item)
      const unread = next.filter(i => i.unread).map(i => i.key)
      if (unread.some(key => !knownUnread.current.has(key))) setRings(n => n + 1)
      knownUnread.current = new Set(unread)
      setItems(next)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible' && (!media || window.matchMedia(media).matches)) void refresh()
    }
    tick()
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [refresh, media])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); bellRef.current?.focus() } }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])

  const markRead = useCallback(async (keys: string[]) => {
    if (keys.length === 0) return
    keys.forEach(k => readHere.current.add(k))
    setItems(list => list && list.map(i => keys.includes(i.key) ? { ...i, unread: false } : i))
    const result = await markActivityRead(keys).catch(() => ({ ok: false }))
    if (result.ok) return
    keys.forEach(k => readHere.current.delete(k))
    setItems(list => list && list.map(i => keys.includes(i.key) ? { ...i, unread: true } : i))
    setNotice({ text: "La lecture n'a pas pu être enregistrée.", error: true })
  }, [])

  async function remind(item: ActivityItem) {
    setNotice(null)
    const result = await remindAssignment(item.remindId!).catch(() => ({ ok: false, error: 'Connexion impossible. Réessaie dans un instant.' }))
    setNotice(result.ok ? { text: 'Relance envoyée.' } : { text: result.error ?? 'La relance a échoué.', error: true })
    await refresh()
  }

  const now = new Date()
  const unreadKeys = (items ?? []).filter(i => i.unread).map(i => i.key)
  const count = unreadKeys.length
  const shown = (items ?? []).filter(i => filter === 'all' || i.kind === filter)
  let lastHeading = ''

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        ref={bellRef}
        type="button"
        aria-label={count ? `Activité, ${count} non ${count > 1 ? 'lues' : 'lue'}` : 'Activité'}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => { setNotice(null); setOpen(o => !o); if (!open) void refresh() }}
        className={`relative w-11 h-11 lg:w-10 lg:h-10 rounded-full border flex items-center justify-center transition-colors ${open ? 'bg-teal-50 border-teal text-teal-dark' : 'bg-white border-teal/25 text-dark/70 hover:text-dark hover:border-teal/60'}`}
      >
        <span key={rings} className={rings ? 'bell-ring' : ''}><IconBell className="w-5 h-5" /></span>
        {count > 0 && (
          <span aria-hidden className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-coral text-white font-sans text-[11px] font-semibold flex items-center justify-center">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && <div aria-hidden className="activity-backdrop" onClick={() => setOpen(false)} />}
      {open && (
        <section id={panelId} aria-label="Activité" className="activity-panel flex flex-col bg-white border border-teal/20 shadow-xl overflow-hidden">
          <div className="flex items-center gap-1 pl-4 pr-2 pt-2 pb-1 lg:pr-4 lg:pt-3.5 lg:pb-2">
            <h2 className="flex-1 font-sans text-base font-semibold text-dark">Activité</h2>
            {count > 0 && (
              <ActionButton type="button" onClick={() => markRead(unreadKeys)} className="font-sans text-xs text-teal-dark hover:underline min-h-11 px-2 lg:min-h-0 lg:px-0 lg:py-1">
                Tout marquer comme lu
              </ActionButton>
            )}
            <button type="button" aria-label="Fermer" onClick={() => { setOpen(false); bellRef.current?.focus() }} className="lg:hidden w-11 h-11 flex items-center justify-center rounded-full text-dark/60">
              <IconClose className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-0.5 px-2.5 pb-2.5 shrink-0 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Filtrer l'activité">
            {FILTERS.map(f => (
              <button
                key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}
                className={`shrink-0 rounded-full px-3 min-h-11 lg:px-2.5 lg:min-h-0 lg:py-1.5 font-sans text-[13px] lg:text-xs whitespace-nowrap transition-colors ${filter === f.value ? 'bg-dark text-white' : 'text-dark/65 hover:bg-dark/5'}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain border-t border-dark/8">
            {!items && !failed && <p className="px-4 py-8 text-center font-sans text-sm text-dark/60">Chargement…</p>}
            {failed && !items && (
              <div className="px-4 py-8 text-center font-sans text-sm text-dark/70">
                <p>{"L'activité n'a pas pu être chargée."}</p>
                <ActionButton type="button" onClick={refresh} className="mt-2 px-3 py-1.5 rounded-lg border border-teal/40 text-xs font-medium text-teal-dark">Réessayer</ActionButton>
              </div>
            )}
            {items && shown.length === 0 && (
              <p className="px-8 py-8 text-center font-sans text-sm text-dark/60">{FILTERS.find(f => f.value === filter)!.empty}</p>
            )}
            {shown.map(item => {
              const heading = item.kind === 'waiting' ? 'En attente de réponse' : dayLabel(item.at, now)
              const showHeading = heading !== lastHeading
              lastHeading = heading
              const { Icon, tone } = LOOK[item.kind]
              const when = item.kind === 'waiting'
                ? `Invitation du ${new Date(item.at).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' })}`
                : sinceLabel(item.at, now)
              return (
                <div key={item.key}>
                  {showHeading && <h3 className="px-4 pt-3 pb-1 font-sans text-xs font-semibold text-dark/60">{heading}</h3>}
                  <div className={`flex items-start gap-3 px-4 py-2.5 ${item.unread ? 'bg-teal-50/70' : ''}`}>
                    <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${tone}`}><Icon className="w-4 h-4" /></span>
                    <div className="flex-1 min-w-0 font-sans">
                      <button type="button" disabled={!item.unread} title={item.unread ? 'Marquer comme lu' : undefined} onClick={() => void markRead([item.key])} className="block w-full text-left enabled:cursor-pointer">
                        <span className={`block text-sm text-dark ${item.unread ? 'font-semibold' : ''}`}>{item.title}</span>
                        <span className="block text-xs text-dark/60 mt-0.5">{item.detail}</span>
                        <span className="block text-xs text-dark/60 mt-0.5">{when}</span>
                      </button>
                      {item.remindId && (
                        <ActionButton type="button" onClick={() => remind(item)} className="mt-1.5 px-4 min-h-11 lg:px-3 lg:min-h-0 lg:py-1.5 rounded-lg border border-teal/50 text-xs font-medium text-dark hover:bg-teal-50">Relancer</ActionButton>
                      )}
                      {item.needsReplacement && (
                        <Link
                          href={`/benevoles/admin/plans?plan=${item.planId}`}
                          onClick={() => { void markRead([item.key]); setOpen(false) }}
                          className="inline-flex items-center mt-1.5 px-4 min-h-11 lg:px-3 lg:min-h-0 lg:py-1.5 rounded-lg border border-teal/50 text-xs font-medium text-dark hover:bg-teal-50"
                        >
                          Trouver un remplaçant
                        </Link>
                      )}
                    </div>
                    {item.unread && <span role="img" aria-label="Non lu" className="w-2 h-2 mt-1.5 shrink-0 rounded-full bg-coral" />}
                  </div>
                </div>
              )
            })}
          </div>

          <p role="status" data-notice={notice ? "" : undefined} className={`activity-footer shrink-0 px-4 py-2.5 border-t border-dark/8 font-sans text-xs ${notice?.error ? 'text-red-600' : 'text-dark/60'}`}>
            {notice?.text ?? (count ? 'Touche une ligne pour la marquer comme lue.' : 'Tout est lu.')}
          </p>
        </section>
      )}
    </div>
  )
}
