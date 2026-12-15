import { ArrowLeftIcon, CheckIcon, CircleHelpIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { Unit } from '@/features/catalog/constants'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

import { ServiceIcon } from './service-icon'
import type { PublicService } from './use-booking'

const PER_UNIT = new Set(['hour', 'km', 'day'])

/**
 * Service tile on the booking page. When the service has a description,
 * a "?" turns the card over to explain it; the back side can also pick it.
 * Both sides sit in one grid cell; the back only takes room while it is shown,
 * so the card grows to fit the text (works the same on a phone, no hover needed).
 */
export function ServiceCard(p: {
  service: PublicService
  selected: boolean
  flipped: boolean
  onSelect: () => void
  onFlip: (flipped: boolean) => void
}) {
  const { t, i18n } = useTranslation()
  const ru = i18n.language === 'ru'
  const s = p.service
  const name = (ru && s.name_ru) || s.name
  const description = (ru && s.description_ru) || s.description
  const seasonal = s.category === 'storage'
  const face = 'col-start-1 row-start-1 rounded-md border bg-background p-3 [backface-visibility:hidden]'
  const ring = p.selected && 'border-primary ring-2 ring-primary/30'

  return (
    <div className="[perspective:1000px]">
      <div
        className={cn(
          'grid transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none',
          p.flipped && '[transform:rotateY(180deg)]',
        )}
      >
        <div className={cn(face, 'relative flex hover:border-primary', ring)} inert={p.flipped}>
          <button
            type="button"
            role="radio"
            aria-checked={p.selected}
            onClick={p.onSelect}
            className={cn('flex flex-1 items-start gap-3 text-left', description && 'pr-9')}
          >
            <span
              aria-hidden
              className={cn(
                'grid size-11 shrink-0 place-items-center rounded-md transition-colors',
                p.selected ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary',
              )}
            >
              <ServiceIcon name={s.name} className="size-6" strokeWidth={1.75} />
            </span>
            <span className="flex flex-col gap-1">
            <span className="font-medium">{name}</span>
            <span className="text-sm text-muted-foreground">
              {s.price_cents > 0 && (
                <>
                  {s.price_is_from && `${t('booking.public.from')} `}
                  {formatMoney(s.price_cents, i18n.language)}
                  {/* tire storage is paid per season; hourly / per-km prices show their unit */}
                  {seasonal ? ` / ${t('site.perSeason')}` : PER_UNIT.has(s.unit) && ` / ${t(`units.${s.unit as Unit}`)}`}
                  {!seasonal && ' · '}
                </>
              )}
              {!seasonal && t('booking.public.minutes', { count: s.duration_min })}
            </span>
            </span>
          </button>
          {description && (
            <button
              type="button"
              onClick={() => p.onFlip(true)}
              aria-label={t('booking.public.whatIs', { name })}
              className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary"
            >
              <CircleHelpIcon className="size-5" />
            </button>
          )}
        </div>

        {description && (
          <div
            className={cn(
              face,
              'flex flex-col gap-2 bg-muted [transform:rotateY(180deg)]',
              // folded away it takes no height, so the front keeps its own size
              !p.flipped && 'max-h-0 overflow-hidden border-0 py-0',
              ring,
            )}
            inert={!p.flipped}
            aria-hidden={!p.flipped}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <ServiceIcon name={s.name} aria-hidden className="size-4 shrink-0 text-primary" />
              {name}
            </span>
            <p className="flex-1 text-sm text-muted-foreground">{description}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => p.onFlip(false)}
                className="inline-flex h-9 items-center gap-1 rounded-md border bg-background px-3 text-sm hover:bg-muted"
              >
                <ArrowLeftIcon className="size-4" />
                {t('booking.public.flipBack')}
              </button>
              <button
                type="button"
                onClick={() => {
                  p.onSelect()
                  p.onFlip(false)
                }}
                className="inline-flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                <CheckIcon className="size-4" />
                {t('booking.public.chooseThis')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
