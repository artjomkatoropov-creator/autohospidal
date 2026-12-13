import { useCurrentProfile } from './use-current-profile'

/** Owner and admin manage the catalog, customers, orders etc. */
export function useIsManager(): boolean {
  const { data } = useCurrentProfile()
  return data?.role === 'owner' || data?.role === 'admin'
}
