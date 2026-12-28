'use client'

import { IconChevronDown } from '@/app/benevoles/_components/Icons'
import { useState } from 'react'

/** Carte d'équipe repliable (mobile) : repliée par défaut si le viewer n'a pas
 *  d'affectation dans cette équipe pour ce service, pour alléger l'affichage. */
export function MobileTeamBlock({
  defaultExpanded,
  header,
  children,
}: {
  defaultExpanded: boolean
  header: React.ReactNode
  children: React.ReactNode
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.06)] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(e => !e)}
        className="w-full px-4 py-3 border-b border-teal/10 flex items-center justify-between gap-2 text-left"
      >
        {header}
        <IconChevronDown className={`w-4 h-4 text-dark/40 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && <div className="p-3 space-y-2">{children}</div>}
    </div>
  )
}
