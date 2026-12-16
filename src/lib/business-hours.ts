import { TIME_ZONE } from '@/lib/format'

// Autohospidal opening hours: Monday–Friday 9:00–23:00 (Tallinn time).
// DEMO: temporarily 9–23 for the sales demo (normal: 18). Revert before release, see docs/launch-checklist.md.
const OPEN_WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
const OPEN_FROM_MIN = 9 * 60
const OPEN_TO_MIN = 23 * 60

export function isWorkshopOpen(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const minutes = (Number(get('hour')) % 24) * 60 + Number(get('minute'))
  return OPEN_WEEKDAYS.has(get('weekday')) && minutes >= OPEN_FROM_MIN && minutes < OPEN_TO_MIN
}
