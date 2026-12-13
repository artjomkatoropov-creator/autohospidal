/** 2026, 7 → "2026-0007" */
export function formatOrderNumber(year: number, number: number): string {
  return `${year}-${String(number).padStart(4, '0')}`
}

/** Line total incl. VAT in cents (same rounding as the database). */
export function lineGrossCents(quantity: number, unitPriceCents: number): number {
  return Math.round(quantity * unitPriceCents)
}

/** 1.5 → "1,5" (et/ru use a comma). */
export function formatQuantity(quantity: number, language: string): string {
  return new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'et-EE', { maximumFractionDigits: 2 }).format(quantity)
}

/** The single VAT rate of all lines, or undefined if they differ. */
export function commonVatRate(items: { vat_rate: number }[]): number | undefined {
  const rates = new Set(items.map((i) => Number(i.vat_rate)))
  return rates.size === 1 ? [...rates][0] : undefined
}
