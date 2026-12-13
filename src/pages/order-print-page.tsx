import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import logo from '@/assets/brand/logo.png'
import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { type Unit } from '@/features/catalog/constants'
import { formatPlate } from '@/features/customers/plate'
import { commonVatRate, formatOrderNumber, formatQuantity, lineGrossCents } from '@/features/orders/format'
import { OrderTotals } from '@/features/orders/order-totals'
import { useCompany, useOrder } from '@/features/orders/use-orders'
import { formatDate, formatMoney } from '@/lib/format'

/** /orders/:id/print — A4 work order form for the customer. */
export function OrderPrintPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const order = useOrder(id)
  const company = useCompany()

  if (order.isPending || company.isPending) return <FullPageSpinner />
  if (order.isError || company.isError) return <ErrorState onRetry={() => void order.refetch()} />
  if (!order.data) return <ErrorState messageKey="errors.notFound" />

  const o = order.data
  const c = company.data
  const money = (cents: number) => formatMoney(cents, i18n.language)
  const number = new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE')
  const terms = t('orders.print.terms', { returnObjects: true }) as string[]

  return (
    <div className="min-h-svh bg-muted print:bg-white">
      {/* Toolbar, hidden on paper */}
      <div className="flex items-center justify-between gap-2 border-b bg-background px-4 py-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/orders/${o.id}`}>
            <ArrowLeftIcon />
            {t('common.back')}
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Button onClick={() => window.print()}>
            <PrinterIcon />
            {t('common.print')}
          </Button>
        </div>
      </div>

      <article className="mx-auto my-6 flex max-w-[210mm] flex-col gap-6 bg-white p-[12mm] text-[13px] leading-snug text-black shadow print:m-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-4 border-[#c40408] pb-4">
          <div>
            <img src={logo} alt="Autohospidal" className="h-9 w-auto" />
            <div className="mt-2 text-xs text-neutral-600">
              <p className="font-medium text-black">{c.name}</p>
              {c.address && <p>{c.address}</p>}
              <p>
                {[c.phone && `Tel ${c.phone}`, c.email].filter(Boolean).join(' · ')}
              </p>
              <p>
                {[c.reg_code && `${t('orders.print.regCode')} ${c.reg_code}`, c.vat_number && `${t('orders.print.vatNumber')} ${c.vat_number}`]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <div className="text-right">
            <h1 className="text-xl font-medium">{t('orders.print.title')}</h1>
            <p className="font-mono text-lg">{formatOrderNumber(o.number_year, o.number)}</p>
            <p className="text-xs text-neutral-600">
              {t('orders.print.date')}: {formatDate(o.created_at)}
            </p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-6">
          <div>
            <h2 className="mb-1 text-xs font-medium tracking-wide text-[#c40408] uppercase">{t('orders.print.customer')}</h2>
            {o.customer ? (
              <>
                <p className="font-medium">{o.customer.name}</p>
                {o.customer.reg_code && (
                  <p>
                    {t('orders.print.regCode')} {o.customer.reg_code}
                  </p>
                )}
                {o.customer.phone && <p>{o.customer.phone}</p>}
                {o.customer.email && <p>{o.customer.email}</p>}
              </>
            ) : (
              <p className="text-neutral-600">—</p>
            )}
          </div>
          <div>
            <h2 className="mb-1 text-xs font-medium tracking-wide text-[#c40408] uppercase">{t('orders.print.vehicle')}</h2>
            <p className="font-medium">{o.vehicle_label ?? '—'}</p>
            {o.vehicle && (
              <p>
                {t('orders.print.plate')}: <span className="font-mono">{formatPlate(o.vehicle.plate)}</span>
              </p>
            )}
            {o.vehicle?.vin && (
              <p>
                {t('orders.print.vin')}: <span className="font-mono">{o.vehicle.vin}</span>
              </p>
            )}
            {o.mileage_km !== null && (
              <p>
                {t('orders.print.mileage')}: {t('vehicles.mileageValue', { value: number.format(o.mileage_km) })}
              </p>
            )}
          </div>
        </section>

        {o.complaint && (
          <section>
            <h2 className="mb-1 text-xs font-medium tracking-wide text-[#c40408] uppercase">{t('orders.print.complaint')}</h2>
            <p className="whitespace-pre-line">{o.complaint}</p>
          </section>
        )}

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-black text-left text-xs">
              <th className="py-1 pr-2 font-medium">{t('orders.print.no')}</th>
              <th className="py-1 pr-2 font-medium">{t('orders.print.item')}</th>
              <th className="py-1 pr-2 text-right font-medium">{t('orders.print.qty')}</th>
              <th className="py-1 pr-2 text-right font-medium">{t('orders.print.price')}</th>
              <th className="py-1 text-right font-medium">{t('orders.print.sum')}</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((item, i) => (
              <tr key={item.id} className="border-b border-neutral-300 align-top">
                <td className="py-1.5 pr-2">{i + 1}</td>
                <td className="py-1.5 pr-2">{item.name}</td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                  {formatQuantity(Number(item.quantity), i18n.language)} {t(`units.${item.unit as Unit}`)}
                </td>
                <td className="py-1.5 pr-2 text-right whitespace-nowrap">{money(item.unit_price_cents)}</td>
                <td className="py-1.5 text-right whitespace-nowrap">
                  {money(lineGrossCents(Number(item.quantity), item.unit_price_cents))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-col gap-1">
          <OrderTotals order={o} vatRate={commonVatRate(o.items)} />
          <p className="text-right text-xs text-neutral-600">{t('orders.print.pricesNote')}</p>
        </div>

        <section className="text-xs text-neutral-700">
          <p className="mb-1 font-medium">
            {o.return_old_parts ? t('orders.print.oldPartsYes') : t('orders.print.oldPartsNo')}
          </p>
          <ul className="list-disc space-y-0.5 pl-4">
            {terms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </section>

        <footer className="mt-6 grid grid-cols-2 gap-10 text-xs">
          <div>
            <div className="h-10 border-b border-black" />
            <p className="mt-1">
              {t('orders.print.signMaster')}
              {o.assignee && <>: {o.assignee.full_name}</>}
            </p>
          </div>
          <div>
            <div className="h-10 border-b border-black" />
            <p className="mt-1">{t('orders.print.signCustomer')}</p>
          </div>
        </footer>
      </article>
    </div>
  )
}
