import { ArrowLeftIcon, PrinterIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import logo from '@/assets/brand/logo.png'
import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { formatPlate } from '@/features/customers/plate'
import { useTireSet } from '@/features/tires/use-tires'
import { formatDate } from '@/lib/format'

/** /tires/:id/label — label for the tyre bag/rack (A6 area, 4 copies on A4 not needed). */
export function TireLabelPage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const set = useTireSet(id)
  if (set.isPending) return <FullPageSpinner />
  if (set.isError) return <ErrorState onRetry={() => void set.refetch()} />
  if (!set.data) return <ErrorState messageKey="errors.notFound" />
  const s = set.data

  return (
    <div className="min-h-svh bg-muted print:bg-white">
      <div className="flex items-center justify-between gap-2 border-b bg-background px-4 py-2 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/tires/${s.id}`}>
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
      <article className="mx-auto my-6 flex w-[148mm] flex-col gap-4 border-2 border-black bg-white p-[8mm] text-black shadow print:m-0 print:shadow-none">
        <div className="flex items-center justify-between border-b-4 border-[#c40408] pb-3">
          <img src={logo} alt="Autohospidal" className="h-7 w-auto" />
          <span className="text-sm">{t('tires.title')}</span>
        </div>
        <p className="text-center font-mono text-7xl font-bold tracking-wider">{s.location}</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-base">
          <span className="text-neutral-600">{t('calendar.fields.customer')}</span>
          <span className="font-medium">{s.customer?.name}</span>
          {s.vehicle && (
            <>
              <span className="text-neutral-600">{t('calendar.fields.vehicle')}</span>
              <span className="font-mono font-medium">{formatPlate(s.vehicle.plate)}</span>
            </>
          )}
          <span className="text-neutral-600">{t('tires.fields.season')}</span>
          <span className="font-medium">{t(`tires.seasons.${s.season as 'summer'}`)}</span>
          {s.size && (
            <>
              <span className="text-neutral-600">{t('tires.fields.size')}</span>
              <span className="font-medium">{s.size}</span>
            </>
          )}
          <span className="text-neutral-600">{t('tires.fields.quantity')}</span>
          <span className="font-medium">
            {s.quantity} {t('tires.pcs')}
            {s.with_rims && ` · ${t('tires.withRims')}`}
          </span>
          {s.stored_at && (
            <>
              <span className="text-neutral-600">{t('tires.fields.storedAt')}</span>
              <span className="font-medium">{formatDate(s.stored_at)}</span>
            </>
          )}
        </div>
      </article>
    </div>
  )
}
