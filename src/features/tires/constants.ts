export const TIRE_SEASONS = ['summer', 'winter_studded', 'winter_friction', 'all_season'] as const
export type TireSeason = (typeof TIRE_SEASONS)[number]

export const SEASON_STYLES: Record<TireSeason, string> = {
  summer: 'bg-amber-100 text-amber-900',
  winter_studded: 'bg-sky-100 text-sky-900',
  winter_friction: 'bg-cyan-100 text-cyan-900',
  all_season: 'bg-slate-100 text-slate-800',
}

/** Storage fee per set and season (Autohospidal price list, incl. VAT). */
export const STORAGE_FEE_CENTS = 3000

/**
 * Which stored sets customers should come and swap now.
 * Jul–Dec: winter tyres are still in storage → autumn swap.
 * Jan–Jun: summer tyres are still in storage → spring swap.
 * `since`: reminders sent after this date count for this season.
 */
export function swapTarget(today: string): { seasons: TireSeason[]; kind: 'autumn' | 'spring'; since: string } {
  const [y, m] = today.split('-').map(Number)
  return m >= 7
    ? { seasons: ['winter_studded', 'winter_friction'], kind: 'autumn', since: `${y}-07-01` }
    : { seasons: ['summer'], kind: 'spring', since: `${y}-01-01` }
}
