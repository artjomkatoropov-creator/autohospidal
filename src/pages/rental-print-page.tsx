import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import logo from '@/assets/brand/logo.png'
import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { formatPlate } from '@/features/customers/plate'
import { useCompany } from '@/features/orders/use-orders'
import { useRental } from '@/features/rentals/use-rentals'
import { formatDateTime, formatMoney } from '@/lib/format'

/** /rentals/:id/print — short rental / replacement car act for signing. */
export function RentalPrintPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const rental = useRental(id)
  const company = useCompany()
  if (rental.isPending || company.isPending) return <FullPageSpinner />
  if (rental.isError || company.isError) return <ErrorState onRetry={() => void rental.refetch()} />
  if (!rental.data) return <ErrorState messageKey="errors.notFound" />
  const r = rental.data
  const c = company.data
  const money = (x: number) => formatMoney(x, i18n.language)
  const terms = t(r.kind === 'rental' ? 'rentals.print.termsRental' : 'rentals.print.termsReplacement', { returnObjects: true }) as string[]

  const row = (label: string, value: string | null | undefined) =>
    value ? (
      <>
        <span className="text-neutral-600">{label}</span>
        <span className="font-medium">{value}</span>
      </>
    ) : null

  return (
    <div className="min-h-svh bg-muted print:bg-white">
      <div className="flex items-center justify-between gap-2 border-b bg-background px-4 py-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/rentals/${r.id}`}>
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
      <article className="mx-auto my-6 flex max-w-[210mm] flex-col gap-5 bg-white p-[12mm] text-[13px] leading-snug text-black shadow print:m-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-4 border-[#c40408] pb-4">
          <div>
            <img src={logo} alt="Autohospidal" className="h-9 w-auto" />
            <div className="mt-2 text-xs text-neutral-600">
              <p className="font-medium text-black">{c.name}</p>
              {c.reg_code && <p>{t('customers.fields.regCode')}: {c.reg_code}</p>}
              {c.address && <p>{c.address}</p>}
              {c.phone && <p>{c.phone}</p>}
            </div>
          </div>
          <h1 className="text-right text-xl font-semibold">
            {t(r.kind === 'rental' ? 'rentals.print.titleRental' : 'rentals.print.titleReplacement')}
          </h1>
        </header>
        <section className="grid grid-cols-[12rem_1fr] gap-x-4 gap-y-1">
          {row(t('calendar.fields.customer'), r.customer?.name)}
          {row(t('customers.fields.phone'), r.customer?.phone)}
          {row(t('rentals.fields.car'), [r.car?.make, r.car?.model, r.car?.plate && formatPlate(r.car.plate)].filter(Boolean).join(' '))}
          {row(t('rentals.fields.start'), formatDateTime(r.starts_at))}
          {row(t('rentals.fields.end'), formatDateTime(r.ends_at))}
          {row(t('rentals.fields.dailyPrice'), money(r.daily_price_cents))}
          {row(t('rentals.print.total'), `${money(r.total_cents)} (${t('rentals.daysCount', { count: r.days })})`)}
          {r.deposit_cents > 0 && row(t('rentals.fields.deposit'), money(r.deposit_cents))}
          {row(t('rentals.fields.mileageOut'), r.mileage_out === null ? '______ km' : `${r.mileage_out} km`)}
          {row(t('rentals.fields.mileageIn'), r.mileage_in === null ? '______ km' : `${r.mileage_in} km`)}
        </section>
        <section>
          <h2 className="mb-1 font-semibold">{t('rentals.print.terms')}</h2>
          <ol className="list-decimal space-y-0.5 pl-5">
            {terms.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </section>
        <section className="mt-8 grid grid-cols-2 gap-10">
          <div className="border-t border-black pt-1">{t('rentals.print.signCompany')}</div>
          <div className="border-t border-black pt-1">{t('rentals.print.signCustomer')}</div>
        </section>
      </article>
    </div>
  )
}
