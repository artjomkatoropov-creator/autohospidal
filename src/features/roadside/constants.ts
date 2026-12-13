import type { Tables } from '@/lib/database.types'

export const ROADSIDE_KINDS = ['tow', 'jump_start'] as const
export type RoadsideKind = (typeof ROADSIDE_KINDS)[number]
export const ROADSIDE_ZONES = ['city', 'outside'] as const
export type RoadsideZone = (typeof ROADSIDE_ZONES)[number]
export const ROADSIDE_STATUSES = ['new', 'on_way', 'done', 'cancelled'] as const

export type RoadsidePrice = { unit: number; min: number | null }

/** Autohospidal price list (incl. VAT) — used if the catalog has no match. */
const DEFAULTS: Record<RoadsideKind, Record<RoadsideZone, RoadsidePrice>> = {
  tow: { city: { unit: 3500, min: null }, outside: { unit: 90, min: 3500 } },
  jump_start: { city: { unit: 3000, min: null }, outside: { unit: 80, min: null } },
}

/** Current price from the company catalog (category "roadside"), else defaults. */
export function roadsidePrice(
  catalog: Pick<Tables<'service_catalog'>, 'name' | 'category' | 'unit' | 'price_cents' | 'min_charge_cents' | 'is_active'>[] | undefined,
  kind: RoadsideKind,
  zone: RoadsideZone,
): RoadsidePrice {
  const prefix = kind === 'tow' ? 'puksiir' : 'käivitus'
  const unit = zone === 'city' ? 'piece' : 'km'
  const item = catalog?.find(
    (c) => c.is_active && c.category === 'roadside' && c.unit === unit && c.name.toLowerCase().startsWith(prefix),
  )
  return item ? { unit: item.price_cents, min: item.min_charge_cents } : DEFAULTS[kind][zone]
}

/** Same formula as the database. */
export function computePrice(zone: RoadsideZone, price: RoadsidePrice, km: number | null) {
  if (zone === 'city') return price.unit
  return Math.max(Math.round((km ?? 0) * price.unit), price.min ?? 0)
}

export const STATUS_STYLES: Record<string, string> = {
  new: 'bg-primary text-primary-foreground',
  on_way: 'bg-amber-500 text-white',
  done: 'bg-emerald-600 text-white',
  cancelled: 'bg-muted text-muted-foreground',
}
