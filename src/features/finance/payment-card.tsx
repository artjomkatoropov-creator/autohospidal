import { BanknoteIcon, CheckCircle2Icon, RotateCcwIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormAlert } from '@/components/form-alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useIsManager } from '@/features/company/use-role'
import type { OrderWithDetails } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatDateTime, formatMoney } from '@/lib/format'
import { formatIsoDate, todayInTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import { PaymentButtons } from './payment-buttons'
import { useUpdatePayment } from './use-finance'

/** Payment of a delivered order: paid / unpaid, due date, undo. Managers only. */
export function PaymentCard({ order }: { order: OrderWithDetails }) {
  const { t, i18n } = useTranslation()
  const isManager = useIsManager()
  const update = useUpdatePayment()
  const [dueDate, setDueDate] = useState(order.due_date ?? '')
  if (!isManager || order.status !== 'delivered' || order.total_gross_cents <= 0) return null

  const paid = order.paid_at !== null
  const overdue = !paid && order.due_date !== null && order.due_date < todayInTallinn()

  return (
    <Card className={cn('gap-3 border-l-4 py-4', paid ? 'border-l-emerald-600' : overdue ? 'border-l-primary' : 'border-l-amber-500')}>
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2">
          {paid ? <CheckCircle2Icon className="size-5 text-emerald-700" /> : <BanknoteIcon className="size-5 text-primary" />}
          {paid ? t('finance.paid') : t('finance.unpaid')}
          <span className="ml-auto font-mono">{formatMoney(order.total_gross_cents, i18n.language)}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        {update.error && <FormAlert variant="error" messageKey={errorToKey(update.error)} />}
        {paid ? (
          <div className="flex flex-wrap items-center gap-3">
            <span>
              {formatDateTime(order.paid_at!)} · {t(`finance.methods.${order.payment_method as 'cash'}`)}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={update.isPending}
              onClick={() => update.mutate({ orderId: order.id, patch: { paid_at: null } })}
            >
              <RotateCcwIcon />
              {t('finance.undoPayment')}
            </Button>
          </div>
        ) : (
          <>
            <PaymentButtons orderId={order.id} />
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="due-date">{t('finance.dueDate')}</Label>
                <Input id="due-date" type="date" className="w-44" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
              {dueDate !== (order.due_date ?? '') && dueDate !== '' && (
                <Button
                  variant="outline"
                  disabled={update.isPending}
                  onClick={() => update.mutate({ orderId: order.id, patch: { due_date: dueDate } })}
                >
                  {t('common.save')}
                </Button>
              )}
              {overdue && order.due_date && (
                <span className="pb-2 font-medium text-primary">
                  {t('finance.overdueSince', { date: formatIsoDate(order.due_date) })}
                </span>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
