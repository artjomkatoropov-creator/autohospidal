import { QuoteIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Stars } from '@/components/star-rating'
import { formatDate } from '@/lib/format'

import type { SiteInfo } from './use-site'

/** Public home page: workshop average (from 3 reviews) and the reviews the owner approved. */
export function SiteReviews({ info }: { info: SiteInfo }) {
  const { t, i18n } = useTranslation()
  const r = info.reviews
  if (!r || (r.avg === null && r.items.length === 0)) return null
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="bg-muted/50 px-4 py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="h-1 w-12 bg-primary" />
            <h2 id="reviews-title" className="text-2xl font-medium sm:text-3xl">
              {t('site.reviews.title')}
            </h2>
          </div>
          {r.avg !== null && (
            <p className="flex items-center gap-3">
              <span className="text-4xl font-semibold tabular-nums">
                {r.avg.toLocaleString(i18n.language === 'ru' ? 'ru-RU' : 'et-EE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </span>
              <span className="flex flex-col">
                <Stars value={r.avg} />
                <span className="text-xs text-muted-foreground">{t('reviews.count', { count: r.count })}</span>
              </span>
            </p>
          )}
        </div>
        {r.items.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {r.items.map((item, i) => (
              <li key={i} className="flex flex-col gap-3 rounded-lg border bg-background p-5">
                <div className="flex items-center justify-between">
                  <Stars value={item.rating} />
                  <QuoteIcon aria-hidden className="size-5 text-primary/30" />
                </div>
                {item.comment && <p className="flex-1 whitespace-pre-line text-sm">{item.comment}</p>}
                <p className="text-xs text-muted-foreground">
                  {item.name || t('site.reviews.anonymous')} · {formatDate(item.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
