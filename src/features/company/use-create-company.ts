import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

import type { OnboardingValues } from './schemas'
import { profileQueryKey } from './use-current-profile'

const orUndefined = (v: string) => (v === '' ? undefined : v)

export function useCreateCompany() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  return useMutation({
    mutationFn: async (v: OnboardingValues) => {
      const { error } = await supabase.rpc('create_company', {
        p_name: v.companyName,
        p_full_name: v.fullName,
        p_reg_code: orUndefined(v.regCode),
        p_vat_number: orUndefined(v.vatNumber),
        p_phone: orUndefined(v.phone),
        p_email: orUndefined(v.email),
        p_address: orUndefined(v.address),
      })
      // P0001 = already has a company (e.g. double click): just reload the profile.
      if (error && error.code !== 'P0001') throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileQueryKey(user?.id) }),
  })
}
