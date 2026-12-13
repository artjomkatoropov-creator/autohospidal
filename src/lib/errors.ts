import { isAuthError } from '@supabase/supabase-js'

import type { TranslationKey } from '@/lib/i18n/types'

const AUTH_ERROR_KEYS: Record<string, TranslationKey> = {
  invalid_credentials: 'errors.invalidCredentials',
  user_already_exists: 'errors.userExists',
  email_exists: 'errors.userExists',
  weak_password: 'errors.weakPassword',
  same_password: 'errors.samePassword',
  over_email_send_rate_limit: 'errors.rateLimit',
  over_request_rate_limit: 'errors.rateLimit',
  email_address_invalid: 'validation.email',
}

/**
 * Turns any error (Supabase Auth, database, network) into a translation key,
 * so users see a clear message instead of technical text.
 */
/** duplicateKey: a clearer message for this form's unique value (e.g. a taken storage place). */
export function errorToKey(error: unknown, duplicateKey?: TranslationKey): TranslationKey {
  if (isAuthError(error)) {
    if (error.name === 'AuthRetryableFetchError') return 'errors.network'
    if (error.code && error.code in AUTH_ERROR_KEYS) return AUTH_ERROR_KEYS[error.code]
    if (error.status === 429) return 'errors.rateLimit'
    return 'errors.generic'
  }
  if (error instanceof TypeError) return 'errors.network' // fetch failed
  if (isPostgrestError(error)) {
    if (error.code === '42501') return 'errors.forbidden' // RLS / privileges
    if (error.code === '23505') return duplicateKey ?? 'errors.duplicate' // unique value already exists
    if (error.code === '23P01') return 'errors.timeConflict' // overlapping booking
    return 'errors.generic'
  }
  if (error instanceof Error && error.message === 'forbidden') return 'errors.forbidden'
  return 'errors.generic'
}

function isPostgrestError(error: unknown): error is { code: string; message: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    'details' in error
  )
}
