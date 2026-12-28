'use client'

import { IconClose } from '@/app/benevoles/_components/Icons'
import { useState, useEffect } from 'react'

const styles = {
  success: 'bg-green-50 border-green-200 text-green-700',
  error:   'bg-red-50 border-red-200 text-red-600',
  info:    'bg-blue-50 border-blue-200 text-blue-700',
}

export function FlashMessage({
  message,
  type = 'success',
}: {
  message: string
  type?: 'success' | 'error' | 'info'
}) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 5000)
    return () => clearTimeout(t)
  }, [])

  if (!visible) return null

  return (
    <div className={`flex items-center justify-between rounded-xl border px-4 py-3 font-sans text-sm ${styles[type]}`}>
      <span>{message}</span>
      <button
        onClick={() => setVisible(false)}
        aria-label="Fermer"
        className="w-11 h-11 -my-3 -mr-3 ml-1 shrink-0 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity"
      >
        <IconClose className="w-4 h-4" />
      </button>
    </div>
  )
}
