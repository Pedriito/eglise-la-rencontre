'use client'

import { ActionButton } from '@/app/components/ActionButton'
import { useState, useRef, useEffect, useTransition } from 'react'
import Link from 'next/link'
import { reorderPlanSongs, removePlanSong } from '../actions'
import { IconTrash } from '@/app/benevoles/_components/Icons'
import { PlanSongKeySelect } from './PlanSongKeySelect'

type PlanSong = {
  id: string
  key_selected: string | null
  songs: { id: number; title: string } | null
  arrangements?: { chord_chart_key: string | null; keys_available?: string[] | null } | null
}

type Props = {
  planId: string
  planSongs: PlanSong[]
  /** Admin ou éditeur : seuls eux peuvent réordonner, retirer un chant ou changer sa tonalité
   *  (les actions serveur refusent les autres). */
  canManage?: boolean
}

export function MobileSongsList({ planId, planSongs, canManage = false }: Props) {
  const [optimisticSongs, setOptimisticSongs] = useState(planSongs)
  const optimisticRef = useRef(planSongs)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (!isDraggingRef.current) {
      setOptimisticSongs(planSongs)
      optimisticRef.current = planSongs
    }
  }, [planSongs])

  const isDraggingRef    = useRef(false)
  const dragIdRef        = useRef<string | null>(null)
  const dragOverIdxRef   = useRef<number | null>(null)

  const [draggingId,    setDraggingId]    = useState<string | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  /** Chant dont on attend la confirmation de retrait. */
  const [confirmingId,  setConfirmingId]  = useState<string | null>(null)

  const rowRefs      = useRef<(HTMLDivElement | null)[]>([])
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Bloque le scroll immédiatement quand on pose le doigt sur une poignée
    function onTouchStart(e: TouchEvent) {
      const target = e.target as HTMLElement
      if (!target.closest('[data-drag-handle]')) return
      e.preventDefault()
    }

    function onTouchMove(e: TouchEvent) {
      if (!isDraggingRef.current) return
      e.preventDefault()

      const y     = e.touches[0].clientY
      const songs = optimisticRef.current
      // Position d'insertion : i = au-dessus de la ligne i, songs.length = en fin de liste
      let newIdx  = songs.length

      for (let i = 0; i < rowRefs.current.length; i++) {
        const el = rowRefs.current[i]
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (y < rect.top + rect.height / 2) { newIdx = i; break }
      }
      dragOverIdxRef.current = newIdx
      setDragOverIndex(newIdx)
    }

    function onTouchEnd() {
      if (!isDraggingRef.current) return

      const fromIdx = optimisticRef.current.findIndex(ps => ps.id === dragIdRef.current)
      const dropIdx = dragOverIdxRef.current
      // Le chant déplacé quitte sa place : ce qui le suit remonte d'un cran
      const toIdx   = dropIdx !== null && dropIdx > fromIdx ? dropIdx - 1 : dropIdx

      if (fromIdx !== -1 && toIdx !== null && fromIdx !== toIdx) {
        const next       = [...optimisticRef.current]
        const [item]     = next.splice(fromIdx, 1)
        next.splice(toIdx, 0, item)
        setOptimisticSongs(next)
        optimisticRef.current = next
        reorderPlanSongs(planId, next.map(ps => ps.id))
      }

      isDraggingRef.current  = false
      dragIdRef.current      = null
      dragOverIdxRef.current = null
      setDraggingId(null)
      setDragOverIndex(null)
    }

    container.addEventListener('touchstart',  onTouchStart, { passive: false })
    container.addEventListener('touchmove',   onTouchMove,  { passive: false })
    container.addEventListener('touchend',    onTouchEnd)
    container.addEventListener('touchcancel', onTouchEnd)

    return () => {
      container.removeEventListener('touchstart',  onTouchStart)
      container.removeEventListener('touchmove',   onTouchMove)
      container.removeEventListener('touchend',    onTouchEnd)
      container.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [planId])

  function handleRemove(planSongId: string) {
    setConfirmingId(null)
    // Suppression optimiste
    const next = optimisticRef.current.filter(ps => ps.id !== planSongId)
    setOptimisticSongs(next)
    optimisticRef.current = next
    const fd = new FormData()
    fd.set('plan_song_id', planSongId)
    fd.set('plan_id', planId)
    startTransition(() => removePlanSong(fd))
  }

  function handleKeyChange(planSongId: string, key: string) {
    const next = optimisticRef.current.map(ps => ps.id === planSongId ? { ...ps, key_selected: key } : ps)
    setOptimisticSongs(next)
    optimisticRef.current = next
  }

  function startDrag(id: string, index: number) {
    setConfirmingId(null)
    isDraggingRef.current  = true
    dragIdRef.current      = id
    dragOverIdxRef.current = index
    setDraggingId(id)
    setDragOverIndex(index)
    navigator.vibrate?.(20)
  }

  if (optimisticSongs.length === 0) {
    return (
      <p className="px-4 py-4 font-sans text-xs text-dark/40 italic text-center">Aucun chant ajouté</p>
    )
  }

  return (
    <div ref={containerRef} className="divide-y divide-teal/8">
      {optimisticSongs.map((ps, i) => {
        const isDragged    = ps.id === draggingId
        const isConfirming = ps.id === confirmingId
        const title = (
          <>
            <span className="font-sans text-xs text-dark/35 tabular-nums w-4 text-right shrink-0">{i + 1}</span>
            <span className="min-w-0">
              <span className="block font-sans text-[15px] text-dark font-medium leading-snug line-clamp-2">{ps.songs?.title ?? '—'}</span>
              {!canManage && ps.key_selected && (
                <span className="block font-sans text-xs text-dark/50 mt-0.5">Tonalité : {ps.key_selected}</span>
              )}
            </span>
          </>
        )
        return (
          <div key={ps.id}>
            {/* Indicateur de dépôt au-dessus */}
            {draggingId && dragOverIndex === i && (
              <div className="h-0.5 bg-teal mx-4 rounded-full" />
            )}

            <div
              ref={el => { rowRefs.current[i] = el }}
              className={`min-h-14 flex items-center transition-colors ${canManage ? 'pr-1.5' : 'pr-4'} ${isDragged ? 'opacity-40 bg-teal/5' : ''}`}
            >
              {/* Poignée drag */}
              {canManage && (
                <div
                  data-drag-handle="true"
                  className="touch-none shrink-0 w-11 self-stretch flex items-center justify-center text-dark/30 active:text-teal transition-colors"
                  onTouchStart={() => startDrag(ps.id, i)}
                >
                  <svg className="w-4 h-4 pointer-events-none" viewBox="0 0 14 14" fill="currentColor">
                    <rect x="2" y="2.5"  width="10" height="1.5" rx="0.75"/>
                    <rect x="2" y="6.25" width="10" height="1.5" rx="0.75"/>
                    <rect x="2" y="10"   width="10" height="1.5" rx="0.75"/>
                  </svg>
                </div>
              )}

              {/* Titre : toute la zone ouvre le chant */}
              {ps.songs?.id ? (
                <Link
                  href={`/benevoles/chants/${ps.songs.id}`}
                  className={`flex-1 min-w-0 self-stretch flex items-center gap-2.5 py-2 active:bg-teal/5 transition-colors ${canManage ? 'pr-2' : 'pl-4'}`}
                >
                  {title}
                </Link>
              ) : (
                <div className={`flex-1 min-w-0 flex items-center gap-2.5 py-2 ${canManage ? 'pr-2' : 'pl-4'}`}>{title}</div>
              )}

              {canManage && (isConfirming ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingId(null)}
                    className="h-11 px-3 rounded-xl font-sans text-sm text-dark/60 active:bg-dark/5"
                  >Annuler</button>
                  <ActionButton
                    pending={isPending}
                    type="button"
                    onClick={() => handleRemove(ps.id)}
                    disabled={isPending}
                    className="h-11 px-3.5 mr-1.5 rounded-xl bg-red-50 font-sans text-sm font-semibold text-red-600 active:bg-red-100 disabled:opacity-40"
                  >Retirer</ActionButton>
                </div>
              ) : (
                <>
                  <PlanSongKeySelect
                    touch
                    planId={planId}
                    planSongId={ps.id}
                    value={ps.key_selected}
                    originalKey={ps.arrangements?.chord_chart_key ?? null}
                    keysAvailable={ps.arrangements?.keys_available}
                    onChange={key => handleKeyChange(ps.id, key)}
                  />
                  <button
                    type="button"
                    onClick={() => setConfirmingId(ps.id)}
                    aria-label={`Retirer ${ps.songs?.title ?? 'ce chant'}`}
                    className="w-11 h-11 ml-1 shrink-0 flex items-center justify-center rounded-xl text-red-500 active:bg-red-50 transition-colors"
                  >
                    <IconTrash className="w-5 h-5" />
                  </button>
                </>
              ))}
            </div>
          </div>
        )
      })}

      {/* Indicateur de dépôt en fin de liste */}
      {draggingId && dragOverIndex === optimisticSongs.length && (
        <div className="h-0.5 bg-teal mx-4 rounded-full my-1" />
      )}
    </div>
  )
}
