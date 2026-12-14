import { useQuery } from '@tanstack/react-query'

import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

export const profileQueryKey = (userId: string | undefined) => ['profile', userId] as const

/**
 * The logged-in staff member with their company, or null if not onboarded yet.
 * A deactivated member comes back with is_active false and company null.
 */
export function useCurrentProfile() {
  const { user } = useAuth()

  return useQuery({
    queryKey: profileQueryKey(user?.id),
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, role, phone, is_active, company:companies(id, name)')
        .eq('id', user!.id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type Role = 'owner' | 'admin' | 'mechanic'
