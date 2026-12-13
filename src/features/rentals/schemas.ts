import { z } from 'zod'

import { normalizePlate } from '@/features/customers/plate'
import type { Tables } from '@/lib/database.types'
import { eurosToCents } from '@/lib/format'
import { fromTallinn, toTallinn } from '@/lib/tallinn-time'

export type FleetCar = Tables<'fleet_cars'>
export type Rental = Tables<'rentals'>

const money = z
  .string()
  .trim()
  .regex(/^\d{1,5}([.,]\d{1,2})?$/, { error: 'validation.money' })

const parseEuros = (v: string) => eurosToCents(Number(v.replace(',', '.')))
const centsToInput = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, '')

export const fleetCarSchema = z.object({
  plate: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[A-Z0-9]{1,10}$/.test(normalizePlate(v)), { error: 'validation.plate' }),
  make: z.string().trim().min(1, { error: 'validation.required' }).max(60, { error: 'validation.tooLong' }),
  model: z.string().trim().max(60, { error: 'validation.tooLong' }),
  year: z.string().trim().refine((v) => v === '' || (/^\d{4}$/.test(v) && +v >= 1950 && +v <= 2100), {
    error: 'validation.year',
  }),
  description: z.string().trim().max(300, { error: 'validation.tooLong' }),
  dailyPrice: money,
  replacementPrice: money,
  deposit: money,
  isActive: z.boolean(),
})
export type FleetCarValues = z.infer<typeof fleetCarSchema>

export function toFleetCarRow(v: FleetCarValues) {
  return {
    plate: v.plate === '' ? null : normalizePlate(v.plate),
    make: v.make,
    model: v.model || null,
    year: v.year === '' ? null : Number(v.year),
    description: v.description || null,
    daily_price_cents: parseEuros(v.dailyPrice),
    replacement_price_cents: parseEuros(v.replacementPrice),
    deposit_cents: parseEuros(v.deposit),
    is_active: v.isActive,
  }
}

export function toFleetCarValues(c?: FleetCar): FleetCarValues {
  return {
    plate: c?.plate ?? '',
    make: c?.make ?? '',
    model: c?.model ?? '',
    year: c?.year ? String(c.year) : '',
    description: c?.description ?? '',
    dailyPrice: centsToInput(c?.daily_price_cents ?? 2500),
    replacementPrice: centsToInput(c?.replacement_price_cents ?? 3000),
    deposit: centsToInput(c?.deposit_cents ?? 20000),
    isActive: c?.is_active ?? true,
  }
}

export const rentalSchema = z
  .object({
    customerId: z.string().min(1, { error: 'rentals.needCustomer' }),
    carId: z.string().min(1, { error: 'validation.required' }),
    kind: z.enum(['rental', 'replacement']),
    workOrderId: z.string(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'validation.required' }),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, { error: 'validation.required' }),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'validation.required' }),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, { error: 'validation.required' }),
    dailyPrice: money,
    deposit: money,
    conditionsConfirmed: z.boolean(),
    mileageOut: z.string().trim().regex(/^\d{0,7}$/, { error: 'validation.mileage' }),
    notes: z.string().trim().max(2000, { error: 'validation.tooLong' }),
  })
  .refine((v) => `${v.endDate}T${v.endTime}` > `${v.startDate}T${v.startTime}`, {
    path: ['endDate'],
    error: 'rentals.endBeforeStart',
  })
export type RentalValues = z.infer<typeof rentalSchema>

export function toRentalRow(v: RentalValues) {
  return {
    car_id: v.carId,
    kind: v.kind,
    work_order_id: v.workOrderId || null,
    starts_at: fromTallinn(v.startDate, v.startTime).toISOString(),
    ends_at: fromTallinn(v.endDate, v.endTime).toISOString(),
    daily_price_cents: parseEuros(v.dailyPrice),
    deposit_cents: parseEuros(v.deposit),
    conditions_confirmed: v.conditionsConfirmed,
    mileage_out: v.mileageOut === '' ? null : Number(v.mileageOut),
    notes: v.notes || null,
  }
}

export function toRentalValues(r: Rental): RentalValues {
  const s = toTallinn(r.starts_at)
  const e = toTallinn(r.ends_at)
  return {
    customerId: r.customer_id ?? '',
    carId: r.car_id,
    kind: r.kind as RentalValues['kind'],
    workOrderId: r.work_order_id ?? '',
    startDate: s.date,
    startTime: s.time,
    endDate: e.date,
    endTime: e.time,
    dailyPrice: centsToInput(r.daily_price_cents),
    deposit: centsToInput(r.deposit_cents),
    conditionsConfirmed: r.conditions_confirmed,
    mileageOut: r.mileage_out === null ? '' : String(r.mileage_out),
    notes: r.notes ?? '',
  }
}

/** Days and price the same way the database counts them. */
export function rentalPrice(v: Pick<RentalValues, 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'dailyPrice'>) {
  try {
    const ms = fromTallinn(v.endDate, v.endTime).getTime() - fromTallinn(v.startDate, v.startTime).getTime()
    if (!(ms > 0)) return null
    const days = Math.max(1, Math.ceil(ms / 86_400_000))
    return { days, total: days * parseEuros(v.dailyPrice) }
  } catch {
    return null
  }
}
