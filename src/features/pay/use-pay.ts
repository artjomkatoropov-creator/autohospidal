import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'
import { addDays, startOfWeek, todayInTallinn } from '@/lib/tallinn-time'

const earningsSchema = z.object({
  rate_cents: z.number(),
  minutes: z.number(),
  earned_cents: z.number(),
  running: z.boolean(),
  days: z.array(
    z.object({
      day: z.string(),
      first_start: z.string(),
      last_end: z.string(),
      running: z.boolean(),
      minutes: z.number(),
      earned_cents: z.number(),
      shifts: z.number(),
    }),
  ),
  orders: z.array(
    z.object({
      id: z.string(),
      number_year: z.number(),
      number: z.number(),
      status: z.string(),
      vehicle_label: z.string().nullable(),
      plate: z.string().nullable(),
      delivered_at: z.string().nullable(),
      created_at: z.string(),
      work_hours: z.number(),
      works: z.array(z.object({ name: z.string(), quantity: z.number(), unit: z.string() })),
    }),
  ),
})
export type Earnings = z.infer<typeof earningsSchema>

const payrollSchema = z.array(
  z.object({ user_id: z.string(), full_name: z.string(), role: z.string(), rate_cents: z.number(), minutes: z.number(), earned_cents: z.number() }),
)

export const PAY_PERIODS = ['week', 'month', 'lastMonth', 'custom'] as const
export type PayPeriod = (typeof PAY_PERIODS)[number]

/** Dates of a preset period (custom keeps what the user picked). */
export function payRange(period: Exclude<PayPeriod, 'custom'>): [string, string] {
  const today = todayInTallinn()
  const monthStart = `${today.slice(0, 7)}-01`
  if (period === 'week') return [startOfWeek(today), today]
  if (period === 'month') return [monthStart, today]
  const lastMonthEnd = addDays(monthStart, -1)
  return [`${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd]
}

/** Hours at work × rate, days and done orders (no customer prices). Own, or owner: anyone's. */
export function useEarnings(userId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ['earnings', userId, from, to],
    enabled: !!userId && from <= to,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_earnings', { p_user: userId!, p_from: from, p_to: to })
      if (error) throw error
      return earningsSchema.parse(data)
    },
  })
}

/** Owner: hours and pay of every staff member. */
export function usePayroll(from: string, to: string) {
  return useQuery({
    queryKey: ['payroll', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('company_payroll', { p_from: from, p_to: to })
      if (error) throw error
      return payrollSchema.parse(data)
    },
  })
}

/** Rate history of one person, newest first. */
export function useRates(userId: string) {
  return useQuery({
    queryKey: ['rates', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('staff_pay_rates')
        .select('id, valid_from, hourly_rate_cents')
        .eq('user_id', userId)
        .order('valid_from', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useSetRate(userId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { rateCents: number; validFrom: string }) => {
      const { error } = await supabase.rpc('set_hourly_rate', { p_user: userId, p_rate_cents: v.rateCents, p_valid_from: v.validFrom })
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['rates', userId] })
      void qc.invalidateQueries({ queryKey: ['earnings', userId] })
      void qc.invalidateQueries({ queryKey: ['payroll'] })
    },
  })
}
