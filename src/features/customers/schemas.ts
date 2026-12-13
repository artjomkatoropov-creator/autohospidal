import { z } from 'zod'

import type { Tables } from '@/lib/database.types'

import { CUSTOMER_KINDS, CUSTOMER_LANGUAGES } from './constants'
import { normalizePlate } from './plate'

export type Customer = Tables<'customers'>
export type Vehicle = Tables<'vehicles'>

const text = (max: number) => z.string().trim().max(max, { error: 'validation.tooLong' })
const orNull = (v: string) => (v === '' ? null : v)

// ---------------------------------------------------------------------------
// Customer
// ---------------------------------------------------------------------------
export const customerSchema = z.object({
  kind: z.enum(CUSTOMER_KINDS),
  name: z.string().trim().min(1, { error: 'validation.required' }).max(200, { error: 'validation.tooLong' }),
  regCode: text(20),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9 ()-]{5,20}$/.test(v), { error: 'validation.phone' }),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || z.email().safeParse(v).success, { error: 'validation.email' }),
  language: z.enum(CUSTOMER_LANGUAGES),
  marketingConsent: z.boolean(),
  notes: text(2000),
})

export type CustomerValues = z.infer<typeof customerSchema>

export const EMPTY_CUSTOMER: CustomerValues = {
  kind: 'person',
  name: '',
  regCode: '',
  phone: '',
  email: '',
  language: 'et',
  marketingConsent: false,
  notes: '',
}

export function toCustomerRow(v: CustomerValues) {
  return {
    kind: v.kind,
    name: v.name,
    reg_code: v.kind === 'company' ? orNull(v.regCode) : null,
    phone: orNull(v.phone),
    email: orNull(v.email.toLowerCase()),
    language: v.language,
    marketing_consent: v.marketingConsent,
    notes: orNull(v.notes),
  }
}

export function toCustomerFormValues(c: Customer): CustomerValues {
  return {
    kind: c.kind as CustomerValues['kind'],
    name: c.name,
    regCode: c.reg_code ?? '',
    phone: c.phone ?? '',
    email: c.email ?? '',
    language: c.language as CustomerValues['language'],
    marketingConsent: c.marketing_consent,
    notes: c.notes ?? '',
  }
}

// ---------------------------------------------------------------------------
// Vehicle
// ---------------------------------------------------------------------------
const thisYear = new Date().getFullYear()

export const vehicleSchema = z.object({
  plate: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .refine((v) => /^[A-Z0-9]{1,12}$/.test(normalizePlate(v)), { error: 'validation.plate' }),
  make: text(60),
  model: text(60),
  year: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d{4}$/.test(v) && +v >= 1900 && +v <= thisYear + 1), {
      error: 'validation.year',
    }),
  vin: z
    .string()
    .trim()
    .refine((v) => v === '' || /^[A-HJ-NPR-Z0-9]{17}$/.test(v.replace(/\s/g, '').toUpperCase()), {
      error: 'validation.vin',
    }),
  mileage: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d{1,7}$/.test(v.replace(/\s/g, '')) && +v.replace(/\s/g, '') <= 5_000_000), {
      error: 'validation.mileage',
    }),
  notes: text(2000),
})

export type VehicleValues = z.infer<typeof vehicleSchema>

export const EMPTY_VEHICLE: VehicleValues = { plate: '', make: '', model: '', year: '', vin: '', mileage: '', notes: '' }

export function toVehicleRow(v: VehicleValues) {
  const mileage = v.mileage.replace(/\s/g, '')
  return {
    plate: normalizePlate(v.plate),
    make: orNull(v.make),
    model: orNull(v.model),
    year: v.year === '' ? null : Number(v.year),
    vin: orNull(v.vin.replace(/\s/g, '').toUpperCase()),
    mileage_km: mileage === '' ? null : Number(mileage),
    notes: orNull(v.notes),
  }
}

export function toVehicleFormValues(v: Vehicle): VehicleValues {
  return {
    plate: v.plate,
    make: v.make ?? '',
    model: v.model ?? '',
    year: v.year === null ? '' : String(v.year),
    vin: v.vin ?? '',
    mileage: v.mileage_km === null ? '' : String(v.mileage_km),
    notes: v.notes ?? '',
  }
}
