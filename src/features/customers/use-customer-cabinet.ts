import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

import { customersQueryKey } from './use-customers'

const key = (customerId: string) => [...customersQueryKey, 'cabinet', customerId]

/** Cabinet login and the open invitation of one customer (staff view). */
export function useCustomerCabinet(customerId: string) {
  return useQuery({
    queryKey: key(customerId),
    queryFn: async () => {
      const [account, invitation] = await Promise.all([
        supabase.from('customer_accounts').select('created_at').eq('customer_id', customerId).maybeSingle(),
        supabase
          .from('customer_invitations')
          .select('id, email, expires_at, created_at')
          .eq('customer_id', customerId)
          .is('accepted_at', null)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      if (account.error) throw account.error
      if (invitation.error) throw invitation.error
      return { account: account.data, invitation: invitation.data }
    },
  })
}

/** Creates a one-time link; the secret is only in this response. */
export function useInviteCustomer(customerId: string, slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => {
      const { data, error } = await supabase.rpc('invite_customer', { p_customer_id: customerId, p_email: email })
      if (error) throw error
      return `${window.location.origin}/c/${slug}/join/${data}`
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(customerId) }),
  })
}

export function useRevokeCustomerInvitation(customerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('customer_invitations').update({ revoked_at: new Date().toISOString() }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(customerId) }),
  })
}

export function inviteErrorKey(error: unknown) {
  switch ((error as { message?: string } | null)?.message) {
    case 'invalid':
      return 'validation.email' as const
    case 'cabinets_off':
      return 'customers.cabinet.off' as const
    case 'has_account':
      return 'customers.cabinet.alreadyHas' as const
    default:
      return null
  }
}
