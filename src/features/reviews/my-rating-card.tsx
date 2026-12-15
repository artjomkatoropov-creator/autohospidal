import { useTranslation } from 'react-i18next'

import { Stars } from '@/components/star-rating'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { ReviewList } from './review-list'
import { useReviewRatings, useReviews } from './use-reviews'

/** Mechanic: my average stars and what customers wrote about my work. */
export function MyRatingCard({ userId, title }: { userId: string; title?: string }) {
  const { t, i18n } = useTranslation()
  const ratings = useReviewRatings()
  const reviews = useReviews()
  const mine = ratings.data?.mechanics.find((m) => m.user_id === userId)
  const list = (reviews.data ?? []).filter((r) => r.mechanic_id === userId).slice(0, 5)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? t('reviews.myTitle')}</CardTitle>
        <CardDescription>{t('reviews.myHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {mine ? (
          <p className="flex items-center gap-3">
            <span className="text-3xl font-semibold tabular-nums">{mine.avg.toLocaleString(i18n.language === 'ru' ? 'ru-RU' : 'et-EE', { maximumFractionDigits: 1 })}</span>
            <span className="flex flex-col">
              <Stars value={mine.avg} />
              <span className="text-xs text-muted-foreground">{t('reviews.count', { count: mine.count })}</span>
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t('reviews.noRatingYet')}</p>
        )}
        {list.length > 0 && <ReviewList reviews={list} canPublish={false} />}
      </CardContent>
    </Card>
  )
}
