import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { PageHeader } from '@/components/page-header'
import { Stars } from '@/components/star-rating'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { ReviewList } from '@/features/reviews/review-list'
import { useReviewRatings, useReviews } from '@/features/reviews/use-reviews'
import { cn } from '@/lib/utils'

const FILTERS = ['all', 'public', 'low'] as const

/** /reviews — owner: workshop and mechanic ratings, all reviews, what is shown on the site. */
export function ReviewsPage() {
  const { t, i18n } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const owner = profile?.role === 'owner'
  const ratings = useReviewRatings(owner)
  const reviews = useReviews(owner)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all')
  if (profile && !owner) return <ErrorState messageKey="errors.forbidden" />
  if (ratings.isPending || reviews.isPending) return <FullPageSpinner />
  if (ratings.isError || reviews.isError) return <ErrorState onRetry={() => void Promise.all([ratings.refetch(), reviews.refetch()])} />
  const num = (n: number) => n.toLocaleString(i18n.language === 'ru' ? 'ru-RU' : 'et-EE', { maximumFractionDigits: 1 })
  const shown = reviews.data.filter((r) => (filter === 'public' ? r.is_public : filter === 'low' ? r.workshop_rating <= 3 || (r.mechanic_rating ?? 5) <= 3 : true))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('reviews.title')} subtitle={t('reviews.subtitle')} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="border-t-4 border-t-primary">
          <CardHeader>
            <CardTitle>{t('reviews.workshop')}</CardTitle>
          </CardHeader>
          <CardContent>
            {ratings.data.workshop?.count ? (
              <p className="flex items-center gap-3">
                <span className="text-4xl font-semibold tabular-nums">{num(ratings.data.workshop.avg ?? 0)}</span>
                <span className="flex flex-col">
                  <Stars value={ratings.data.workshop.avg ?? 0} />
                  <span className="text-xs text-muted-foreground">{t('reviews.count', { count: ratings.data.workshop.count })}</span>
                </span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{t('reviews.none')}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('reviews.mechanicsTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            {ratings.data.mechanics.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('reviews.noMechanicRatings')}</p>
            ) : (
              <ul className="flex flex-col divide-y text-sm">
                {ratings.data.mechanics.map((m) => (
                  <li key={m.user_id}>
                    <Link to={`/staff/${m.user_id}`} className="flex items-center gap-3 py-2 hover:underline">
                      <span className="min-w-0 flex-1 truncate font-medium">{m.full_name}</span>
                      <Stars value={m.avg} />
                      <span className="w-10 text-right font-semibold tabular-nums">{num(m.avg)}</span>
                      <span className="w-16 text-right text-xs text-muted-foreground">{t('reviews.count', { count: m.count })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('reviews.allTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">{t('reviews.publishHint')}</p>
          <div className="flex flex-wrap gap-1" role="radiogroup">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={filter === f}
                onClick={() => setFilter(f)}
                className={cn('rounded-md border px-3 py-1.5 text-sm', filter === f ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary')}
              >
                {t(`reviews.filters.${f}`)}
              </button>
            ))}
          </div>
          <ReviewList reviews={shown} canPublish />
        </CardContent>
      </Card>
    </div>
  )
}
