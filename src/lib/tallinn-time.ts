import { TIME_ZONE } from '@/lib/format'

// Calendar math in Tallinn time (the app may run in another time zone).

export type LocalParts = { date: string; time: string; minutes: number; weekday: number }

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  weekday: 'short',
})
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Instant → Tallinn date "2026-12-14", time "09:30", minutes since midnight, weekday 0=Mon. */
export function toTallinn(value: Date | string): LocalParts {
  const parts = partsFormatter.formatToParts(new Date(value))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = Number(get('hour')) % 24
  const minute = Number(get('minute'))
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutes: hour * 60 + minute,
    weekday: WEEKDAYS.indexOf(get('weekday')),
  }
}

/** Tallinn "2026-12-14" + "09:30" → instant (handles summer/winter time). */
export function fromTallinn(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const wanted = Date.UTC(y, m - 1, d, h, mi)
  let guess = wanted
  for (let i = 0; i < 2; i++) {
    const p = toTallinn(new Date(guess))
    const [py, pm, pd] = p.date.split('-').map(Number)
    const shown = Date.UTC(py, pm - 1, pd, Math.floor(p.minutes / 60), p.minutes % 60)
    guess += wanted - shown
  }
  return new Date(guess)
}

/** "2026-12-14" ± days (calendar days, no time zone involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

/** Monday of the week containing the date. */
export function startOfWeek(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return addDays(date, -weekday)
}

export function todayInTallinn(): string {
  return toTallinn(new Date()).date
}

/** "2026-12-14" → "14.12.2026" */
export function formatIsoDate(date: string): string {
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

/** Weekday 0=Mon of a calendar date. */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}
