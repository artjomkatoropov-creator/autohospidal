import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { useCustomerStats } from '@/features/customers/use-customer-stats'
import { useStats, type Stats } from '@/features/finance/use-finance'
import { formatMoney } from '@/lib/format'
import { addDays, formatIsoDate, todayInTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

type Preset = 'thisMonth' | 'lastMonth' | 'last30' | 'thisYear'
const PRESETS: Preset[] = ['thisMonth', 'lastMonth', 'last30', 'thisYear']

function presetRange(p: Preset, today: string): [string, string] {
  const [y, m] = today.split('-').map(Number)
  const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`
  switch (p) {
    case 'thisMonth':
      return [first(y, m), today]
    case 'lastMonth': {
      const [ly, lm] = m === 1 ? [y - 1, 12] : [y, m - 1]
      return [first(ly, lm), addDays(first(y, m), -1)]
    }
    case 'last30':
      return [addDays(today, -29), today]
    case 'thisYear':
      return [`${y}-01-01`, today]
  }
}

/** Revenue, orders, average check — owner only. */
export function StatsPage() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const today = todayInTallinn()
  const [preset, setPreset] = useState<Preset | null>('thisMonth')
  const [range, setRange] = useState(() => presetRange('thisMonth', today))
  const valid = range[0] !== '' && range[1] !== '' && range[0] <= range[1]

  if (profile && profile.role !== 'owner') return <ErrorState messageKey="errors.forbidden" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('finance.statsTitle')} subtitle={t('finance.statsSubtitle')} />

      <div className="flex flex-wrap items-end gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={preset === p ? 'default' : 'outline'}
            onClick={() => {
              setPreset(p)
              setRange(presetRange(p, today))
            }}
          >
            {t(`finance.presets.${p}`)}
          </Button>
        ))}
        <div className="flex items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="from" className="text-xs">
              {t('finance.from')}
            </Label>
            <Input
              id="from"
              type="date"
              className="h-8 w-40"
              value={range[0]}
              onChange={(e) => {
                setPreset(null)
                setRange([e.target.value, range[1]])
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="to" className="text-xs">
              {t('finance.to')}
            </Label>
            <Input
              id="to"
              type="date"
              className="h-8 w-40"
              value={range[1]}
              onChange={(e) => {
                setPreset(null)
                setRange([range[0], e.target.value])
              }}
            />
          </div>
        </div>
      </div>

      {valid ? <StatsView from={range[0]} to={range[1]} /> : <ErrorState messageKey="finance.invalidPeriod" />}
    </div>
  )
}

function StatsView({ from, to }: { from: string; to: string }) {
  const { t, i18n } = useTranslation()
  const stats = useStats(from, to)
  const money = (c: number) => formatMoney(c, i18n.language)

  if (stats.isError) return <ErrorState onRetry={() => void stats.refetch()} />
  if (stats.isPending)
    return (
      <div className="flex justify-center p-8 text-muted-foreground">
        <Spinner className="size-5" />
      </div>
    )
  const s = stats.data

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {formatIsoDate(from)} – {formatIsoDate(to)} · {t('finance.basis')}
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t('finance.revenue')} value={money(s.revenue_gross)} hint={t('finance.netVat', { net: money(s.revenue_net), vat: money(s.revenue_vat) })} accent />
        <Kpi label={t('finance.ordersDone')} value={String(s.orders)} />
        <Kpi label={t('finance.avgCheck')} value={money(s.avg_check)} />
        <Kpi label={t('finance.received')} value={money(s.paid_gross)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Link to="/orders">
          <Kpi label={t('finance.openOrders')} value={String(s.open_orders)} />
        </Link>
        <Link to="/debts">
          <Kpi
            label={t('finance.debtNow', { count: s.debt_count })}
            value={money(s.debt_gross)}
            danger={s.debt_count > 0}
          />
        </Link>
      </div>

      <CustomerNumbers from={from} to={to} />

      <DayChart stats={s} from={from} to={to} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('finance.split')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <Bar label={t('orders.itemTypes.service')} value={s.services_gross} max={s.services_gross + s.parts_gross} money={money} />
            <Bar label={t('orders.itemTypes.part')} value={s.parts_gross} max={s.services_gross + s.parts_gross} money={money} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('finance.byMechanic')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {s.by_mechanic.length === 0 && <p className="text-muted-foreground">{t('finance.noData')}</p>}
            {s.by_mechanic.map((m) => (
              <Bar
                key={m.id ?? 'none'}
                label={`${m.name ?? t('calendar.unassigned')} · ${t('finance.ordersCount', { count: m.orders })}`}
                value={m.gross}
                max={s.by_mechanic[0].gross}
                money={money}
              />
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('finance.topServices')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {s.top_services.length === 0 && <p className="text-muted-foreground">{t('finance.noData')}</p>}
          {s.top_services.map((x) => (
            <Bar key={x.name} label={`${x.name} · ${x.count}×`} value={x.gross} max={s.top_services[0].gross} money={money} />
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Kpi({ label, value, hint, accent, danger }: { label: string; value: string; hint?: string; accent?: boolean; danger?: boolean }) {
  return (
    <Card className={cn('h-full gap-1 p-4', accent && 'border-t-4 border-t-primary', danger && 'border-primary/40 bg-primary/5')}>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn('text-2xl font-medium', danger && 'text-primary')}>{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Card>
  )
}

function Bar({ label, value, max, money }: { label: string; value: number; max: number; money: (c: number) => string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2">
        <span className="truncate">{label}</span>
        <span className="shrink-0 font-medium">{money(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Revenue per day (or per month for long periods). */
function DayChart({ stats, from, to }: { stats: Stats; from: string; to: string }) {
  const { t, i18n } = useTranslation()
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
  const monthly = days > 62
  const buckets = new Map<string, number>()
  if (monthly) {
    for (let d = from; d <= to; d = addDays(d, 1)) buckets.set(d.slice(0, 7), 0)
  } else {
    for (let d = from; d <= to; d = addDays(d, 1)) buckets.set(d, 0)
  }
  for (const x of stats.by_day) {
    const key = monthly ? x.day.slice(0, 7) : x.day
    buckets.set(key, (buckets.get(key) ?? 0) + x.gross)
  }
  const entries = [...buckets.entries()]
  const max = Math.max(1, ...entries.map(([, v]) => v))
  return (
    <Card>
      <CardHeader>
        <CardTitle>{monthly ? t('finance.byMonth') : t('finance.byDay')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex h-40 items-end gap-[2px]" role="img" aria-label={t('finance.byDay')}>
          {entries.map(([k, v]) => (
            <div
              key={k}
              className="group relative flex h-full flex-1 items-end"
              title={`${monthly ? k.split('-').reverse().join('.') : formatIsoDate(k)}: ${formatMoney(v, i18n.language)}`}
            >
              <div
                className={cn('w-full rounded-t-sm', v > 0 ? 'bg-primary group-hover:bg-primary/80' : 'bg-muted')}
                style={{ height: v > 0 ? `${Math.max(3, (v / max) * 100)}%` : '2px' }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{monthly ? entries[0][0].split('-').reverse().join('.') : formatIsoDate(from).slice(0, 5)}</span>
          <span>{monthly ? entries.at(-1)![0].split('-').reverse().join('.') : formatIsoDate(to).slice(0, 5)}</span>
        </div>
      </CardContent>
    </Card>
  )
}

/** How many customers, how many use the cabinet, how many book online. */
function CustomerNumbers({ from, to }: { from: string; to: string }) {
  const { t } = useTranslation()
  const stats = useCustomerStats(from, to)
  if (stats.isError) return <ErrorState onRetry={() => void stats.refetch()} />
  if (!stats.data) return null
  const c = stats.data
  const share = c.total > 0 ? Math.round((c.with_cabinet / c.total) * 100) : 0
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium tracking-wide text-primary uppercase">{t('finance.customers.title')}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/customers">
          <Kpi label={t('finance.customers.total')} value={String(c.total)} hint={t('finance.customers.newInPeriod', { count: c.new })} />
        </Link>
        <Link to="/customers?cabinet=yes">
          <Kpi label={t('finance.customers.withCabinet')} value={String(c.with_cabinet)} hint={t('finance.customers.share', { share })} />
        </Link>
        <Kpi label={t('finance.customers.newCabinets')} value={String(c.new_cabinets)} />
        <Link to="/online-booking">
          <Kpi
            label={t('finance.customers.onlineBookings')}
            value={String(c.online_bookings)}
            hint={t('finance.customers.fromCabinet', { count: c.cabinet_bookings })}
          />
        </Link>
      </div>
    </section>
  )
}
