import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Stars } from '@/components/star-rating'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatOrderNumber } from '@/features/orders/format'
import { formatDate } from '@/lib/format'

import { useSetReviewPublic, type useReviews } from './use-reviews'

type Review = NonNullable<ReturnType<typeof useReviews>['data']>[number]

/** Review rows. Owner (canPublish) also sees the customer and can show a review on the site. */
export function ReviewList({ reviews, canPublish }: { reviews: Review[]; canPublish: boolean }) {
  const { t } = useTranslation()
  const publish = useSetReviewPublic()
  if (reviews.length === 0) return <p className="text-sm text-muted-foreground">{t('reviews.none')}</p>
  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((r) => (
        <li key={r.id} className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1.5">
              <span className="text-muted-foreground">{t('reviews.workshop')}</span>
              <Stars value={r.workshop_rating} />
            </span>
            {r.mechanic_rating && (
              <span className="flex items-center gap-1.5">
                <span className="text-muted-foreground">{canPublish ? (r.mechanic?.full_name ?? t('reviews.mechanic')) : t('reviews.mechanic')}</span>
                <Stars value={r.mechanic_rating} />
              </span>
            )}
            <span className="ml-auto text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
          </div>
          {r.comment ? <p className="whitespace-pre-line">«{r.comment}»</p> : <p className="text-muted-foreground">{t('reviews.noComment')}</p>}
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {r.work_order && (
              <Link to={`/orders/${r.work_order.id}`} className="hover:underline">
                {formatOrderNumber(r.work_order.number_year, r.work_order.number)}
                {r.work_order.vehicle_label && ` · ${r.work_order.vehicle_label}`}
              </Link>
            )}
            {canPublish && r.customer && <span>· {r.customer.name}</span>}
            {canPublish && (
              <span className="ml-auto flex items-center gap-2">
                {r.is_public && <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">{t('reviews.onSite')}</Badge>}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={publish.isPending}
                  onClick={() => publish.mutate({ id: r.id, isPublic: !r.is_public })}
                >
                  {r.is_public ? <EyeOffIcon /> : <EyeIcon />}
                  {r.is_public ? t('reviews.hide') : t('reviews.show')}
                </Button>
              </span>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
