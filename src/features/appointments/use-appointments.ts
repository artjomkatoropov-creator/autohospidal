import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { customersQueryKey } from '@/features/customers/use-customers'
import { ordersQueryKey } from '@/features/orders/use-orders'
import { supabase } from '@/lib/supabase'
import { fromTallinn } from '@/lib/tallinn-time'

import type { AppointmentStatus } from './constants'
import { toAppointmentRow, type AppointmentValues } from './schemas'

export const appointmentsQueryKey = ['appointments'] as const

const SELECT =
  '*, customer:customers(id, name, phone), vehicle:vehicles(id, plate, make, model), assignee:profiles(id, full_name)'

/** Bookings from date (incl.) to date (excl.), Tallinn calendar days. */
export function useAppointments(fromDate: string, toDate: string) {
  return useQuery({
    queryKey: [...appointmentsQueryKey, 'range', fromDate, toDate],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select(SELECT)
        .gte('starts_at', fromTallinn(fromDate, '00:00').toISOString())
        .lt('starts_at', fromTallinn(toDate, '00:00').toISOString())
        .order('starts_at')
      if (error) throw error
      return data
    },
  })
}

export type AppointmentWithDetails = NonNullable<ReturnType<typeof useAppointments>['data']>[number]

export function useAppointment(id: string | undefined) {
  return useQuery({
    queryKey: [...appointmentsQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('appointments').select(SELECT).eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Upcoming bookings of a customer (customer card). */
export function useCustomerAppointments(customerId: string | undefined) {
  return useQuery({
    queryKey: [...appointmentsQueryKey, 'customer', customerId],
    enabled: !!customerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select('id, title, starts_at, ends_at, status, assignee:profiles(id, full_name)')
        .eq('customer_id', customerId!)
        .eq('status', 'scheduled')
        .gte('ends_at', new Date().toISOString())
        .order('starts_at')
      if (error) throw error
      return data
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: appointmentsQueryKey }),
      queryClient.invalidateQueries({ queryKey: ordersQueryKey }),
      queryClient.invalidateQueries({ queryKey: customersQueryKey }),
    ])
}

export function useSaveAppointment(id: string | undefined) {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: AppointmentValues) => {
      const row = toAppointmentRow(values)
      if (id) {
        const { data, error } = await supabase.from('appointments').update(row).eq('id', id).select('id')
        if (error) throw error
        if (data.length === 0) throw new Error('forbidden')
        return
      }
      if (!profile?.company) throw new Error('forbidden')
      const { error } = await supabase.from('appointments').insert({ ...row, company_id: profile.company.id })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useSetAppointmentStatus(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (status: AppointmentStatus) => {
      const { data, error } = await supabase.from('appointments').update({ status }).eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

export function useDeleteAppointment() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('appointments').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

/** Every staff member: "did not come" / back to scheduled. */
export function useSetAttendance(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (status: 'scheduled' | 'no_show') => {
      const { error } = await supabase.rpc('set_appointment_attendance', { p_id: id, p_status: status })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** "Customer arrived": creates the work order; resolves to its id. */
export function useStartOrderFromAppointment() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (appointmentId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('start_work_order_from_appointment', {
        p_appointment_id: appointmentId,
      })
      if (error) throw error
      return data
    },
    onSuccess: invalidate,
  })
}
