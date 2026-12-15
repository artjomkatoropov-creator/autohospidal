export const APPOINTMENT_STATUSES = ['scheduled', 'arrived', 'no_show', 'cancelled'] as const
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number]

/** Workshop hours (Mon–Fri 9–23) and the visible calendar range. */
// DEMO: temporarily 9–23 for the sales demo (normal: 18). Revert before release, see docs/launch-checklist.md.
export const OPEN_FROM_MIN = 9 * 60
export const OPEN_TO_MIN = 23 * 60
export const DAY_START_MIN = 8 * 60
export const DAY_END_MIN = 24 * 60
export const SLOT_MIN = 15

export const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480] as const

/** One color per mechanic (by position in the staff list). */
export const MECHANIC_COLORS = [
  'border-l-[#c40408] bg-red-50',
  'border-l-blue-600 bg-blue-50',
  'border-l-emerald-600 bg-emerald-50',
  'border-l-amber-500 bg-amber-50',
  'border-l-violet-600 bg-violet-50',
  'border-l-cyan-600 bg-cyan-50',
] as const
export const UNASSIGNED_COLOR = 'border-l-slate-400 bg-slate-50'

export function isOutsideHours(weekday: number, startMin: number, endMin: number): boolean {
  return weekday > 4 || startMin < OPEN_FROM_MIN || endMin > OPEN_TO_MIN
}
