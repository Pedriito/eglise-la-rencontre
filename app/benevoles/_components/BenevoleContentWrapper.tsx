'use client'
import { usePathname } from 'next/navigation'

export function BenevoleContentWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isFullscreen = /\/setlist($|\/)/.test(pathname)
  return (
    <div className={`flex-1 lg:ml-60 min-w-0${isFullscreen ? '' : ' pb-28 lg:pb-0'}`}>
      {children}
    </div>
  )
}
