import { parisDaysUntil } from '@/lib/timezone'
import { ActionButton } from '@/app/components/ActionButton'
import { IconCheck } from '../_components/Icons'
import { respondAssignment } from '../admin/plans/actions'

export type PendingResponse = {
  id: string
  title: string | null
  role: string | null
  serviceDate: string | null
}

const part = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString('fr-FR', { ...opts, timeZone: 'Europe/Paris' }).replace('.', '')

function delayLabel(days: number): string {
  if (days <= 0) return "Aujourd'hui"
  return days === 1 ? 'Demain' : `Dans ${days} jours`
}

/** Bloc « À confirmer » de l'accueil : une seule carte blanche, le corail étant réservé au compteur et
 *  aux pastilles de date. Réponses sous les infos sur téléphone, sur la même ligne à partir de `sm`. */
export function PendingResponses({ items, now }: { items: PendingResponse[]; now: Date }) {
  if (items.length === 0) return null
  return (
    <section>
      <div className="flex items-center gap-2.5 mb-3 px-1 lg:px-0">
        <h2 className="font-display text-2xl text-dark font-light">À confirmer</h2>
        <span className="min-w-6 h-6 px-1.5 rounded-full bg-coral text-white font-sans text-xs font-bold flex items-center justify-center shrink-0">
          {items.length}
        </span>
      </div>

      <ul className="bg-white rounded-2xl border border-dark/8 divide-y divide-dark/8">
        {items.map(({ id, title, role, serviceDate }) => {
          const days = serviceDate ? parisDaysUntil(serviceDate, now) : null
          const time = serviceDate
            ? new Date(serviceDate).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
            : null
          return (
            <li key={id} className="px-3.5 py-3 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                {serviceDate && (
                  <time dateTime={serviceDate} className="w-12 shrink-0 rounded-lg bg-coral text-white text-center py-1.5 leading-none">
                    <span className="block font-sans text-[11px] font-semibold capitalize">{part(serviceDate, { weekday: 'short' })}</span>
                    <span className="block font-display text-xl font-semibold lining-nums leading-none my-0.5">{part(serviceDate, { day: 'numeric' })}</span>
                    <span className="block font-sans text-[11px] font-semibold capitalize">{part(serviceDate, { month: 'short' })}</span>
                  </time>
                )}
                <div className="min-w-0">
                  <p className="font-sans text-sm font-semibold text-dark leading-snug">
                    {role ?? title ?? 'Service'}
                    {days !== null && (
                      <span className={`ml-2 text-xs ${days <= 7 ? 'font-semibold text-dark' : 'font-normal text-dark/60'}`}>{delayLabel(days)}</span>
                    )}
                  </p>
                  <p className="font-sans text-sm text-dark/60 mt-0.5">{[role ? title : null, time].filter(Boolean).join(' · ')}</p>
                </div>
              </div>

              <form action={respondAssignment} className="flex items-center gap-2 sm:shrink-0">
                <input type="hidden" name="assignment_id" value={id} />
                <ActionButton
                  type="submit" name="status" value="declined"
                  className="flex-1 sm:flex-none min-h-11 lg:min-h-9 px-4 rounded-full bg-white border border-dark/20 text-dark/70 font-sans text-sm font-medium hover:bg-dark/5 transition-colors disabled:opacity-50"
                >
                  Décliner
                </ActionButton>
                <ActionButton
                  type="submit" name="status" value="confirmed"
                  className="flex-[1.4] sm:flex-none min-h-11 lg:min-h-9 px-4 rounded-full bg-teal-dark text-white font-sans text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <IconCheck className="[stroke-width:2.25] w-4 h-4 shrink-0" />
                  Je serai présent·e
                </ActionButton>
              </form>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
