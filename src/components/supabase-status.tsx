import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { checkSupabaseConnection, supabaseConfigError } from '@/lib/supabase'

type Status = 'checking' | 'ok' | 'error' | 'missing' | 'secret_key'

/** Temporary dev indicator: is the app connected to Supabase? */
export function SupabaseStatus() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Status>(supabaseConfigError ?? 'checking')

  useEffect(() => {
    if (supabaseConfigError) return
    let cancelled = false
    checkSupabaseConnection()
      .then((ok) => !cancelled && setStatus(ok ? 'ok' : 'error'))
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [])

  const tone = status === 'ok' ? 'text-green-700' : status === 'checking' ? 'text-muted-foreground' : 'text-destructive'
  return (
    <p className={`text-sm ${tone}`} role="status">
      {t(`supabase.${status}`)}
    </p>
  )
}
