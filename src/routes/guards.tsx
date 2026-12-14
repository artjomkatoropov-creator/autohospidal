import { Navigate, Outlet, useLocation } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { useAuth } from '@/features/auth/auth-context'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { AccessDisabledPage } from '@/pages/access-disabled-page'

/** Only for logged-out visitors (login, signup). Logged-in users go to the app. */
export function GuestOnly() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <FullPageSpinner />
  return session ? <Navigate to="/" replace /> : <Outlet />
}

/** Requires login; otherwise sends to /login. */
export function RequireAuth() {
  const { session, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <FullPageSpinner />
  return session ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />
}

/** Requires a company. Users without one are sent to onboarding (and back). */
export function RequireCompany({ withCompany }: { withCompany: boolean }) {
  const profile = useCurrentProfile()

  if (profile.isPending) return <FullPageSpinner />
  if (profile.isError) return <ErrorState onRetry={() => void profile.refetch()} />

  const hasCompany = profile.data !== null
  if (withCompany && profile.data && !profile.data.is_active) return <AccessDisabledPage />
  if (withCompany && !hasCompany) return <Navigate to="/onboarding" replace />
  if (!withCompany && hasCompany) return <Navigate to="/" replace />
  return <Outlet />
}
