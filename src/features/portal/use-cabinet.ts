import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

// The database returns jsonb; these schemas give it types and catch surprises.
const vehicle = z.object({
  id: z.string(),
  plate: z.string(),
  make: z.string().nullable(),
  model: z.string().nullable(),
  year: z.number().nullable(),
  vin: z.string().nullable(),
  mileage_km: z.number().nullable(),
  has_history: z.boolean(),
})
export type MyVehicle = z.infer<typeof vehicle>

const order = z.object({
  id: z.string(),
  number_year: z.number(),
  number: z.number(),
  status: z.string(),
  status_changed_at: z.string(),
  created_at: z.string(),
  delivered_at: z.string().nullable(),
  vehicle_id: z.string().nullable(),
  plate: z.string().nullable(),
  vehicle_label: z.string().nullable(),
  mileage_km: z.number().nullable(),
  complaint: z.string().nullable(),
  total_gross_cents: z.number(),
  paid_at: z.string().nullable(),
  due_date: z.string().nullable(),
})
export type MyOrder = z.infer<typeof order>

const orderDetail = z.object({
  id: z.string(),
  number_year: z.number(),
  number: z.number(),
  status: z.string(),
  created_at: z.string(),
  delivered_at: z.string().nullable(),
  plate: z.string().nullable(),
  vehicle_label: z.string().nullable(),
  mileage_km: z.number().nullable(),
  complaint: z.string().nullable(),
  return_old_parts: z.boolean(),
  total_net_cents: z.number(),
  total_vat_cents: z.number(),
  total_gross_cents: z.number(),
  paid_at: z.string().nullable(),
  payment_method: z.string().nullable(),
  due_date: z.string().nullable(),
  company: z.object({
    name: z.string(),
    reg_code: z.string().nullable(),
    vat_number: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
  items: z.array(
    z.object({
      name: z.string(),
      type: z.string(),
      unit: z.string(),
      quantity: z.number(),
      unit_price_cents: z.number(),
      vat_rate: z.number(),
    }),
  ),
})
export type MyOrderDetail = z.infer<typeof orderDetail>

const appointment = z.object({
  id: z.string(),
  title: z.string().nullable(),
  starts_at: z.string(),
  ends_at: z.string(),
  status: z.string(),
  plate: z.string().nullable(),
  car_text: z.string().nullable(),
  can_cancel: z.boolean(),
})
export type MyAppointment = z.infer<typeof appointment>

const tireSet = z.object({
  id: z.string(),
  season: z.string(),
  brand: z.string().nullable(),
  size: z.string().nullable(),
  quantity: z.number(),
  with_rims: z.boolean(),
  tread_mm: z.number().nullable(),
  status: z.string(),
  stored_at: z.string().nullable(),
  returned_at: z.string().nullable(),
  plate: z.string().nullable(),
})
export type MyTireSet = z.infer<typeof tireSet>

export const cabinetQueryKey = ['cabinet'] as const

function rpcQuery<T>(name: string, fn: () => PromiseLike<{ data: unknown; error: unknown }>, schema: z.ZodType<T>, extra: unknown[] = []) {
  return {
    queryKey: [...cabinetQueryKey, name, ...extra],
    queryFn: async () => {
      const { data, error } = await fn()
      if (error) throw error
      return schema.parse(data)
    },
  }
}

export const useMyVehicles = (enabled = true) =>
  useQuery({ ...rpcQuery('vehicles', () => supabase.rpc('my_vehicles'), z.array(vehicle)), enabled })
export const useMyOrders = () => useQuery(rpcQuery('orders', () => supabase.rpc('my_orders'), z.array(order)))
export const useMyAppointments = () =>
  useQuery(rpcQuery('appointments', () => supabase.rpc('my_appointments'), z.array(appointment)))
export const useMyTireSets = () => useQuery(rpcQuery('tires', () => supabase.rpc('my_tire_sets'), z.array(tireSet)))
export const useMyOrder = (id: string) =>
  useQuery(rpcQuery('order', () => supabase.rpc('my_order', { p_id: id }), orderDetail.nullable(), [id]))

function useCabinetMutation<V>(fn: (v: V) => PromiseLike<{ error: unknown }>, alsoInvalidate: unknown[][] = []) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw error
    },
    onSuccess: () =>
      Promise.all([cabinetQueryKey, ...alsoInvalidate].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}

export type VehicleInput = { id: string | null; plate: string; make: string; model: string; year: number | null; mileage: number | null }

export const useSaveMyVehicle = () =>
  useCabinetMutation((v: VehicleInput) =>
    supabase.rpc('save_my_vehicle', {
      p_plate: v.plate,
      p_make: v.make,
      p_model: v.model,
      // left out = null in the database (no year / no mileage / new car)
      ...(v.year !== null && { p_year: v.year }),
      ...(v.mileage !== null && { p_mileage: v.mileage }),
      ...(v.id !== null && { p_id: v.id }),
    }),
  )

export const useDeleteMyVehicle = () => useCabinetMutation((id: string) => supabase.rpc('delete_my_vehicle', { p_id: id }))

export const useCancelMyAppointment = () =>
  useCabinetMutation((id: string) => supabase.rpc('cancel_my_appointment', { p_id: id }))

export type ProfileInput = { name: string; phone: string; language: 'et' | 'ru' | 'en'; marketing: boolean }

export const useUpdateMyCustomerProfile = () =>
  useCabinetMutation(
    (v: ProfileInput) =>
      supabase.rpc('update_my_profile', { p_name: v.name, p_phone: v.phone, p_language: v.language, p_marketing: v.marketing }),
    [['my-customer-account']],
  )

export const useDeleteMyAccount = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw error
      // The login no longer exists: drop the local session too.
      await supabase.auth.signOut({ scope: 'local' })
    },
    onSuccess: () => queryClient.clear(),
  })
}

/** Short error codes raised by cabinet functions → translation keys. */
export function cabinetErrorKey(error: unknown) {
  const m = (error as { message?: string } | null)?.message
  switch (m) {
    case 'invalid':
      return 'portal.errors.invalid' as const
    case 'plate_taken':
      return 'portal.cars.plateTaken' as const
    case 'has_history':
      return 'portal.cars.hasHistory' as const
    case 'too_late':
      return 'portal.bookings.tooLate' as const
    case 'unpaid':
      return 'portal.profile.unpaid' as const
    case 'active_order':
      return 'portal.profile.activeOrder' as const
    default:
      return null
  }
}
