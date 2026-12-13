import { useTranslation } from 'react-i18next'

import { formatMoney } from '@/lib/format'

type Totals = { total_net_cents: number; total_vat_cents: number; total_gross_cents: number }

/** Net / VAT / total block (numbers come from the database). */
export function OrderTotals({ order, vatRate }: { order: Totals; vatRate?: number }) {
  const { t, i18n } = useTranslation()
  const money = (c: number) => formatMoney(c, i18n.language)
  return (
    <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
      <dt className="text-muted-foreground">{t('orders.totals.net')}</dt>
      <dd className="text-right">{money(order.total_net_cents)}</dd>
      <dt className="text-muted-foreground">
        {vatRate === undefined ? t('orders.totals.vat') : t('orders.totals.vatRate', { rate: vatRate })}
      </dt>
      <dd className="text-right">{money(order.total_vat_cents)}</dd>
      <dt className="border-t pt-1 text-base font-semibold">{t('orders.totals.gross')}</dt>
      <dd className="border-t pt-1 text-right text-base font-semibold">{money(order.total_gross_cents)}</dd>
    </dl>
  )
}
