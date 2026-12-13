import { BatteryChargingIcon, MapPinIcon, PhoneIcon, PlusIcon, TruckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { useIsManager } from '@/features/company/use-role'
import { STATUS_STYLES } from '@/features/roadside/constants'
import { useRoadsideJobs, type RoadsideJob } from '@/features/roadside/use-roadside'
import { formatDateTime, formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Towing and jump start calls. */
export function RoadsidePage() {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const [params, setParams] = useSearchParams()
  const open = params.get('tab') !== 'done'
  const jobs = useRoadsideJobs(open)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('roadside.title')}
        subtitle={t('roadside.subtitle')}
        actions={
          isManager && (
            <Button asChild>
              <Link to="/roadside/new">
                <PlusIcon />
                {t('roadside.add')}
              </Link>
            </Button>
          )
        }
      />
      <div className="flex gap-1 border-b">
        {(['open', 'done'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setParams(k === 'open' ? {} : { tab: 'done' }, { replace: true })}
            className={cn(
              'border-b-2 px-3 py-2 text-sm font-medium',
              (k === 'open') === open ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`roadside.tabs.${k}`)}
          </button>
        ))}
      </div>
      {jobs.isError ? (
        <ErrorState onRetry={() => void jobs.refetch()} />
      ) : jobs.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : jobs.data.length === 0 ? (
        <p className="rounded-md border border-dashed p-8 text-center text-muted-foreground">
          {open ? t('roadside.emptyOpen') : t('roadside.emptyDone')}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.data.map((j) => (
            <JobCard key={j.id} job={j} />
          ))}
        </div>
      )}
    </div>
  )
}

function JobCard({ job: j }: { job: RoadsideJob }) {
  const { t, i18n } = useTranslation()
  const Icon = j.kind === 'tow' ? TruckIcon : BatteryChargingIcon
  const phone = j.customer?.phone ?? j.contact_phone
  return (
    <Card className="gap-2 py-3">
      <CardContent className="flex flex-col gap-2 px-4 text-sm">
        <Link to={`/roadside/${j.id}`} className="flex flex-wrap items-center gap-2 hover:underline">
          <Icon className="size-5 text-primary" />
          <span className="font-medium">
            {t(`roadside.kinds.${j.kind as 'tow'}`)} · {t(`roadside.zones.${j.zone as 'city'}`)}
          </span>
          <span className={cn('rounded px-2 py-0.5 text-xs font-medium', STATUS_STYLES[j.status])}>
            {t(`roadside.statuses.${j.status as 'new'}`)}
          </span>
          <span className="ml-auto font-mono font-medium">{formatMoney(j.price_cents, i18n.language)}</span>
        </Link>
        <span>
          {j.customer?.name ?? j.contact_name ?? phone}
          {(j.vehicle || j.car_text) && (
            <span className="text-muted-foreground">
              {' '}
              · {j.vehicle ? [j.vehicle.make, j.vehicle.model].filter(Boolean).join(' ') : j.car_text}
            </span>
          )}
        </span>
        {j.pickup_address && (
          <span className="flex items-center gap-1 text-muted-foreground">
            <MapPinIcon className="size-3.5" />
            {j.pickup_address}
            {j.dropoff_address && ` → ${j.dropoff_address}`}
          </span>
        )}
        <span className="text-xs text-muted-foreground">
          {formatDateTime(j.scheduled_at ?? j.created_at)}
          {j.driver && ` · ${j.driver.full_name}`}
        </span>
        {phone && (j.status === 'new' || j.status === 'on_way') && (
          <Button asChild size="sm" variant="outline" className="self-start">
            <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
              <PhoneIcon />
              {t('notify.call')}
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
