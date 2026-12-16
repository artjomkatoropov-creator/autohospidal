import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { useAuth } from '@/features/auth/auth-context'
import { supabase } from '@/lib/supabase'
import { addDays, fromTallinn, todayInTallinn } from '@/lib/tallinn-time'

const resultsSchema = z.object({
  orders_delivered: z.number(),
  work_hours: z.number(),
  shift_minutes: z.number(),
  services_done: z.number(),
  roadside_done: z.number(),
  appointments_arrived: z.number(),
  orders_in_progress: z.number(),
})
export type StaffResults = z.infer<typeof resultsSchema>

/** Work results without money: own, or (owner) any staff member's. */
export function useStaffResults(userId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ['staff-results', userId, from, to],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_results', { p_user: userId!, p_from: from, p_to: to })
      if (error) throw error
      return resultsSchema.parse(data)
    },
  })
}

/** Today and tomorrow: my bookings, my open orders, my open roadside calls. */
export function useMyDay() {
  const { user } = useAuth()
  const today = todayInTallinn()
  return useQuery({
    queryKey: ['my-day', user?.id, today],
    enabled: !!user,
    queryFn: async () => {
      const [appointments, orders, roadside] = await Promise.all([
        supabase
          .from('appointments')
          .select('id, title, starts_at, ends_at, status, contact_name, car_text, customer:customers(id, name), vehicle:vehicles(id, plate, make, model)')
          .eq('assigned_to', user!.id)
          .in('status', ['scheduled', 'arrived'])
          .gte('starts_at', fromTallinn(today, '00:00').toISOString())
          .lt('starts_at', fromTallinn(addDays(today, 2), '00:00').toISOString())
          .order('starts_at'),
        supabase
          .from('work_orders')
          .select('id, number_year, number, status, vehicle_label, complaint, customer:customers(id, name), vehicle:vehicles(id, plate)')
          .eq('assigned_to', user!.id)
          .neq('status', 'delivered')
          .order('created_at'),
        supabase
          .from('roadside_jobs')
          .select('id, kind, zone, status, pickup_address, contact_name, customer:customers(id, name)')
          .eq('assigned_to', user!.id)
          .in('status', ['new', 'on_way'])
          .order('created_at'),
      ])
      if (appointments.error) throw appointments.error
      if (orders.error) throw orders.error
      if (roadside.error) throw roadside.error
      return { appointments: appointments.data, orders: orders.data, roadside: roadside.data }
    },
  })
}

export function useUpdateMyProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { full_name: string; phone: string | null }) => {
      const { data, error } = await supabase.from('profiles').update(v).eq('id', user!.id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/** Logs out on every device (lost phone). */
export function useSignOutEverywhere() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signOut({ scope: 'global' })
      if (error) throw error
    },
  })
}
