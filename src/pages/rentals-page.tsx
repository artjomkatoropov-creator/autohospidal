import { CarFrontIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { useIsManager } from '@/features/company/use-role'
import { useFleetCars, useOpenRentals, useRentals, type RentalWithDetails } from '@/features/rentals/use-rentals'
import { formatMoney } from '@/lib/format'
import { addDays, formatIsoDate, todayInTallinn, toTallinn, weekdayOf } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

const DAYS = 14

/** Rental cars: who has which car when (2 weeks), cars out now, upcoming. */
export function RentalsPage() {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const [params, setParams] = useSearchParams()
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get('from') ?? '') ? params.get('from')! : todayInTallinn()
  const to = addDays(from, DAYS)
  const cars = useFleetCars()
  const rentals = useRentals(from, to)
  const open = useOpenRentals()

  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (cars.isError || rentals.isError) return <ErrorState onRetry={() => void rentals.refetch()} />

  const activeCars = (cars.data ?? []).filter((c) => c.is_active)
  const out = (open.data ?? []).filter((r) => r.status === 'active')
  const upcoming = (open.data ?? []).filter((r) => r.status === 'booked')

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('rentals.title')}
        subtitle={t('rentals.subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/rentals/cars">
                <CarFrontIcon />
                {t('rentals.cars')}
              </Link>
            </Button>
            <Button asChild>
              <Link to="/rentals/new">
                <PlusIcon />
                {t('rentals.add')}
              </Link>
            </Button>
          </div>
        }
      />

      {cars.data && activeCars.length === 0 ? (
        <Card className="items-start gap-3 p-6">
          <p>{t('rentals.noCars')}</p>
          <Button asChild>
            <Link to="/rentals/cars">{t('rentals.cars')}</Link>
          </Button>
        </Card>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" aria-label={t('calendar.prevWeek')} onClick={() => setParams({ from: addDays(from, -7) }, { replace: true })}>
              <ChevronLeftIcon />
            </Button>
            <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
              {t('calendar.today')}
            </Button>
            <Button variant="outline" size="icon" aria-label={t('calendar.nextWeek')} onClick={() => setParams({ from: addDays(from, 7) }, { replace: true })}>
              <ChevronRightIcon />
            </Button>
            <span className="text-sm font-medium">
              {formatIsoDate(from)} – {formatIsoDate(addDays(to, -1))}
            </span>
          </div>
          {cars.isPending || rentals.isPending ? (
            <div className="flex justify-center p-8 text-muted-foreground">
              <Spinner className="size-5" />
            </div>
          ) : (
            <Timeline from={from} cars={activeCars} rentals={rentals.data ?? []} />
          )}
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <Legend className="bg-primary" label={t('rentals.kinds.rental')} />
            <Legend className="bg-sky-600" label={t('rentals.kinds.replacement')} />
            <Legend className="bg-neutral-400" label={t('rentals.statuses.returned')} />
          </div>
        </>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <RentalList title={t('rentals.outNow')} rentals={out} empty={t('rentals.noneOut')} />
        <RentalList title={t('rentals.upcoming')} rentals={upcoming} empty={t('rentals.noneUpcoming')} />
      </div>
    </div>
  )
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn('h-3 w-5 rounded-sm', className)} />
      {label}
    </span>
  )
}

function Timeline({ from, cars, rentals }: { from: string; cars: { id: string; make: string; model: string | null; plate: string | null }[]; rentals: RentalWithDetails[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const weekdays = t('calendar.weekdays', { returnObjects: true }) as string[]
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i))
  const today = todayInTallinn()
  const dayIndex = (iso: string) => {
    const d = toTallinn(iso)
    const idx = Math.round((Date.parse(d.date) - Date.parse(from)) / 86_400_000)
    return idx + d.minutes / 1440
  }

  return (
    <Card className="gap-0 overflow-x-auto py-0">
      <div className="min-w-[760px]">
        <div className="grid border-b" style={{ gridTemplateColumns: `10rem repeat(${DAYS}, minmax(0, 1fr))` }}>
          <div />
          {days.map((d) => (
            <div key={d} className={cn('border-l py-1.5 text-center text-xs', d === today && 'bg-primary/5 font-semibold text-primary', weekdayOf(d) > 4 && 'bg-muted/60')}>
              {weekdays[weekdayOf(d)]}
              <br />
              {formatIsoDate(d).slice(0, 5)}
            </div>
          ))}
        </div>
        {cars.map((car) => (
          <div key={car.id} className="grid border-b last:border-b-0" style={{ gridTemplateColumns: `10rem repeat(${DAYS}, minmax(0, 1fr))` }}>
            <div className="flex flex-col justify-center gap-1 px-3 py-2 text-sm">
              <span className="font-medium">{[car.make, car.model].filter(Boolean).join(' ')}</span>
              {car.plate && <LicensePlate plate={car.plate} />}
            </div>
            <div className="relative h-14" style={{ gridColumn: `span ${DAYS}` }}>
              <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${DAYS}, minmax(0, 1fr))` }}>
                {days.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-label={`${t('rentals.add')} ${formatIsoDate(d)}`}
                    className={cn('border-l hover:bg-primary/5', weekdayOf(d) > 4 && 'bg-muted/40')}
                    onClick={() => void navigate(`/rentals/new?car=${car.id}&date=${d}`)}
                  />
                ))}
              </div>
              {rentals
                .filter((r) => r.car_id === car.id)
                .map((r) => {
                  // Actual times once the car was handed over / returned.
                  const startIso = r.status !== 'booked' && r.handed_over_at && r.handed_over_at < r.starts_at ? r.handed_over_at : r.starts_at
                  const start = Math.max(0, dayIndex(startIso))
                  const end = Math.min(DAYS, dayIndex(r.returned_at && r.status === 'returned' ? r.returned_at : r.ends_at))
                  if (end <= 0 || start >= DAYS) return null
                  return (
                    <Link
                      key={r.id}
                      to={`/rentals/${r.id}`}
                      className={cn(
                        'absolute top-2 bottom-2 z-10 truncate rounded px-2 py-1 text-xs leading-tight font-medium text-white shadow-sm hover:opacity-90',
                        r.status === 'returned' ? 'bg-neutral-400' : r.kind === 'replacement' ? 'bg-sky-600' : 'bg-primary',
                        r.status === 'booked' && 'opacity-80 ring-2 ring-white ring-inset',
                      )}
                      style={{ left: `${(start / DAYS) * 100}%`, width: `${(Math.max(end - start, 0.3) / DAYS) * 100}%` }}
                      title={`${r.customer?.name ?? ''} ${toTallinn(r.starts_at).time}–${toTallinn(r.ends_at).time}`}
                    >
                      {r.customer?.name ?? t('orders.customerDeleted')}
                    </Link>
                  )
                })}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function RentalList({ title, rentals, empty }: { title: string; rentals: RentalWithDetails[]; empty: string }) {
  const { t, i18n } = useTranslation()
  const now = new Date().toISOString()
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {rentals.length === 0 && <p className="text-muted-foreground">{empty}</p>}
        {rentals.map((r) => {
          const late = r.status === 'active' && r.ends_at < now
          const s = toTallinn(r.starts_at)
          const e = toTallinn(r.ends_at)
          return (
            <Link key={r.id} to={`/rentals/${r.id}`} className="flex flex-col gap-0.5 rounded-md border p-2 hover:bg-muted/50">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{r.customer?.name ?? t('orders.customerDeleted')}</span>
                <span className="font-mono">{formatMoney(r.total_cents, i18n.language)}</span>
              </span>
              <span className="text-muted-foreground">
                {[r.car?.make, r.car?.model].filter(Boolean).join(' ')} · {t(`rentals.kinds.${r.kind as 'rental'}`)}
              </span>
              <span className={cn('text-xs', late ? 'font-medium text-primary' : 'text-muted-foreground')}>
                {formatIsoDate(s.date)} {s.time} → {formatIsoDate(e.date)} {e.time}
                {late && ` · ${t('rentals.late')}`}
              </span>
            </Link>
          )
        })}
      </CardContent>
    </Card>
  )
}
