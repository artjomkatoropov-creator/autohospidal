import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { supabase } from '@/lib/supabase'

import { normalizePlate } from './plate'
import { toCustomerRow, toVehicleRow, type CustomerValues, type VehicleValues } from './schemas'

export const customersQueryKey = ['customers'] as const

const LIST_LIMIT = 100

/** Removes characters that have a meaning in PostgREST filters. */
function cleanSearch(value: string): string {
  return value.replace(/[,()*%\\:."']/g, ' ').trim()
}

/**
 * Customers of the company with their cars.
 * Search matches name, phone, email or plate ("123abc" finds "123 ABC").
 */
export type CabinetFilter = 'all' | 'yes' | 'no'

export function useCustomers(search: string, cabinet: CabinetFilter = 'all') {
  const term = cleanSearch(search)
  return useQuery({
    queryKey: [...customersQueryKey, 'list', term, cabinet],
    queryFn: async () => {
      // customer_accounts: one row per customer with a cabinet login (or none)
      const account = cabinet === 'yes' ? 'customer_accounts!inner(created_at)' : 'customer_accounts(created_at)'
      let query = supabase
        .from('customers')
        .select(`id, kind, name, phone, email, vehicles(id, plate, make, model), ${account}`)
        .order('name')
        .limit(LIST_LIMIT)
      if (cabinet === 'no') query = query.is('customer_accounts', null)

      if (term) {
        const filters = [`name.ilike.*${term}*`, `phone.ilike.*${term}*`, `email.ilike.*${term}*`]
        const plate = normalizePlate(term)
        if (plate) {
          const { data: cars, error } = await supabase
            .from('vehicles')
            .select('customer_id')
            .ilike('plate', `%${plate}%`)
            .limit(LIST_LIMIT)
          if (error) throw error
          const ids = [...new Set(cars.map((c) => c.customer_id))]
          if (ids.length) filters.push(`id.in.(${ids.join(',')})`)
        }
        query = query.or(filters.join(','))
      }

      const { data, error } = await query
      if (error) throw error
      return data
    },
    placeholderData: (previous) => previous,
  })
}

/** One customer with all their cars. */
export function useCustomer(id: string | undefined) {
  return useQuery({
    queryKey: [...customersQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*, vehicles(*)')
        .eq('id', id!)
        .order('created_at', { referencedTable: 'vehicles' })
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Finds a car by exact plate; returns its customer id or null. */
export async function findCustomerIdByPlate(plate: string): Promise<string | null> {
  const normalized = normalizePlate(plate)
  if (!normalized) return null
  const { data, error } = await supabase
    .from('vehicles')
    .select('customer_id')
    .eq('plate', normalized)
    .maybeSingle()
  if (error) throw error
  return data?.customer_id ?? null
}

/** Creates (id undefined) or updates a customer; resolves to the customer id. */
export function useSaveCustomer(id: string | undefined) {
  const queryClient = useQueryClient()
  const { data: profile } = useCurrentProfile()

  return useMutation({
    mutationFn: async (values: CustomerValues): Promise<string> => {
      const row = toCustomerRow(values)
      if (id) {
        const { data, error } = await supabase.from('customers').update(row).eq('id', id).select('id')
        if (error) throw error
        if (data.length === 0) throw new Error('forbidden')
        return id
      }
      if (!profile?.company) throw new Error('forbidden')
      const { data, error } = await supabase
        .from('customers')
        .insert({ ...row, company_id: profile.company.id })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  })
}

/** GDPR: deletes the customer and their cars for good. */
export function useDeleteCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('customers').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  })
}

/** Creates (vehicleId undefined) or updates a car of the customer. */
export function useSaveVehicle(customerId: string, vehicleId: string | undefined) {
  const queryClient = useQueryClient()
  const { data: profile } = useCurrentProfile()

  return useMutation({
    mutationFn: async (values: VehicleValues) => {
      const row = toVehicleRow(values)
      if (vehicleId) {
        const { data, error } = await supabase.from('vehicles').update(row).eq('id', vehicleId).select('id')
        if (error) throw error
        if (data.length === 0) throw new Error('forbidden')
        return
      }
      if (!profile?.company) throw new Error('forbidden')
      const { error } = await supabase
        .from('vehicles')
        .insert({ ...row, customer_id: customerId, company_id: profile.company.id })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  })
}

export function useDeleteVehicle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('vehicles').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  })
}
