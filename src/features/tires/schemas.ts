import { z } from 'zod'

import type { Tables } from '@/lib/database.types'

import { TIRE_SEASONS } from './constants'

export type TireSet = Tables<'tire_sets'>

const orNull = (v: string) => (v.trim() === '' ? null : v.trim())

export const tireSetSchema = z.object({
  customerId: z.string().min(1, { error: 'tires.needCustomer' }),
  vehicleId: z.string(),
  season: z.enum(TIRE_SEASONS),
  brand: z.string().trim().max(100, { error: 'validation.tooLong' }),
  size: z.string().trim().max(40, { error: 'validation.tooLong' }),
  quantity: z.string().regex(/^[1-8]$/, { error: 'tires.quantityRange' }),
  withRims: z.boolean(),
  treadMm: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d{1,2}([.,]\d)?$/.test(v) && Number(v.replace(',', '.')) <= 20), {
      error: 'tires.treadRange',
    }),
  location: z
    .string()
    .trim()
    .min(1, { error: 'tires.needLocation' })
    .max(20, { error: 'validation.tooLong' }),
  notes: z.string().trim().max(1000, { error: 'validation.tooLong' }),
})

export type TireSetValues = z.infer<typeof tireSetSchema>

export function toTireSetRow(v: TireSetValues) {
  return {
    vehicle_id: orNull(v.vehicleId),
    season: v.season,
    brand: orNull(v.brand),
    size: orNull(v.size),
    quantity: Number(v.quantity),
    with_rims: v.withRims,
    tread_mm: v.treadMm === '' ? null : Number(v.treadMm.replace(',', '.')),
    location: v.location.trim().toUpperCase(),
    notes: orNull(v.notes),
  }
}

export function toTireSetValues(s: TireSet): TireSetValues {
  return {
    customerId: s.customer_id,
    vehicleId: s.vehicle_id ?? '',
    season: s.season as TireSetValues['season'],
    brand: s.brand ?? '',
    size: s.size ?? '',
    quantity: String(s.quantity),
    withRims: s.with_rims,
    treadMm: s.tread_mm === null ? '' : String(s.tread_mm),
    location: s.location ?? '',
    notes: s.notes ?? '',
  }
}
