import { StarIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Card, CardContent } from '@/components/ui/card'
import { formatOrderNumber } from '@/features/orders/format'
import { formatDate } from '@/lib/format'

import { useMyUnreviewedOrders } from './use-reviews'

/** Cabinet overview: "rate your repair" for recently delivered orders. */
export function ReviewPrompt({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const orders = useMyUnreviewedOrders()
  if (!orders.data?.length) return null
  return (
    <Card className="border-amber-300 bg-amber-50/60">
      <CardContent className="flex flex-col gap-2 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <StarIcon className="size-4 fill-amber-400 text-amber-400" />
          {t('reviews.promptTitle')}
        </p>
        {orders.data.map((o) => (
          <Link key={o.id} to={`/c/${slug}/orders/${o.id}#review`} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-background px-3 py-2 hover:underline">
            <span>
              {formatOrderNumber(o.number_year, o.number)}
              {o.vehicle_label && ` · ${o.vehicle_label}`} · {formatDate(o.delivered_at)}
            </span>
            <span className="font-medium text-primary">{t('reviews.rateNow')} →</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}
