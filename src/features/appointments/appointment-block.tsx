import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { formatPlate } from '@/features/customers/plate'
import { toTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import type { AppointmentWithDetails } from './use-appointments'

type Props = {
  appointment: AppointmentWithDetails
  colorClass: string
  className?: string
  style?: React.CSSProperties
  compact?: boolean
}

/** One booking in the calendar: time, job, customer, plate. */
export function AppointmentBlock({ appointment: a, colorClass, className, style, compact }: Props) {
  const { t } = useTranslation()
  const inactive = a.status === 'cancelled' || a.status === 'no_show'
  const who = a.customer?.name ?? a.contact_name
  return (
    <Link
      to={`/calendar/${a.id}`}
      style={style}
      className={cn(
        'block overflow-hidden rounded-md border border-l-4 px-2 py-1 text-xs leading-tight shadow-sm hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        colorClass,
        inactive && 'opacity-50 [&_p]:line-through',
        a.status === 'arrived' && 'opacity-70',
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <p className="font-medium">
        {toTallinn(a.starts_at).time}–{toTallinn(a.ends_at).time}
        {a.title && <> · {a.title}</>}
      </p>
      {!compact && (
        <p className="truncate text-muted-foreground">
          {[a.source === 'online' && '🌐', who, a.vehicle ? formatPlate(a.vehicle.plate) : a.car_text].filter(Boolean).join(' · ')}
        </p>
      )}
      {a.status !== 'scheduled' && (
        <span className="text-[10px] font-medium uppercase">{t(`calendar.statuses.${a.status as 'arrived'}`)}</span>
      )}
    </Link>
  )
}
