import { CarFrontIcon, PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useIsManager } from '@/features/company/use-role'
import type { OrderWithDetails } from '@/features/orders/use-orders'
import { formatIsoDate, toTallinn } from '@/lib/tallinn-time'

import { useOrderRentals } from './use-rentals'

/** Replacement car for the repair: linked rentals + "give a replacement car". */
export function OrderRentals({ order }: { order: OrderWithDetails }) {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const rentals = useOrderRentals(order.id, isManager).data
  const canAdd = isManager && !!order.customer && order.status !== 'delivered'
  if (!canAdd && !rentals?.length) return null
  return (
    <Card className="gap-2 py-3">
      <CardContent className="flex flex-wrap items-center gap-3 px-4 text-sm">
        <CarFrontIcon className="size-4 text-primary" />
        <span className="font-medium">{t('rentals.replacementCar')}</span>
        {rentals?.map((r) => (
          <Link key={r.id} to={`/rentals/${r.id}`} className="rounded border px-2 py-1 hover:bg-muted/50">
            {[r.car?.make, r.car?.model].filter(Boolean).join(' ')} · {formatIsoDate(toTallinn(r.starts_at).date)}–
            {formatIsoDate(toTallinn(r.ends_at).date)} · {t(`rentals.statuses.${r.status as 'booked'}`)}
          </Link>
        ))}
        {canAdd && order.customer && (
          <Button asChild size="sm" variant="outline" className="ml-auto">
            <Link to={`/rentals/new?kind=replacement&order=${order.id}&customer=${order.customer.id}`}>
              <PlusIcon />
              {t('rentals.replacementCar')}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
