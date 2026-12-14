import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { SeasonBadge } from '@/features/tires/season-badge'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

import { CabinetCard } from './cabinet-parts'
import { useMyTireSets } from './use-cabinet'

/** Tyre sets in the tyre hotel (storage place is internal and not shown). */
export function CabinetTires({ slug, bookingEnabled }: { slug: string; bookingEnabled: boolean }) {
  const { t, i18n } = useTranslation()
  const tires = useMyTireSets()
  return (
    <CabinetCard
      title={t('portal.tires.title')}
      query={tires}
      empty={t('portal.tires.empty')}
      action={
        bookingEnabled && (
          <Button asChild size="sm" variant="outline">
            <Link to={`/book/${slug}`}>{t('portal.tires.book')}</Link>
          </Button>
        )
      }
    >
      {(items) =>
        items.map((s) => (
          <div key={s.id} className={cn('flex flex-wrap items-center gap-3 rounded-md border px-3 py-3', s.status !== 'stored' && 'opacity-60')}>
            <SeasonBadge season={s.season} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium">{[s.brand, s.size].filter(Boolean).join(' · ') || '—'}</span>
              <span className="text-muted-foreground">
                {s.quantity} {t('tires.pcs')}
                {s.with_rims && ` · ${t('tires.withRims')}`}
                {s.tread_mm !== null && ` · ${t('portal.tires.tread', { mm: s.tread_mm.toLocaleString(i18n.language === 'ru' ? 'ru-RU' : 'et-EE') })}`}
              </span>
            </span>
            {s.plate && <LicensePlate plate={s.plate} />}
            <span className="w-full text-xs text-muted-foreground sm:w-auto">
              {s.status === 'stored'
                ? t('portal.tires.storedSince', { date: s.stored_at ? formatDate(s.stored_at) : '—' })
                : t('portal.tires.returnedOn', { date: s.returned_at ? formatDate(s.returned_at) : '—' })}
            </span>
          </div>
        ))
      }
    </CabinetCard>
  )
}
