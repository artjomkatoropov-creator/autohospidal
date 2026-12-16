import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { addDays, startOfWeek, todayInTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import { formatHours } from '@/features/shifts/use-shifts'

import { useStaffResults } from './use-my-cabinet'

const PERIODS = ['week', 'month', 'lastMonth'] as const
type Period = (typeof PERIODS)[number]

function range(period: Period): [string, string] {
  const today = todayInTallinn()
  const monthStart = `${today.slice(0, 7)}-01`
  if (period === 'week') return [startOfWeek(today), today]
  if (period === 'month') return [monthStart, today]
  const lastMonthEnd = addDays(monthStart, -1)
  return [`${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd]
}

/** Work results of one staff member (no money). */
export function ResultsCard({ userId, title }: { userId: string; title?: string }) {
  const { t, i18n } = useTranslation()
  const [period, setPeriod] = useState<Period>('month')
  const [from, to] = range(period)
  const results = useStaffResults(userId, from, to)
  const num = (n: number) => new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE', { maximumFractionDigits: 1 }).format(n)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? t('me.results.title')}</CardTitle>
        <CardDescription>{t('me.results.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1" role="radiogroup">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                'rounded-md border px-3 py-1.5 text-sm',
                period === p ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary',
              )}
            >
              {t(`me.results.periods.${p}`)}
            </button>
          ))}
        </div>
        {results.isError ? (
          <ErrorState onRetry={() => void results.refetch()} />
        ) : results.isPending ? (
          <div className="flex justify-center p-4 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat label={t('me.results.shiftHours')} value={formatHours(results.data.shift_minutes * 60_000)} />
              <Stat label={t('me.results.workHours')} value={num(results.data.work_hours)} />
              <Stat label={t('me.results.ordersDelivered')} value={num(results.data.orders_delivered)} />
              <Stat label={t('me.results.servicesDone')} value={num(results.data.services_done)} />
              <Stat label={t('me.results.appointments')} value={num(results.data.appointments_arrived)} />
              <Stat label={t('me.results.roadside')} value={num(results.data.roadside_done)} />
              <Stat
                label={t('me.results.inProgress')}
                value={num(results.data.orders_in_progress)}
                muted
                className="col-span-2 sm:col-span-3"
              />
            </dl>
            <p className="text-xs text-muted-foreground">{t('me.results.hoursExplain')}</p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Stat({ label, value, muted, className }: { label: string; value: string; muted?: boolean; className?: string }) {
  return (
    <div className={cn('rounded-md border p-3', muted && 'bg-muted/40', className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-medium">{value}</dd>
    </div>
  )
}
