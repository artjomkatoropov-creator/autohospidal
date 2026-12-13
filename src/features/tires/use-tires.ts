import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import type { TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { toTireSetRow, type TireSetValues } from './schemas'

export const tiresQueryKey = ['tires'] as const

const SELECT =
  '*, customer:customers(id, name, phone, email, language), vehicle:vehicles(id, plate, make, model)'

export function useTireSets(status: 'stored' | 'returned') {
  return useQuery({
    queryKey: [...tiresQueryKey, 'list', status],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tire_sets')
        .select(SELECT)
        .eq('status', status)
        .order(status === 'stored' ? 'location' : 'returned_at', { ascending: status === 'stored' })
        .limit(status === 'returned' ? 200 : 1000)
      if (error) throw error
      return data
    },
  })
}

export type TireSetWithDetails = NonNullable<ReturnType<typeof useTireSets>['data']>[number]

export function useTireSet(id: string | undefined) {
  return useQuery({
    queryKey: [...tiresQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('tire_sets').select(SELECT).eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useCustomerTireSets(customerId: string | undefined) {
  return useQuery({
    queryKey: [...tiresQueryKey, 'customer', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tire_sets')
        .select('id, season, size, brand, location, status, quantity, with_rims, vehicle:vehicles(id, plate)')
        .eq('customer_id', customerId!)
        .order('status', { ascending: false })
        .order('updated_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: tiresQueryKey })
}

async function updateTireSet(id: string, patch: TablesUpdate<'tire_sets'>) {
  const { data, error } = await supabase.from('tire_sets').update(patch).eq('id', id).select('id')
  if (error) throw error
  if (data.length === 0) throw new Error('forbidden')
}

/** Create (returns new id) or update a set. */
export function useSaveTireSet(id: string | undefined) {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: TireSetValues): Promise<string> => {
      const row = toTireSetRow(values)
      if (id) {
        await updateTireSet(id, row)
        return id
      }
      if (!profile?.company) throw new Error('forbidden')
      const { data, error } = await supabase
        .from('tire_sets')
        .insert({ ...row, customer_id: values.customerId, company_id: profile.company.id })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: invalidate,
  })
}

/** Return to customer, or store again at a (new) place. */
export function useSetTireStatus(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (patch: { status: 'stored'; location: string } | { status: 'returned' }) =>
      updateTireSet(id, patch.status === 'stored' ? { ...patch, location: patch.location.trim().toUpperCase() } : patch),
    onSuccess: invalidate,
  })
}

export function useMarkTireReminded() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: string) => updateTireSet(id, { reminded_at: new Date().toISOString() }),
    onSuccess: invalidate,
  })
}

export function useDeleteTireSet() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('tire_sets').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}
