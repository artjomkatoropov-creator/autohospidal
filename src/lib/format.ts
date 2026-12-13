// Formatting helpers for Estonia: dates DD.MM.YYYY in Europe/Tallinn, money in EUR.
// Money is stored in cents (integer) everywhere; convert only for display/input.

export const TIME_ZONE = 'Europe/Tallinn'
export const CURRENCY = 'EUR'

const LOCALE_BY_LANGUAGE: Record<string, string> = {
  et: 'et-EE',
  ru: 'ru-RU',
}

function toLocale(language: string): string {
  return LOCALE_BY_LANGUAGE[language] ?? 'et-EE'
}

/** 07.12.2026 — always DD.MM.YYYY, in Tallinn time, regardless of language. */
export function formatDate(value: Date | string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date(value))
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}.${get('month')}.${get('year')}`
}

/** 07.12.2026 14:05 — date plus 24h time, in Tallinn time. */
export function formatDateTime(value: Date | string): string {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
  return `${formatDate(value)} ${time}`
}

/** 1250 cents → "12,50 €" */
export function formatMoney(cents: number, language: string): string {
  return new Intl.NumberFormat(toLocale(language), {
    style: 'currency',
    currency: CURRENCY,
  }).format(cents / 100)
}

/** 12.5 euros → 1250 cents (rounded to avoid float errors like 0.1 + 0.2). */
export function eurosToCents(euros: number): number {
  return Math.round(euros * 100)
}

export function centsToEuros(cents: number): number {
  return cents / 100
}
