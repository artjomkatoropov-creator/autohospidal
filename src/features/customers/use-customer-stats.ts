import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

import { customersQueryKey } from './use-customers'

const schema = z.object({
  total: z.number(),
  with_cabinet: z.number(),
  new: z.number(),
  new_cabinets: z.number(),
  online_bookings: z.number(),
  cabinet_bookings: z.number(),
})
export type CustomerStats = z.infer<typeof schema>

/** Customer numbers for a period (owner/admin). */
export function useCustomerStats(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: [...customersQueryKey, 'stats', from, to],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('company_customer_stats', { p_from: from, p_to: to })
      if (error) throw error
      return schema.parse(data)
    },
  })
}
