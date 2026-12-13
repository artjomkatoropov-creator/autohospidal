import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { customersQueryKey } from '@/features/customers/use-customers'
import { ordersQueryKey } from '@/features/orders/use-orders'
import type { TablesInsert, TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

export const roadsideQueryKey = ['roadside'] as const

const SELECT =
  '*, customer:customers(id, name, phone), vehicle:vehicles(id, plate, make, model), driver:profiles(id, full_name), order:work_orders(id, number_year, number)'

export function useRoadsideJobs(open: boolean) {
  return useQuery({
    queryKey: [...roadsideQueryKey, 'list', open],
    queryFn: async () => {
      const q = supabase.from('roadside_jobs').select(SELECT)
      const { data, error } = await (open
        ? q.in('status', ['new', 'on_way']).order('created_at')
        : q.in('status', ['done', 'cancelled']).order('created_at', { ascending: false }).limit(100))
      if (error) throw error
      return data
    },
  })
}

export type RoadsideJob = NonNullable<ReturnType<typeof useRoadsideJobs>['data']>[number]

export function useRoadsideJob(id: string | undefined) {
  return useQuery({
    queryKey: [...roadsideQueryKey, 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('roadside_jobs').select(SELECT).eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: roadsideQueryKey }),
      queryClient.invalidateQueries({ queryKey: ordersQueryKey }),
      queryClient.invalidateQueries({ queryKey: customersQueryKey }),
    ])
}

type JobRow = Omit<TablesInsert<'roadside_jobs'>, 'company_id'>

export function useSaveRoadsideJob(id: string | undefined) {
  const invalidate = useInvalidate()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (row: JobRow): Promise<string> => {
      if (id) {
        const { data, error } = await supabase.from('roadside_jobs').update(row).eq('id', id).select('id')
        if (error) throw error
        if (data.length === 0) throw new Error('forbidden')
        return id
      }
      if (!profile?.company) throw new Error('forbidden')
      const { data, error } = await supabase
        .from('roadside_jobs')
        .insert({ ...row, company_id: profile.company.id })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: invalidate,
  })
}

export function useUpdateRoadsideJob(id: string) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (patch: TablesUpdate<'roadside_jobs'>) => {
      const { data, error } = await supabase.from('roadside_jobs').update(patch).eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}

/** Creates (or returns) the work order for the call; resolves to its id. */
export function useBillRoadsideJob() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (jobId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('roadside_to_work_order', { p_job_id: jobId })
      if (error) throw error
      return data
    },
    onSuccess: invalidate,
  })
}

export function useDeleteRoadsideJob() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('roadside_jobs').delete().eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: invalidate,
  })
}
