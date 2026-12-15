import { ClockIcon, CoinsIcon, TimerIcon, WrenchIcon } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { LicensePlate } from '@/components/license-plate'
import { TextField } from '@/components/text-field'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { formatOrderNumber, formatQuantity } from '@/features/orders/format'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { formatHours } from '@/features/shifts/use-shifts'
import { formatMoney } from '@/lib/format'
import { formatIsoDate, todayInTallinn, toTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import { PAY_PERIODS, payRange, useEarnings, type Earnings, type PayPeriod } from './use-pay'

/** Period picker + hours, pay, days and orders of one staff member. */
export function EarningsView({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<PayPeriod>('month')
  const [custom, setCustom] = useState<[string, string]>(() => payRange('month'))
  const [from, to] = period === 'custom' ? custom : payRange(period)
  const earnings = useEarnings(userId, from, to)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1" role="radiogroup">
          {PAY_PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                'rounded-md border bg-background px-3 py-1.5 text-sm',
                period === p ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary',
              )}
            >
              {t(`pay.periods.${p}`)}
            </button>
          ))}
        </div>
        {period === 'custom' && (
          <div className="grid max-w-md grid-cols-2 gap-3">
            <TextField id="pay-from" type="date" label={t('pay.from')} value={custom[0]} max={todayInTallinn()} onChange={(e) => setCustom([e.target.value, custom[1]])} />
            <TextField id="pay-to" type="date" label={t('pay.to')} value={custom[1]} onChange={(e) => setCustom([custom[0], e.target.value])} />
          </div>
        )}
      </div>

      {from > to ? (
        <p className="text-sm text-destructive">{t('pay.badPeriod')}</p>
      ) : earnings.isError ? (
        <ErrorState onRetry={() => void earnings.refetch()} />
      ) : earnings.isPending ? (
        <div className="flex justify-center p-6 text-muted-foreground">
          <Spinner className="size-6" />
        </div>
      ) : (
        <EarningsBody data={earnings.data} />
      )}
    </div>
  )
}

function EarningsBody({ data }: { data: Earnings }) {
  const { t, i18n } = useTranslation()
  const orderHours = data.orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.work_hours, 0)
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={CoinsIcon} label={t('pay.earned')} value={formatMoney(data.earned_cents, i18n.language)} accent />
        <Stat icon={TimerIcon} label={t('pay.hours')} value={formatHours(data.minutes * 60_000)} />
        <Stat
          icon={ClockIcon}
          label={t('pay.rate')}
          value={data.rate_cents > 0 ? `${formatMoney(data.rate_cents, i18n.language)} / ${t('units.hour')}` : t('pay.noRate')}
        />
        <Stat icon={WrenchIcon} label={t('pay.orderHours')} value={formatQuantity(orderHours, i18n.language)} />
      </div>
      <p className="text-xs text-muted-foreground">
        {t('pay.explain')}
        {data.running && ` ${t('pay.runningNote')}`}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>{t('pay.daysTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {data.days.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('pay.noDays')}</p>
          ) : (
            <ul className="flex flex-col divide-y text-sm">
              {data.days.map((d) => (
                <li key={d.day} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1 sm:flex sm:gap-4">
                    <p className="font-medium sm:w-24">{formatIsoDate(d.day)}</p>
                    <p className="tabular-nums text-muted-foreground">
                      {toTallinn(d.first_start).time}–{d.running ? '…' : toTallinn(d.last_end).time}
                      {d.shifts > 1 && ` · ${t('pay.shiftsCount', { count: d.shifts })}`}
                    </p>
                  </div>
                  <span className="tabular-nums">{formatHours(d.minutes * 60_000)}</span>
                  <span className="w-20 text-right font-medium tabular-nums">{formatMoney(d.earned_cents, i18n.language)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('pay.ordersTitle')}</CardTitle>
          <CardDescription>{t('pay.ordersHint')}</CardDescription>
        </CardHeader>
        <CardContent>
          {data.orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('pay.noOrders')}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.orders.map((o) => (
                <li key={o.id}>
                  <Link to={`/orders/${o.id}`} className="flex flex-col gap-2 rounded-md border p-3 text-sm hover:bg-muted/50">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{formatOrderNumber(o.number_year, o.number)}</span>
                      <OrderStatusBadge status={o.status} />
                      {o.plate && <LicensePlate plate={o.plate} />}
                      {o.vehicle_label && <span className="text-muted-foreground">{o.vehicle_label}</span>}
                      <span className="ml-auto text-xs text-muted-foreground">
                        {o.delivered_at ? t('pay.deliveredOn', { date: formatIsoDate(toTallinn(o.delivered_at).date) }) : t('pay.inWork')}
                      </span>
                    </div>
                    {o.works.length > 0 ? (
                      <ul className="flex flex-col gap-0.5 text-muted-foreground">
                        {o.works.map((w, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="min-w-0 flex-1 truncate">{w.name}</span>
                            <span className="shrink-0 tabular-nums">
                              {formatQuantity(w.quantity, i18n.language)} {t(`units.${w.unit as 'piece'}`)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">{t('pay.noWorks')}</p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  )
}

function Stat({ icon: Icon, label, value, accent }: { icon: ComponentType<{ className?: string }>; label: string; value: string; accent?: boolean }) {
  return (
    <Card className={cn('gap-1 p-4', accent && 'border-l-4 border-l-primary')}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className={cn('text-xl font-semibold tabular-nums', accent && 'text-primary')}>{value}</p>
    </Card>
  )
}
