'use client'

import { ActionButton } from '@/app/components/ActionButton'
import { deletePlan } from '../actions'

/** Suppression d'un service, toujours précédée d'une confirmation : elle est définitive. */
export function DeletePlanButton({ planId, label }: { planId: string; label: string }) {
  return (
    <form
      action={deletePlan}
      onSubmit={e => {
        if (!window.confirm(`Supprimer ${label} ? Cette action est définitive.`)) e.preventDefault()
      }}
    >
      <input type="hidden" name="plan_id" value={planId} />
      <ActionButton type="submit" className="font-sans text-xs font-semibold text-white/80 hover:text-white transition-colors underline underline-offset-2 decoration-white/30">
        Supprimer le service
      </ActionButton>
    </form>
  )
}
