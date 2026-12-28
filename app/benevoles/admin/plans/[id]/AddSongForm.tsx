'use client'

import { ActionButton } from '@/app/components/ActionButton'
import { useState, useTransition, useMemo, useRef } from 'react'
import { addPlanSong } from '../actions'

type Song = {
  id: number
  title: string
  arrangements: { id: string; name: string; chord_chart_key: string | null; keys_available: string[] }[]
}

type Props = {
  planId: string
  songs: Song[]
  compact?: boolean
  /** Version tactile (mobile) : cibles d'au moins 44px, résultats affichés sous le champ. */
  touch?: boolean
}

export function AddSongForm({ planId, songs, compact = false, touch = false }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [selectedSong, setSelectedSong] = useState<Song | null>(null)
  const [selectedArrId, setSelectedArrId] = useState('')
  const [selectedKey, setSelectedKey] = useState('')
  const [open, setOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const filtered = useMemo(() => {
    if (!query.trim()) return songs.slice(0, 8)
    const q = query.toLowerCase()
    return songs.filter(s => s.title.toLowerCase().includes(q)).slice(0, 8)
  }, [query, songs])

  function pickSong(song: Song) {
    setSelectedSong(song)
    setQuery(song.title)
    setOpen(false)
    // Auto-sélectionne le premier arrangement et sa tonalité
    const arr = song.arrangements[0]
    setSelectedArrId(arr?.id ?? '')
    setSelectedKey(arr?.chord_chart_key ?? '')
  }

  function handleFocus() {
    setOpen(true)
    // Une fois le clavier ouvert, remonte le champ pour que les résultats restent visibles
    if (touch) setTimeout(() => rootRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 300)
  }

  function handleAdd() {
    if (!selectedSong) return
    const fd = new FormData()
    fd.set('plan_id', planId)
    fd.set('song_id', String(selectedSong.id))
    fd.set('arrangement_id', selectedArrId)
    fd.set('key_selected', selectedKey)
    startTransition(async () => {
      await addPlanSong(fd)
      setQuery('')
      setSelectedSong(null)
      setSelectedArrId('')
      setSelectedKey('')
    })
  }

  const currentArr = selectedSong?.arrangements.find(a => a.id === selectedArrId)
  const availableKeys = currentArr?.keys_available?.length
    ? currentArr.keys_available
    : currentArr?.chord_chart_key
      ? [currentArr.chord_chart_key]
      : []

  const field = touch ? 'h-12 rounded-xl px-3' : 'rounded-lg px-2 py-1.5 text-xs'

  return (
    <div ref={rootRef} className={`space-y-2 ${touch ? 'scroll-mt-28' : ''}`}>
      {/* Recherche chant */}
      <div className="relative">
        <input
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); setSelectedSong(null) }}
          onFocus={handleFocus}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          aria-label="Ajouter un chant"
          placeholder={touch ? 'Ajouter un chant…' : compact ? '+ Ajouter…' : 'Rechercher un chant…'}
          className={`w-full bg-white border border-teal/20 rounded-xl px-3 font-sans text-dark placeholder:text-dark/30 focus:outline-none focus:ring-1 focus:ring-teal/30 ${touch ? 'h-12' : compact ? 'py-1.5 text-xs' : 'py-2 text-sm'}`}
        />
        {open && query.length >= 0 && (
          <div className={`bg-white border border-teal/20 rounded-xl overflow-hidden ${touch ? 'mt-2 divide-y divide-teal/8' : 'absolute z-50 bottom-full mb-1 w-full shadow-lg'}`}>
            {filtered.length === 0 && (
              <p className="px-3 py-2 font-sans text-xs text-dark/40">Aucun résultat</p>
            )}
            {filtered.map(song => (
              <button
                key={song.id}
                type="button"
                // Garde le focus dans le champ ; la sélection attend le clic, pour qu'on puisse
                // faire défiler la page en partant d'un résultat sans le choisir.
                onMouseDown={e => e.preventDefault()}
                onClick={() => pickSong(song)}
                className={`w-full text-left px-3 font-sans text-dark hover:bg-teal/5 active:bg-teal/10 transition-colors ${touch ? 'min-h-12 py-2 text-[15px]' : 'py-2 text-sm'}`}
              >
                {song.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Arrangement + tonalité + bouton */}
      {selectedSong && (
        <div className="flex gap-1.5 flex-wrap">
          {selectedSong.arrangements.length > 1 && (
            <select
              value={selectedArrId}
              onChange={e => {
                setSelectedArrId(e.target.value)
                const arr = selectedSong.arrangements.find(a => a.id === e.target.value)
                setSelectedKey(arr?.chord_chart_key ?? '')
              }}
              className={`flex-1 min-w-0 bg-white border border-teal/20 ${field} font-sans text-dark focus:outline-none focus:ring-1 focus:ring-teal/30`}
            >
              {selectedSong.arrangements.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          )}

          {availableKeys.length > 1 ? (
            <select
              value={selectedKey}
              onChange={e => setSelectedKey(e.target.value)}
              className={`${touch ? 'w-20' : 'w-16'} bg-white border border-teal/20 ${field} font-sans text-dark focus:outline-none focus:ring-1 focus:ring-teal/30`}
            >
              {availableKeys.map(k => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          ) : (
            <input
              value={selectedKey}
              onChange={e => setSelectedKey(e.target.value)}
              placeholder="Ton."
              className={`${touch ? 'w-20' : 'w-14'} bg-white border border-teal/20 ${field} font-sans text-dark placeholder:text-dark/30 focus:outline-none focus:ring-1 focus:ring-teal/30`}
            />
          )}

          <ActionButton
            pending={isPending}
            type="button"
            onClick={handleAdd}
            disabled={isPending}
            aria-label="Ajouter ce chant"
            className={`bg-teal hover:bg-teal-dark disabled:opacity-40 text-white font-sans font-semibold transition-colors ${touch ? 'flex-1 h-12 px-4 rounded-xl text-sm' : 'shrink-0 px-3 py-1.5 rounded-lg text-xs'}`}
          >
            {touch ? 'Ajouter' : '✓'}
          </ActionButton>
        </div>
      )}
    </div>
  )
}
