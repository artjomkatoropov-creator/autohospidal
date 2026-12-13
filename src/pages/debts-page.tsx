import { BellIcon, PhoneIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useIsManager } from '@/features/company/use-role'
import { PaymentButtons } from '@/features/finance/payment-buttons'
import { useDebts, useUpdatePayment, type Debt } from '@/features/finance/use-finance'
import { formatOrderNumber } from '@/features/orders/format'
import { errorToKey } from '@/lib/errors'
import { formatDateTime, formatMoney } from '@/lib/format'
import { formatIsoDate, todayInTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
}

/** Unpaid delivered orders. Internal only (GDPR): never shown outside the app. */
export function DebtsPage() {
  const { t, i18n } = useTranslation()
  const isManager = useIsManager()
  const debts = useDebts(isManager)
  const today = todayInTallinn()

  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (debts.isError) return <ErrorState onRetry={() => void debts.refetch()} />

  const list = debts.data ?? []
  const total = list.reduce((s, d) => s + d.total_gross_cents, 0)
  const overdue = list.filter((d) => d.due_date && d.due_date < today)
  const overdueTotal = overdue.reduce((s, d) => s + d.total_gross_cents, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('finance.debtsTitle')} subtitle={t('finance.debtsSubtitle')} />

      <div className="grid grid-cols-2 gap-3">
        <Card className="gap-1 p-4">
          <span className="text-sm text-muted-foreground">{t('finance.unpaidTotal', { count: list.length })}</span>
          <span className="text-2xl font-medium">{formatMoney(total, i18n.language)}</span>
        </Card>
        <Card className={cn('gap-1 p-4', overdue.length > 0 && 'border-primary/40 bg-primary/5')}>
          <span className="text-sm text-muted-foreground">{t('finance.overdueTotal', { count: overdue.length })}</span>
          <span className={cn('text-2xl font-medium', overdue.length > 0 && 'text-primary')}>
            {formatMoney(overdueTotal, i18n.language)}
          </span>
        </Card>
      </div>

      {debts.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-md border border-dashed p-8 text-center text-muted-foreground">{t('finance.noDebts')}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((d) => (
            <DebtRow key={d.id} debt={d} today={today} />
          ))}
        </div>
      )}
    </div>
  )
}

function DebtRow({ debt: d, today }: { debt: Debt; today: string }) {
  const { t, i18n } = useTranslation()
  const update = useUpdatePayment()
  const [note, setNote] = useState(d.payment_note ?? '')
  const late = d.due_date ? daysBetween(d.due_date, today) : 0

  return (
    <Card className={cn('gap-3 border-l-4 py-4', late > 0 ? 'border-l-primary' : 'border-l-amber-500')}>
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <Link to={`/orders/${d.id}`} className="font-mono font-medium hover:underline">
              {formatOrderNumber(d.number_year, d.number)}
            </Link>
            <span className="font-medium">{d.customer?.name ?? t('orders.customerDeleted')}</span>
            <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
              {d.vehicle && <LicensePlate plate={d.vehicle.plate} />}
              {d.vehicle_label}
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-xl font-medium">{formatMoney(d.total_gross_cents, i18n.language)}</span>
            {d.due_date && (
              <span className={cn('text-xs', late > 0 ? 'font-medium text-primary' : 'text-muted-foreground')}>
                {late > 0
                  ? t('finance.daysOverdue', { count: late })
                  : t('finance.dueOn', { date: formatIsoDate(d.due_date) })}
              </span>
            )}
          </div>
        </div>

        {d.reminded_at && (
          <p className="text-xs text-muted-foreground">
            <BellIcon className="mr-1 inline size-3" />
            {t('finance.lastReminder', { date: formatDateTime(d.reminded_at) })}
            {d.payment_note && <> · {d.payment_note}</>}
          </p>
        )}

        {update.error && <FormAlert variant="error" messageKey={errorToKey(update.error)} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            aria-label={t('finance.note')}
            placeholder={t('finance.notePlaceholder')}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button
            variant="outline"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({
                orderId: d.id,
                patch: { reminded_at: new Date().toISOString(), payment_note: note.trim() || null },
              })
            }
          >
            <BellIcon />
            {t('finance.logReminder')}
          </Button>
          {d.customer?.phone && (
            <Button asChild variant="outline">
              <a href={`tel:${d.customer.phone.replace(/[^\d+]/g, '')}`}>
                <PhoneIcon />
                {t('notify.call')}
              </a>
            </Button>
          )}
        </div>
        <PaymentButtons orderId={d.id} />
      </CardContent>
    </Card>
  )
}
