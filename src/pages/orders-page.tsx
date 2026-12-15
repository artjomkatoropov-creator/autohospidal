import { ChevronRightIcon, PlusIcon, UserCogIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { useIsManager } from '@/features/company/use-role'
import { ORDER_STATUSES, type OrderStatus } from '@/features/orders/constants'
import { formatOrderNumber } from '@/features/orders/format'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { useOrderCounts, useOrders, type OrderFilter } from '@/features/orders/use-orders'
import { formatDate, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

const FILTERS: OrderFilter[] = ['active', ...ORDER_STATUSES]

export function OrdersPage() {
  const { t, i18n } = useTranslation()
  const isManager = useIsManager()
  const [params, setParams] = useSearchParams()
  const param = params.get('status')
  const filter: OrderFilter = FILTERS.includes(param as OrderFilter) ? (param as OrderFilter) : 'active'
  const orders = useOrders(filter)
  const counts = useOrderCounts()

  if (orders.isError) return <ErrorState onRetry={() => void orders.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('orders.title')}
        subtitle={t('orders.subtitle')}
        actions={
          isManager && (
            <Button asChild>
              <Link to="/orders/new">
                <PlusIcon />
                {t('orders.add')}
              </Link>
            </Button>
          )
        }
      />

      {/* Status tabs, scroll sideways on a phone */}
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" aria-label={t('orders.changeStatus')}>
        {FILTERS.map((f) => {
          const count = f === 'delivered' ? undefined : counts.data?.[f]
          const active = f === filter
          return (
            <button
              key={f}
              type="button"
              onClick={() => setParams(f === 'active' ? {} : { status: f }, { replace: true })}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                active ? 'border-primary bg-primary text-white' : 'bg-background hover:bg-muted',
              )}
              aria-pressed={active}
            >
              {f === 'active' ? t('orders.tabs.active') : t(`orders.statuses.${f as OrderStatus}`)}
              {count ? (
                <span className={cn('rounded-full px-1.5 text-xs', active ? 'bg-white/20' : 'bg-muted')}>{count}</span>
              ) : null}
            </button>
          )
        })}
      </nav>

      {!isManager && <p className="text-sm text-muted-foreground">{t('orders.mechanicHint')}</p>}

      {orders.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : orders.data.length === 0 ? (
        <p className="p-8 text-center text-muted-foreground">{t('orders.empty')}</p>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {orders.data.map((o) => (
            <Link
              key={o.id}
              to={`/orders/${o.id}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-medium">{formatOrderNumber(o.number_year, o.number)}</span>
                  <OrderStatusBadge status={o.status} />
                  {!o.assignee && o.status !== 'delivered' && (
                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">{t('orders.free.badge')}</span>
                  )}
                  {o.vehicle && <LicensePlate plate={o.vehicle.plate} />}
                </div>
                <p className="mt-1 truncate text-sm">
                  {o.customer?.name ?? t('orders.customerDeleted')}
                  {o.vehicle_label && <span className="text-muted-foreground"> · {o.vehicle_label}</span>}
                </p>
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                  <span>{formatDate(o.created_at)}</span>
                  {o.assignee && (
                    <span className="flex items-center gap-1">
                      <UserCogIcon className="size-3" />
                      {o.assignee.full_name}
                    </span>
                  )}
                </p>
              </div>
              <span className="shrink-0 text-right font-semibold whitespace-nowrap">
                {formatMoney(o.total_gross_cents, i18n.language)}
              </span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  )
}
