import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { LicensePlate } from '@/components/license-plate'
import { formatOrderNumber } from '@/features/orders/format'
import { formatDate, formatMoney } from '@/lib/format'

import { CabinetCard } from './cabinet-parts'
import { useMyOrders } from './use-cabinet'

/** All delivered work orders, newest first. */
export function CabinetHistory({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation()
  const orders = useMyOrders()
  const delivered = orders.data?.filter((o) => o.status === 'delivered')
  const km = (n: number) => new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE').format(n)
  return (
    <CabinetCard title={t('portal.history.title')} query={{ ...orders, data: delivered }} empty={t('portal.history.empty')}>
      {(items) =>
        items.map((o) => (
          <Link key={o.id} to={`/c/${slug}/orders/${o.id}`} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-3 hover:bg-muted/50">
            <span className="flex w-28 flex-col">
              <span className="font-medium">{formatDate(o.delivered_at ?? o.created_at)}</span>
              <span className="font-mono text-xs text-muted-foreground">{formatOrderNumber(o.number_year, o.number)}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-center gap-2">
                {o.plate && <LicensePlate plate={o.plate} />}
                {o.vehicle_label}
              </span>
              {o.complaint && <span className="truncate text-muted-foreground">{o.complaint}</span>}
              {o.mileage_km !== null && <span className="text-xs text-muted-foreground">{t('portal.cars.mileage', { km: km(o.mileage_km) })}</span>}
            </span>
            <span className="flex flex-col items-end">
              <span className="font-medium">{formatMoney(o.total_gross_cents, i18n.language)}</span>
              {!o.paid_at && <span className="text-xs font-medium text-amber-700">{t('portal.history.unpaid')}</span>}
            </span>
          </Link>
        ))
      }
    </CabinetCard>
  )
}
