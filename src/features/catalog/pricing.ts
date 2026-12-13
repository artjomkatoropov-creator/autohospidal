import type { Tables } from '@/lib/database.types'

export type CatalogItem = Tables<'service_catalog'>

/** Price without VAT, rounded to whole cents. 5200 at 24% → 4194. */
export function netCents(grossCents: number, vatRate: number): number {
  return Math.round(grossCents / (1 + vatRate / 100))
}

/** Name/description in the UI language, falling back to Estonian. */
export function localized(item: CatalogItem, language: string) {
  const ru = language === 'ru'
  return {
    name: (ru && item.name_ru) || item.name,
    description: (ru && item.description_ru) || item.description,
  }
}
