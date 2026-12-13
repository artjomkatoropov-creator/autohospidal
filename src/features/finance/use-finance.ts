import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { ordersQueryKey } from '@/features/orders/use-orders'
import { supabase } from '@/lib/supabase'

export const PAYMENT_METHODS = ['cash', 'card', 'transfer'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const financeQueryKey = ['finance'] as const

export type Stats = {
  revenue_gross: number
  revenue_net: number
  revenue_vat: number
  orders: number
  avg_check: number
  paid_gross: number
  services_gross: number
  parts_gross: number
  by_day: { day: string; gross: number; orders: number }[]
  by_mechanic: { id: string | null; name: string | null; gross: number; orders: number }[]
  top_services: { name: string; gross: number; count: number }[]
  open_orders: number
  debt_gross: number
  debt_count: number
}

/** Owner-only statistics for a period (dates 'YYYY-MM-DD', Tallinn). */
export function useStats(from: string, to: string) {
  return useQuery({
    queryKey: [...financeQueryKey, 'stats', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('company_stats', { p_from: from, p_to: to })
      if (error) throw error
      return data as unknown as Stats
    },
  })
}

/** Delivered, unpaid orders with a total (debts), oldest due date first. */
export function useDebts(enabled = true) {
  return useQuery({
    queryKey: [...financeQueryKey, 'debts'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_orders')
        .select(
          'id, number_year, number, vehicle_label, total_gross_cents, delivered_at, due_date, reminded_at, payment_note, customer:customers(id, name, phone, kind), vehicle:vehicles(id, plate)',
        )
        .eq('status', 'delivered')
        .is('paid_at', null)
        .gt('total_gross_cents', 0)
        .order('due_date', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export type Debt = NonNullable<ReturnType<typeof useDebts>['data']>[number]

function useInvalidate() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: financeQueryKey }),
      queryClient.invalidateQueries({ queryKey: ordersQueryKey }),
    ])
}

type PaymentPatch = {
  paid_at?: string | null
  payment_method?: PaymentMethod | null
  due_date?: string | null
  reminded_at?: string | null
  payment_note?: string | null
}

export function useUpdatePayment() {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async ({ orderId, patch }: { orderId: string; patch: PaymentPatch }) => {
      if (!profile) throw new Error('forbidden')
      const { data, error } = await supabase.from('work_orders').update(patch).eq('id', orderId).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}
