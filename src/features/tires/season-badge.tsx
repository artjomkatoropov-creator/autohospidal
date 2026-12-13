import { SnowflakeIcon, SunIcon, SunSnowIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { SEASON_STYLES, type TireSeason } from './constants'

export function SeasonBadge({ season, className }: { season: string; className?: string }) {
  const { t } = useTranslation()
  const s = season as TireSeason
  const Icon = s === 'summer' ? SunIcon : s === 'all_season' ? SunSnowIcon : SnowflakeIcon
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', SEASON_STYLES[s], className)}>
      <Icon className="size-3.5" />
      {t(`tires.seasons.${s}`)}
    </span>
  )
}
