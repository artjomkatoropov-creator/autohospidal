import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import type { TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { fromTallinn } from '@/lib/tallinn-time'

import { toFleetCarRow, toRentalRow, type FleetCarValues, type RentalValues } from './schemas'

export const rentalsQueryKey = ['rentals'] as const

export function useFleetCars() {
  return useQuery({
    queryKey: [...rentalsQueryKey, 'cars'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('fleet_cars')
        .select('*')
        .order('is_active', { ascending: false })
        .order('sort_order')
        .order('make')
      if (error) throw error
      return data
    },
  })
}

const SELECT =
  '*, car:fleet_cars(id, make, model, plate), customer:customers(id, name, phone), order:work_orders(id, number_year, number)'

/** Rentals overlapping [from, to) (Tallinn dates). */
export function useRentals(from: string, to: string) {
  return useQuery({
    queryKey: [...rentalsQueryKey, 'range', from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rentals')
        .select(SELECT)
        .lt('starts_at', fromTallinn(to, '00:00').toISOString())
        .gt('ends_at', fromTallinn(from, '00:00').toISOString())
        .neq('status', 'cancelled')
        .order('starts_at')
      if (error) throw error
      return data
    },
  })
}

/** Cars out now and upcoming bookings. */
export function useOpenRentals(enabled = true) {
  return useQuery({
    queryKey: [...rentalsQueryKey, 'open'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rentals')
        .select(SELECT)
        .in('status', ['booked', 'active'])
        .order('starts_at')
      if (error) throw error
      return data
    },
  })
}

export type RentalWithDetails = NonNullable<ReturnType<typeof useRentals>['data']>[number]

export function useRental(id: string | undefined) {
  return useQuery({
    queryKey: [...rentalsQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('rentals').select(SELECT).eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useOrderRentals(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...rentalsQueryKey, 'order', orderId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rentals')
        .select('id, status, starts_at, ends_at, car:fleet_cars(id, make, model, plate)')
        .eq('work_order_id', orderId)
        .neq('status', 'cancelled')
        .order('starts_at')
      if (error) throw error
      return data
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: rentalsQueryKey })
}

async function checkedUpdate(table: 'rentals' | 'fleet_cars', id: string, patch: TablesUpdate<'rentals'> | TablesUpdate<'fleet_cars'>) {
  const { data, error } = await supabase.from(table).update(patch as never).eq('id', id).select('id')
  if (error) throw error
  if (data.length === 0) throw new Error('forbidden')
}

export function useSaveFleetCar(id: string | undefined) {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: FleetCarValues) => {
      const row = toFleetCarRow(values)
      if (id) return checkedUpdate('fleet_cars', id, row)
      if (!profile?.company) throw new Error('forbidden')
      const { error } = await supabase.from('fleet_cars').insert({ ...row, company_id: profile.company.id })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** The two rental cars listed on autohospidal.ee (plates to be filled in). */
export function useAddWebsiteCars() {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async () => {
      if (!profile?.company) throw new Error('forbidden')
      const company_id = profile.company.id
      const { error } = await supabase.from('fleet_cars').insert([
        { company_id, make: 'Audi', model: 'A4 Avant', year: 2006, description: 'automaat, diisel', sort_order: 1 },
        { company_id, make: 'Ford', model: 'Tourneo', year: 2004, description: 'diisel', sort_order: 2 },
      ])
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useSaveRental(id: string | undefined) {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: RentalValues): Promise<string> => {
      const row = toRentalRow(values)
      if (id) {
        await checkedUpdate('rentals', id, row)
        return id
      }
      if (!profile?.company) throw new Error('forbidden')
      const { data, error } = await supabase
        .from('rentals')
        .insert({ ...row, customer_id: values.customerId, company_id: profile.company.id })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: invalidate,
  })
}

export function useUpdateRental(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (patch: TablesUpdate<'rentals'>) => checkedUpdate('rentals', id, patch),
    onSuccess: invalidate,
  })
}

export function useDeleteRental() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('rentals').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}
