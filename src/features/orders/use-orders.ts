import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { customersQueryKey } from '@/features/customers/use-customers'
import type { TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import type { OrderStatus } from './constants'
import { toItemRow, toNewOrderRow, type ItemValues, type NewOrderValues } from './schemas'

export const ordersQueryKey = ['work_orders'] as const

const LIST_SELECT =
  'id, number_year, number, status, vehicle_label, total_gross_cents, created_at, status_changed_at, ' +
  'customer:customers(id, name), vehicle:vehicles(id, plate), assignee:profiles(id, full_name)'

export type OrderFilter = OrderStatus | 'active'

/** Orders of the company (a mechanic gets only their own, via RLS). */
export function useOrders(filter: OrderFilter) {
  return useQuery({
    queryKey: [...ordersQueryKey, 'list', filter],
    queryFn: async () => {
      let query = supabase
        .from('work_orders')
        .select(LIST_SELECT)
        .order('created_at', { ascending: false })
        .limit(200)
      query = filter === 'active' ? query.neq('status', 'delivered') : query.eq('status', filter)
      const { data, error } = await query.overrideTypes<OrderListRow[], { merge: false }>()
      if (error) throw error
      return data
    },
  })
}

export type OrderListRow = {
  id: string
  number_year: number
  number: number
  status: string
  vehicle_label: string | null
  total_gross_cents: number
  created_at: string
  status_changed_at: string
  customer: { id: string; name: string } | null
  vehicle: { id: string; plate: string } | null
  assignee: { id: string; full_name: string } | null
}

/** Number of open orders per status (for tabs and the dashboard). */
export function useOrderCounts() {
  return useQuery({
    queryKey: [...ordersQueryKey, 'counts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('work_orders').select('status').neq('status', 'delivered')
      if (error) throw error
      const counts: Partial<Record<OrderStatus | 'active', number>> = { active: data.length }
      for (const row of data) {
        const s = row.status as OrderStatus
        counts[s] = (counts[s] ?? 0) + 1
      }
      return counts
    },
  })
}

/** One order with customer, car, mechanic and lines. */
export function useOrder(id: string | undefined) {
  return useQuery({
    queryKey: [...ordersQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_orders')
        .select(
          '*, customer:customers(*), vehicle:vehicles(*), assignee:profiles(id, full_name), items:work_order_items(*)',
        )
        .eq('id', id!)
        .order('sort_order', { referencedTable: 'work_order_items' })
        .order('created_at', { referencedTable: 'work_order_items' })
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type OrderWithDetails = NonNullable<ReturnType<typeof useOrder>['data']>

/** Orders of one customer, newest first (history on the customer card). */
export function useCustomerOrders(customerId: string | undefined) {
  return useQuery({
    queryKey: [...ordersQueryKey, 'customer', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_orders')
        .select('id, number_year, number, status, vehicle_label, total_gross_cents, created_at, vehicle:vehicles(id, plate)')
        .eq('customer_id', customerId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Staff of the company (to assign a mechanic). */
export function useStaff() {
  return useQuery({
    queryKey: ['staff'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, full_name, role').eq('is_active', true).order('full_name')
      if (error) throw error
      return data
    },
  })
}

/** Own company with all details (for the printed form). */
export function useCompany() {
  const { data: profile } = useCurrentProfile()
  const companyId = profile?.company?.id
  return useQuery({
    queryKey: ['company', companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase.from('companies').select('*').eq('id', companyId!).single()
      if (error) throw error
      return data
    },
  })
}

function useInvalidateOrders() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ordersQueryKey }),
      // intake mileage updates the car
      queryClient.invalidateQueries({ queryKey: customersQueryKey }),
    ])
}

export function useCreateOrder() {
  const invalidate = useInvalidateOrders()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: NewOrderValues): Promise<string> => {
      if (!profile?.company) throw new Error('forbidden')
      const { data, error } = await supabase
        .from('work_orders')
        .insert({ ...toNewOrderRow(values), company_id: profile.company.id })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: invalidate,
  })
}

export function useUpdateOrder(id: string) {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: async (patch: TablesUpdate<'work_orders'>) => {
      const { data, error } = await supabase.from('work_orders').update(patch).eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

/** Mechanic: take a free order (nobody assigned) for myself. */
export function useTakeOrder() {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('take_work_order', { p_id: id })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useDeleteOrder() {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('work_orders').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

/** Adds (itemId undefined) or changes a line of the order. */
export function useSaveItem(orderId: string, itemId: string | undefined) {
  const invalidate = useInvalidateOrders()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: ItemValues) => {
      const row = toItemRow(values)
      if (itemId) {
        const { data, error } = await supabase.from('work_order_items').update(row).eq('id', itemId).select('id')
        if (error) throw error
        if (data.length === 0) throw new Error('forbidden')
        return
      }
      if (!profile?.company) throw new Error('forbidden')
      const { error } = await supabase
        .from('work_order_items')
        .insert({ ...row, work_order_id: orderId, company_id: profile.company.id, sort_order: Date.now() % 1_000_000_000 })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useDeleteItem() {
  const invalidate = useInvalidateOrders()
  return useMutation({
    mutationFn: async (itemId: string) => {
      const { data, error } = await supabase.from('work_order_items').delete().eq('id', itemId).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}
