import { z } from 'zod'

import { eurosToCents } from '@/lib/format'

import { CATEGORIES, UNITS } from './constants'
import type { CatalogItem } from './pricing'

const MONEY = /^\d{1,7}([.,]\d{1,2})?$/
const toNumber = (v: string) => Number(v.replace(',', '.'))

const text = (max: number) => z.string().trim().max(max, { error: 'validation.tooLong' })

export const catalogItemSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(200, { error: 'validation.tooLong' }),
  nameRu: text(200),
  description: text(1000),
  descriptionRu: text(1000),
  category: z.enum(CATEGORIES),
  unit: z.enum(UNITS),
  price: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .regex(MONEY, { error: 'validation.money' }),
  vatRate: z
    .string()
    .trim()
    .refine((v) => /^\d{1,3}([.,]\d{1,2})?$/.test(v) && toNumber(v) <= 100, {
      error: 'validation.vatRate',
    }),
  priceIsFrom: z.boolean(),
  minCharge: z
    .string()
    .trim()
    .refine((v) => v === '' || MONEY.test(v), { error: 'validation.money' }),
  durationMin: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d{1,4}$/.test(v) && +v >= 1 && +v <= 1440), {
      error: 'validation.duration',
    }),
  isActive: z.boolean(),
})

export type CatalogItemValues = z.infer<typeof catalogItemSchema>

const orNull = (v: string) => (v === '' ? null : v)

/** Form values → database columns (money in cents). */
export function toCatalogRow(v: CatalogItemValues) {
  return {
    name: v.name,
    name_ru: orNull(v.nameRu),
    description: orNull(v.description),
    description_ru: orNull(v.descriptionRu),
    category: v.category,
    unit: v.unit,
    price_cents: eurosToCents(toNumber(v.price)),
    vat_rate: toNumber(v.vatRate),
    price_is_from: v.priceIsFrom,
    min_charge_cents: v.minCharge === '' ? null : eurosToCents(toNumber(v.minCharge)),
    duration_min: v.durationMin === '' ? null : Number(v.durationMin),
    is_active: v.isActive,
  }
}

const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

/** Database row → form values (for editing). */
export function toCatalogFormValues(item: CatalogItem): CatalogItemValues {
  return {
    name: item.name,
    nameRu: item.name_ru ?? '',
    description: item.description ?? '',
    descriptionRu: item.description_ru ?? '',
    category: item.category as CatalogItemValues['category'],
    unit: item.unit as CatalogItemValues['unit'],
    price: centsToInput(item.price_cents),
    vatRate: String(item.vat_rate),
    priceIsFrom: item.price_is_from,
    minCharge: item.min_charge_cents === null ? '' : centsToInput(item.min_charge_cents),
    durationMin: item.duration_min === null ? '' : String(item.duration_min),
    isActive: item.is_active,
  }
}

/** Parses the price field for the live "without VAT" preview; null if invalid. */
export function parsePriceInput(price: string, vatRate: string) {
  if (!MONEY.test(price.trim()) || !/^\d{1,3}([.,]\d{1,2})?$/.test(vatRate.trim())) return null
  return { cents: eurosToCents(toNumber(price.trim())), vat: toNumber(vatRate.trim()) }
}
