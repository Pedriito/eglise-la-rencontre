'use client'

import { ActionButton } from '@/app/components/ActionButton'
import { IconTrash } from '@/app/benevoles/_components/Icons'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { removeAssignmentAsync } from './actions'

/** Bouton « retirer » (poubelle rouge), avec confirmation : le premier appui recouvre la ligne
 *  d'un « Annuler / Retirer » — la ligne parente doit donc être en `relative`.
 *  Appelle l'action directement (pas de <form>/redirect) puis rafraîchit la vue en arrière-plan. */
export function RemoveAssignmentButton({
  assignmentId,
  planId,
  name,
  className,
}: {
  assignmentId: string
  planId: string
  /** Personne concernée, rappelée dans la question. */
  name: string
  className?: string
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [isPending, startTransition] = useTransition()

  function handleRemove() {
    startTransition(async () => {
      try {
        const result = await removeAssignmentAsync(assignmentId, planId)
        if (!result.ok) {
          console.error('[RemoveAssignmentButton]', result.error)
          setConfirming(false)
        }
      } catch (err) {
        console.error('[RemoveAssignmentButton]', err)
        setConfirming(false)
      }
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        aria-label={`Retirer ${name}`}
        onClick={() => setConfirming(true)}
        className={`${className ?? 'w-11 h-11 -my-1'} shrink-0 flex items-center justify-center rounded-xl text-red-500 hover:text-red-600 active:bg-red-50 transition-colors`}
      >
        <IconTrash className="w-5 h-5" />
      </button>

      {confirming && (
        <div className="absolute inset-0 z-10 rounded-xl bg-white border border-red-200 pl-3.5 pr-1.5 flex items-center gap-1.5">
          <p className="flex-1 min-w-0 truncate font-sans text-sm text-dark">Retirer {name} ?</p>
          <ActionButton
            pending={isPending}
            type="button"
            disabled={isPending}
            onClick={() => setConfirming(false)}
            className="h-11 px-3 shrink-0 rounded-xl font-sans text-sm text-dark/60 active:bg-dark/5 disabled:opacity-40"
          >Annuler</ActionButton>
          <ActionButton
            pending={isPending}
            type="button"
            disabled={isPending}
            onClick={handleRemove}
            className="h-11 px-3.5 shrink-0 rounded-xl bg-red-50 font-sans text-sm font-semibold text-red-600 active:bg-red-100 disabled:opacity-40"
          >Retirer</ActionButton>
        </div>
      )}
    </>
  )
}
