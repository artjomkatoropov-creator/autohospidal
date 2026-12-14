import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'

const portalSchema = z.object({
  company: z.object({
    name: z.string(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
    email: z.string().nullable(),
  }),
  accounts_enabled: z.boolean(),
  booking_enabled: z.boolean(),
  guest_booking: z.boolean(),
})
export type PortalInfo = z.infer<typeof portalSchema>

/** Company card for the customer cabinet pages (public). */
export function usePortalInfo(slug: string) {
  return useQuery({
    queryKey: ['portal', slug],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_portal_info', { p_slug: slug })
      if (error) throw error
      return data === null ? null : portalSchema.parse(data)
    },
  })
}

const accountSchema = z.object({
  customer_id: z.string(),
  slug: z.string().nullable(),
  company: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  language: z.enum(['et', 'ru', 'en']),
  marketing_consent: z.boolean(),
})
export type CustomerAccount = z.infer<typeof accountSchema>

export const myAccountQueryKey = (userId: string | undefined) => ['my-customer-account', userId] as const

/** The logged-in customer's account, or null (staff, or not registered yet). */
export function useMyCustomerAccount(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: myAccountQueryKey(user?.id),
    enabled: !!user && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_customer_account')
      if (error) throw error
      return data === null ? null : accountSchema.parse(data)
    },
  })
}

export type RegisterValues = { name: string; phone: string; marketing: boolean; language: string }

export function useRegisterCustomer(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: RegisterValues) => {
      const { error } = await supabase.rpc('register_customer', {
        p_slug: slug,
        p_name: v.name,
        p_phone: v.phone,
        p_language: v.language,
        p_marketing: v.marketing,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-customer-account'] }),
  })
}

/** Error code from register_customer for the page ("closed", "invalid", …). */
export function registerErrorKey(error: unknown) {
  const e = error as { message?: string; code?: string } | null
  if (e?.message === 'closed') return 'portal.errors.closed' as const
  if (e?.message === 'invalid') return 'portal.errors.invalid' as const
  if (e?.code === '23505') return 'portal.errors.already' as const
  if (e?.message === 'staff account') return 'portal.errors.staff' as const
  return null
}

export function portalLanguage(lang: string): 'et' | 'ru' | 'en' {
  return lang === 'ru' || lang === 'en' ? lang : 'et'
}
