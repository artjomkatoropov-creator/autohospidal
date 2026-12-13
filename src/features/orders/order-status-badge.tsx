import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { STATUS_STYLES, type OrderStatus } from './constants'

export function OrderStatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useTranslation()
  const s = status as OrderStatus
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        STATUS_STYLES[s],
        className,
      )}
    >
      {t(`orders.statuses.${s}`)}
    </span>
  )
}
