// Must match the check constraints in the service_catalog migration.
export const CATEGORIES = [
  'repair',
  'diagnostics',
  'tires',
  'storage',
  'roadside',
  'rental',
  'materials',
  'other',
] as const
export type Category = (typeof CATEGORIES)[number]

export const UNITS = ['piece', 'hour', 'set', 'day', 'km'] as const
export type Unit = (typeof UNITS)[number]

export const DEFAULT_VAT_RATE = 24
