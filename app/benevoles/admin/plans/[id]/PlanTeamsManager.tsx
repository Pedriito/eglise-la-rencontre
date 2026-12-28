'use client'

import { ActionButton } from '@/app/components/ActionButton'
import { useState, useTransition } from 'react'
import { setPlanTeams } from '../actions'
import type { TeamProgress } from '../teamProgress'

type Team = { id: string; name: string }

type Props = {
  planId: string
  teams: Team[]           // toutes les équipes disponibles
  currentTeamIds: string[] | null  // équipes actuellement sélectionnées (null = toutes)
  progress: { rows: TeamProgress[]; filled: number; total: number }
  pendingCount: number
}

/** Bloc « Équipes » de la tuile d'un service : avancement par équipe et choix des équipes. */
export function PlanTeamsManager({ planId, teams, currentTeamIds, progress, pendingCount }: Props) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [isPending, startTransition] = useTransition()
  const hasSelection = !!currentTeamIds && currentTeamIds.length > 0

  function openPicker() {
    // Repart de l'état enregistré à chaque ouverture, pas de la dernière saisie abandonnée.
    setSelected(new Set(currentTeamIds ?? []))
    setOpen(true)
  }

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleSave() {
    const fd = new FormData()
    fd.set('plan_id', planId)
    for (const id of selected) fd.append('team_ids[]', id)
    startTransition(async () => {
      await setPlanTeams(fd)
      setOpen(false)
    })
  }

  return (
    <div className="bg-white px-5 py-4 text-dark">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-3">
        <p className="font-sans text-sm font-semibold">
          {open
            ? 'Équipes de ce service'
            : progress.total > 0
              ? `Équipes · ${progress.filled} poste${progress.filled > 1 ? 's' : ''} sur ${progress.total}`
              : 'Équipes'}
        </p>
        {!open && pendingCount > 0 && (
          <p className="font-sans text-xs text-dark/50">{pendingCount} réponse{pendingCount > 1 ? 's' : ''} en attente</p>
        )}
      </div>

      {!open ? (
        <>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
            {progress.rows.map(team => (
              <li key={team.id}>
                <div className="flex items-baseline justify-between gap-2 font-sans text-sm">
                  <span className="truncate">{team.name}</span>
                  <span className="shrink-0 text-xs text-dark/50 tabular-nums">
                    {team.total > 0
                      ? `${team.filled} sur ${team.total}`
                      : `${team.people} inscrit${team.people > 1 ? 's' : ''}`}
                  </span>
                </div>
                {team.total > 0 && (
                  <div className="mt-1 h-1.5 rounded-full bg-dark/10 overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full bg-teal" style={{ width: `${(team.filled / team.total) * 100}%` }} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={openPicker}
            className="mt-4 w-full min-h-11 rounded-xl border-2 border-dashed border-teal/60 font-sans text-sm font-semibold text-teal-dark hover:bg-teal-50 transition-colors"
          >
            {hasSelection ? '+ Ajouter une équipe' : '+ Choisir les équipes'}
          </button>
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {teams.map(t => (
              <label
                key={t.id}
                className={`flex items-center gap-2 min-h-11 px-3 rounded-lg border cursor-pointer transition-colors ${
                  selected.has(t.id) ? 'border-teal bg-teal-50' : 'border-dark/10 hover:border-teal/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected.has(t.id)}
                  onChange={() => toggle(t.id)}
                  className="w-4 h-4 rounded accent-teal-dark shrink-0"
                />
                <span className="font-sans text-sm truncate">{t.name}</span>
              </label>
            ))}
          </div>
          {selected.size === 0 && (
            <p className="font-sans text-xs text-dark/50">Aucune sélection : toutes les équipes seront affichées.</p>
          )}
          <div className="flex gap-2">
            <ActionButton
              pending={isPending} inline
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className="flex-1 min-h-11 rounded-lg bg-teal-dark text-white font-sans text-sm font-semibold disabled:opacity-50 transition-opacity"
            >
              {isPending ? 'Enregistrement…' : 'Enregistrer'}
            </ActionButton>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 px-4 rounded-lg bg-dark/5 text-dark/70 font-sans text-sm hover:bg-dark/10 transition-colors"
            >
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
