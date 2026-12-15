import { PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BackLink } from '@/components/back-link'
import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { commonVatRate, formatOrderNumber, formatQuantity, lineGrossCents } from '@/features/orders/format'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { OrderTotals } from '@/features/orders/order-totals'
import { ReviewCard } from '@/features/reviews/review-form'
import { formatDate, formatMoney } from '@/lib/format'
import { formatIsoDate } from '@/lib/tallinn-time'

import { useMyOrder } from './use-cabinet'

/** /c/:slug/orders/:orderId — one work order as the customer sees it (printable). */
export function PortalOrder({ slug, orderId }: { slug: string; orderId: string }) {
  const { t, i18n } = useTranslation()
  const order = useMyOrder(orderId)
  if (order.isPending) return <FullPageSpinner />
  if (order.isError) return <ErrorState onRetry={() => void order.refetch()} />
  if (!order.data) return <ErrorState messageKey="errors.notFound" />
  const o = order.data
  const money = (c: number) => formatMoney(c, i18n.language)
  const km = (n: number) => new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE').format(n)

  return (
    <>
      <div className="flex items-center justify-between print:hidden">
        <BackLink to={`/c/${slug}/me?tab=history`} />
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <PrinterIcon />
          {t('portal.order.print')}
        </Button>
      </div>
      <Card className="border-t-4 border-t-primary print:border-0 print:shadow-none">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            {t('portal.order.title', { number: formatOrderNumber(o.number_year, o.number) })}
            <OrderStatusBadge status={o.status} />
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {o.company.name}
            {o.company.reg_code && ` · ${t('portal.order.regCode', { code: o.company.reg_code })}`}
            {o.company.vat_number && ` · ${o.company.vat_number}`}
            {o.company.address && ` · ${o.company.address}`}
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-muted-foreground">{t('portal.order.date')}</dt>
            <dd>
              {formatDate(o.created_at)}
              {o.delivered_at && ` → ${formatDate(o.delivered_at)}`}
            </dd>
            <dt className="text-muted-foreground">{t('portal.order.car')}</dt>
            <dd className="flex flex-wrap items-center gap-2">
              {o.plate && <LicensePlate plate={o.plate} />}
              {o.vehicle_label}
            </dd>
            {o.mileage_km !== null && (
              <>
                <dt className="text-muted-foreground">{t('orders.print.mileage')}</dt>
                <dd>{km(o.mileage_km)} km</dd>
              </>
            )}
            {o.complaint && (
              <>
                <dt className="text-muted-foreground">{t('portal.order.complaint')}</dt>
                <dd className="whitespace-pre-line">{o.complaint}</dd>
              </>
            )}
          </dl>

          {o.items.length === 0 ? (
            <p className="text-muted-foreground">{t('orders.noItems')}</p>
          ) : (
            <table className="w-full text-left">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 font-normal">{t('portal.order.item')}</th>
                  <th className="py-2 text-right font-normal">{t('portal.order.qty')}</th>
                  <th className="hidden py-2 text-right font-normal sm:table-cell">{t('portal.order.price')}</th>
                  <th className="py-2 text-right font-normal">{t('orders.print.sum')}</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((i, n) => (
                  <tr key={n} className="border-b last:border-0">
                    <td className="py-2">
                      {i.name}
                      <span className="block text-xs text-muted-foreground">{t(`orders.itemTypes.${i.type as 'service'}`)}</span>
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {formatQuantity(i.quantity, i18n.language)} {t(`units.${i.unit as 'piece'}`)}
                    </td>
                    <td className="hidden py-2 text-right sm:table-cell">{money(i.unit_price_cents)}</td>
                    <td className="py-2 text-right">{money(lineGrossCents(i.quantity, i.unit_price_cents))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <OrderTotals order={o} vatRate={commonVatRate(o.items)} />
          <p className={o.paid_at ? 'text-emerald-700' : 'font-medium text-amber-700'}>
            {o.paid_at
              ? t('portal.order.paid', {
                  date: formatDate(o.paid_at),
                  method: o.payment_method ? t(`finance.methods.${o.payment_method as 'cash'}`) : '',
                })
              : o.status === 'delivered'
                ? t('portal.order.unpaid', { date: o.due_date ? formatIsoDate(o.due_date) : '—' })
                : t('portal.order.inProgress')}
          </p>
        </CardContent>
      </Card>
      <div id="review" className="scroll-mt-24">
        <ReviewCard orderId={o.id} />
      </div>
    </>
  )
}
