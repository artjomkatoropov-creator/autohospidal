import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase'

import { normalizePlate } from './plate'
import { customersQueryKey } from './use-customers'

const PLATE_RE = /^[A-Z0-9]{2,12}$/
const DELAY_MS = 400

/** Staff: is this plate already in our database? (debounced while typing) */
export function usePlateLookup(input: string) {
  const [plate, setPlate] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setPlate(normalizePlate(input)), DELAY_MS)
    return () => clearTimeout(timer)
  }, [input])

  return useQuery({
    queryKey: [...customersQueryKey, 'plate', plate],
    enabled: PLATE_RE.test(plate),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vehicles')
        .select('id, plate, make, model, year, mileage_km, customer_id, customer:customers(name)')
        .eq('plate', plate)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** The car changed owner: move it to another customer (its old orders stay with the previous one). */
export function useMoveVehicle() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ vehicleId, customerId }: { vehicleId: string; customerId: string }) => {
      const { data, error } = await supabase.from('vehicles').update({ customer_id: customerId }).eq('id', vehicleId).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: customersQueryKey }),
  })
}
