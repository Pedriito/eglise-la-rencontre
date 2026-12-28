import { createClient } from '@/lib/supabase/server'
import { BenevoleNav } from './_components/BenevoleNav'
import { BenevoleContentWrapper } from './_components/BenevoleContentWrapper'
import { PwaInstallBanner } from './_components/PwaInstallBanner'
import { Ouverture } from './_components/ouverture/Ouverture'
import { ServiceWorkerRegistrar } from './_components/ServiceWorkerRegistrar'

export default async function BenevoleLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return <><Ouverture />{children}</>

  const { data: profile } = await supabase
    .from('profiles')
    .select('first_name, last_name, permission')
    .eq('id', user.id)
    .single()

  return (
    <>
    <Ouverture />
    <div className="flex min-h-dvh">
      <BenevoleNav
        permission={profile?.permission ?? 'viewer'}
        firstName={profile?.first_name ?? ''}
        lastName={profile?.last_name ?? ''}
      />
      <BenevoleContentWrapper>
        {children}
      </BenevoleContentWrapper>
      <PwaInstallBanner />
      <ServiceWorkerRegistrar />
    </div>
    </>
  )
}
