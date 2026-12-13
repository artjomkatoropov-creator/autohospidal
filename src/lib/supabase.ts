import { createClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** True for keys that must never reach the browser (they bypass RLS). */
function isSecretKey(value: string): boolean {
  if (value.startsWith('sb_secret_')) return true
  // Legacy JWT keys: the role is inside the middle (payload) part.
  try {
    const payload = JSON.parse(atob(value.split('.')[1] ?? '')) as { role?: unknown }
    return payload.role === 'service_role'
  } catch {
    return false
  }
}

/** Problem with the .env config, or null if it looks fine. */
export const supabaseConfigError: 'missing' | 'secret_key' | null =
  !url || !key ? 'missing' : isSecretKey(key) ? 'secret_key' : null

// Placeholder values keep the app from crashing when .env is missing;
// the UI shows supabaseConfigError instead of making real requests.
export const supabase = createClient<Database>(
  url ?? 'http://localhost',
  supabaseConfigError === null && key ? key : 'missing-key',
)

/** Pings the Auth health endpoint to verify the URL and public key work. */
export async function checkSupabaseConnection(): Promise<boolean> {
  if (supabaseConfigError || !url || !key) return false
  const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } })
  return res.ok
}
