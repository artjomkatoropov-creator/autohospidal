import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

const infoSchema = z.object({
  company: z.string(),
  slug: z.string().nullable(),
  email: z.string(),
  status: z.enum(['valid', 'used', 'expired', 'revoked']),
})
export type CustomerInvitationInfo = z.infer<typeof infoSchema>

/** What an invitation link is (company, email, still valid?). */
export function useCustomerInvitationInfo(token: string) {
  return useQuery({
    queryKey: ['customer-invitation', token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('customer_invitation_info', { p_token: token })
      if (error) throw error
      return data === null ? null : infoSchema.parse(data)
    },
  })
}

export function useAcceptCustomerInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (token: string) => {
      const { data, error } = await supabase.rpc('accept_customer_invitation', { p_token: token })
      if (error) throw error
      return data
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-customer-account'] }),
  })
}

export function joinErrorKey(error: unknown) {
  const m = (error as { message?: string } | null)?.message
  if (m === 'other_email') return 'portal.join.otherAccount' as const
  if (m === 'staff account') return 'portal.errors.staff' as const
  if (m === 'already registered') return 'portal.join.alreadyRegistered' as const
  if (m === 'invitation not valid') return 'portal.join.used' as const
  return null
}
