import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCurrentProfile } from '@/features/company/use-current-profile'
import { supabase } from '@/lib/supabase'

import { toCatalogRow, type CatalogItemValues } from './schemas'

export const catalogQueryKey = ['service_catalog'] as const

/** All services of the current company (RLS limits it to own company). */
export function useCatalog() {
  return useQuery({
    queryKey: catalogQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_catalog')
        .select('*')
        .order('sort_order')
        .order('name')
      if (error) throw error
      return data
    },
  })
}

/** Creates a service (id undefined) or updates an existing one. */
export function useSaveCatalogItem(id: string | undefined) {
  const queryClient = useQueryClient()
  const { data: profile } = useCurrentProfile()

  return useMutation({
    mutationFn: async (values: CatalogItemValues) => {
      const row = toCatalogRow(values)
      if (id) {
        const { data, error } = await supabase
          .from('service_catalog')
          .update(row)
          .eq('id', id)
          .select('id')
        if (error) throw error
        // RLS silently skips rows the user may not change.
        if (data.length === 0) throw new Error('forbidden')
        return
      }
      if (!profile?.company) throw new Error('forbidden')
      const { error } = await supabase
        .from('service_catalog')
        .insert({ ...row, company_id: profile.company.id, sort_order: 1000 })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogQueryKey }),
  })
}
