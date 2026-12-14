import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

export const staffQueryKey = ['company-staff'] as const

/** Owner: all staff with login email and status. */
export function useCompanyStaff() {
  return useQuery({
    queryKey: staffQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('company_staff')
      if (error) throw error
      return data
    },
  })
}

export type StaffMember = NonNullable<ReturnType<typeof useCompanyStaff>['data']>[number]

/** Owner: invitations not used yet (open, expired or revoked recently). */
export function useInvitations() {
  return useQuery({
    queryKey: [...staffQueryKey, 'invitations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('staff_invitations')
        .select('id, email, full_name, role, expires_at, accepted_at, revoked_at, created_at')
        .is('accepted_at', null)
        .is('revoked_at', null)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: staffQueryKey }),
      queryClient.invalidateQueries({ queryKey: ['staff'] }),
    ])
}

/** Returns the full invitation link (the secret is shown only now). */
export function useInviteStaff() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (v: { email: string; fullName: string; role: 'admin' | 'mechanic' }) => {
      const { data, error } = await supabase.rpc('invite_staff', {
        p_email: v.email,
        p_full_name: v.fullName,
        p_role: v.role,
      })
      if (error) throw error
      return `${window.location.origin}/invite/${data}`
    },
    onSuccess: invalidate,
  })
}

export function useRevokeInvitation() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('staff_invitations')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

export function useUpdateStaffMember() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (v: { id: string; role: string; active: boolean }) => {
      const { error } = await supabase.rpc('update_staff_member', { p_user: v.id, p_role: v.role, p_active: v.active })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

// ---------------------------------------------------------------------------
// Invited person
// ---------------------------------------------------------------------------

const infoSchema = z.object({
  company: z.string(),
  full_name: z.string(),
  email: z.string(),
  role: z.enum(['admin', 'mechanic']),
  status: z.enum(['valid', 'used', 'expired', 'revoked']),
})
export type InvitationInfo = z.infer<typeof infoSchema>

export function useInvitationInfo(token: string) {
  return useQuery({
    queryKey: ['invitation', token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_invitation_info', { p_token: token })
      if (error) throw error
      return data === null ? null : infoSchema.parse(data)
    },
  })
}

export function useAcceptInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (token: string) => {
      const { error } = await supabase.rpc('accept_staff_invitation', { p_token: token })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries(),
  })
}

/** Can new companies be created? (dev: yes; production: no, staff join by invitation) */
export function useSignupOpen() {
  return useQuery({
    queryKey: ['company-signup-open'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('company_signup_open')
      if (error) throw error
      return data
    },
  })
}
