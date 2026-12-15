import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

const siteSchema = z.object({
  company: z.object({
    name: z.string(),
    phone: z.string().nullable(),
    address: z.string().nullable(),
    email: z.string().nullable(),
  }),
  accounts_enabled: z.boolean(),
  booking_enabled: z.boolean(),
  services: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      name_ru: z.string().nullable(),
      description: z.string().nullable(),
      description_ru: z.string().nullable(),
      category: z.string(),
      unit: z.string(),
      price_cents: z.number(),
      price_is_from: z.boolean(),
      min_charge_cents: z.number().nullable(),
      bookable: z.boolean(),
    }),
  ),
  rental: z.object({
    cars: z.number(),
    daily_price_cents: z.number().nullable(),
    replacement_price_cents: z.number().nullable(),
    deposit_cents: z.number().nullable(),
  }),
  reviews: z
    .object({
      avg: z.number().nullable(),
      count: z.number(),
      items: z.array(z.object({ rating: z.number(), comment: z.string().nullable(), created_at: z.string(), name: z.string() })),
    })
    .optional(),
})
export type SiteInfo = z.infer<typeof siteSchema>
export type SiteService = SiteInfo['services'][number]

/** Everything the public home page shows (no login). */
export function useSiteInfo(slug: string) {
  return useQuery({
    queryKey: ['site', slug],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_site_info', { p_slug: slug })
      if (error) throw error
      return data === null ? null : siteSchema.parse(data)
    },
  })
}

/** "tel:" link from a printed phone number. */
export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}
