import { z } from 'zod'

import { UNITS } from '@/features/catalog/constants'
import type { Tables } from '@/lib/database.types'
import { eurosToCents } from '@/lib/format'

import { ITEM_TYPES } from './constants'

export type WorkOrder = Tables<'work_orders'>
export type WorkOrderItem = Tables<'work_order_items'>

const MONEY = /^\d{1,7}([.,]\d{1,2})?$/
const QUANTITY = /^\d{1,5}([.,]\d{1,2})?$/
const toNumber = (v: string) => Number(v.replace(',', '.'))
const orNull = (v: string) => (v === '' ? null : v)
const text = (max: number) => z.string().trim().max(max, { error: 'validation.tooLong' })
const mileage = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{1,7}$/.test(v.replace(/\s/g, '')) && +v.replace(/\s/g, '') <= 5_000_000), {
    error: 'validation.mileage',
  })
const toMileage = (v: string) => (v.replace(/\s/g, '') === '' ? null : Number(v.replace(/\s/g, '')))

// ---------------------------------------------------------------------------
// New order
// ---------------------------------------------------------------------------
export const newOrderSchema = z.object({
  customerId: z.string().min(1, { error: 'orders.pickCustomer' }),
  vehicleId: z.string(),
  assignedTo: z.string(),
  mileage,
  complaint: text(2000),
  returnOldParts: z.boolean(),
})
export type NewOrderValues = z.infer<typeof newOrderSchema>

export function toNewOrderRow(v: NewOrderValues) {
  return {
    customer_id: v.customerId,
    vehicle_id: orNull(v.vehicleId),
    assigned_to: orNull(v.assignedTo),
    mileage_km: toMileage(v.mileage),
    complaint: orNull(v.complaint),
    return_old_parts: v.returnOldParts,
  }
}

// ---------------------------------------------------------------------------
// Order details (editable on the order page)
// ---------------------------------------------------------------------------
export const orderDetailsSchema = z.object({
  assignedTo: z.string(),
  mileage,
  complaint: text(2000),
  notes: text(4000),
  returnOldParts: z.boolean(),
})
export type OrderDetailsValues = z.infer<typeof orderDetailsSchema>

export function toOrderDetailsValues(o: WorkOrder): OrderDetailsValues {
  return {
    assignedTo: o.assigned_to ?? '',
    mileage: o.mileage_km === null ? '' : String(o.mileage_km),
    complaint: o.complaint ?? '',
    notes: o.notes ?? '',
    returnOldParts: o.return_old_parts,
  }
}

/** Mechanics may only send the fields they are allowed to change. */
export function toOrderDetailsRow(v: OrderDetailsValues, isManager: boolean) {
  const base = { mileage_km: toMileage(v.mileage), notes: orNull(v.notes) }
  if (!isManager) return base
  return {
    ...base,
    assigned_to: orNull(v.assignedTo),
    complaint: orNull(v.complaint),
    return_old_parts: v.returnOldParts,
  }
}

// ---------------------------------------------------------------------------
// Order line (service or part)
// ---------------------------------------------------------------------------
export const itemSchema = z.object({
  type: z.enum(ITEM_TYPES),
  catalogItemId: z.string(),
  name: z.string().trim().min(1, { error: 'validation.required' }).max(200, { error: 'validation.tooLong' }),
  unit: z.enum(UNITS),
  quantity: z
    .string()
    .trim()
    .refine((v) => QUANTITY.test(v) && toNumber(v) > 0, { error: 'validation.quantity' }),
  unitPrice: z.string().trim().min(1, { error: 'validation.required' }).regex(MONEY, { error: 'validation.money' }),
  vatRate: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}([.,]\d{1,2})?$/.test(v) && toNumber(v) <= 100, { error: 'validation.vatRate' }),
})
export type ItemValues = z.infer<typeof itemSchema>

export function toItemRow(v: ItemValues) {
  return {
    type: v.type,
    catalog_item_id: orNull(v.catalogItemId),
    name: v.name,
    unit: v.unit,
    quantity: toNumber(v.quantity),
    unit_price_cents: eurosToCents(toNumber(v.unitPrice)),
    vat_rate: toNumber(v.vatRate),
  }
}

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

export function toItemValues(i: WorkOrderItem): ItemValues {
  return {
    type: i.type as ItemValues['type'],
    catalogItemId: i.catalog_item_id ?? '',
    name: i.name,
    unit: i.unit as ItemValues['unit'],
    quantity: String(i.quantity).replace('.', ','),
    unitPrice: centsToInput(i.unit_price_cents),
    vatRate: String(i.vat_rate),
  }
}

export { centsToInput }

/** Live preview of the line total; null if the inputs are not valid yet. */
export function previewLineCents(quantity: string, unitPrice: string): number | null {
  if (!QUANTITY.test(quantity.trim()) || !MONEY.test(unitPrice.trim())) return null
  return Math.round(toNumber(quantity.trim()) * eurosToCents(toNumber(unitPrice.trim())))
}
