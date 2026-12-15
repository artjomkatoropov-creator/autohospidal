import { CheckIcon, PauseIcon, PhoneIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ConfirmButton } from '@/components/confirm-button'
import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { formatOrderNumber } from '@/features/orders/format'
import { ReviewPrompt } from '@/features/reviews/review-prompt'
import { errorToKey } from '@/lib/errors'
import { formatDate, formatMoney } from '@/lib/format'
import { formatIsoDate, toTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import { CabinetCard } from './cabinet-parts'
import { cabinetErrorKey, useCancelMyAppointment, useMyAppointments, useMyOrders, type MyOrder } from './use-cabinet'
import type { PortalInfo } from './use-portal'

// Waiting for parts is a pause inside "in progress", not a step: the bar never goes back.
const STEPS = ['accepted', 'in_progress', 'ready'] as const

export function CabinetOverview({ slug, info }: { slug: string; info: PortalInfo }) {
  const { t, i18n } = useTranslation()
  const orders = useMyOrders()
  const appointments = useMyAppointments()
  const cancel = useCancelMyAppointment()
  const active = orders.data?.filter((o) => o.status !== 'delivered')
  const unpaid = orders.data?.filter((o) => o.status === 'delivered' && !o.paid_at) ?? []
  const upcoming = appointments.data?.filter((a) => a.status === 'scheduled' && new Date(a.ends_at) > new Date())

  return (
    <>
      {unpaid.length > 0 && (
        <Card className="border-amber-400 bg-amber-50">
          <CardContent className="flex flex-col gap-2 text-sm">
            <p className="font-medium">{t('portal.unpaid.title', { count: unpaid.length })}</p>
            {unpaid.map((o) => (
              <Link key={o.id} to={`/c/${slug}/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 hover:underline">
                <span>
                  {formatOrderNumber(o.number_year, o.number)} · {formatDate(o.delivered_at ?? o.created_at)}
                  {o.due_date && ` · ${t('portal.unpaid.due', { date: formatIsoDate(o.due_date) })}`}
                </span>
                <span className="font-medium">{formatMoney(o.total_gross_cents, i18n.language)}</span>
              </Link>
            ))}
            <p className="text-muted-foreground">{t('portal.unpaid.hint')}</p>
          </CardContent>
        </Card>
      )}

      <ReviewPrompt slug={slug} />

      <CabinetCard title={t('portal.repairs.title')} query={{ ...orders, data: active }} empty={t('portal.repairs.empty')}>
        {(items) => items.map((o) => <RepairStatus key={o.id} slug={slug} order={o} phone={info.company.phone} />)}
      </CabinetCard>

      <CabinetCard
        title={t('portal.bookings.title')}
        query={{ ...appointments, data: upcoming }}
        empty={t('portal.bookings.empty')}
        action={
          info.booking_enabled && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/book/${slug}`}>{t('portal.bookNow')}</Link>
            </Button>
          )
        }
      >
        {(items) => (
          <>
            {cancel.error && <FormAlert variant="error" messageKey={cabinetErrorKey(cancel.error) ?? errorToKey(cancel.error)} />}
            {items.map((a) => {
              const s = toTallinn(a.starts_at)
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-3">
                  <span className="font-medium">
                    {formatIsoDate(s.date)} {s.time}
                  </span>
                  <span className="flex-1">{a.title}</span>
                  {a.plate ? <LicensePlate plate={a.plate} /> : a.car_text && <span className="text-muted-foreground">{a.car_text}</span>}
                  {a.can_cancel ? (
                    <ConfirmButton
                      title={t('portal.bookings.cancelTitle')}
                      description={t('portal.bookings.cancelText', { date: `${formatIsoDate(s.date)} ${s.time}` })}
                      confirmLabel={t('portal.bookings.cancelConfirm')}
                      cancelLabel={t('portal.bookings.keep')}
                      disabled={cancel.isPending}
                      onConfirm={() => cancel.mutate(a.id)}
                    >
                      {t('portal.bookings.cancel')}
                    </ConfirmButton>
                  ) : (
                    <span className="text-xs text-muted-foreground">{t('portal.bookings.callToChange')}</span>
                  )}
                </div>
              )
            })}
          </>
        )}
      </CabinetCard>
    </>
  )
}

/** One car in the workshop: progress from "accepted" to "ready". */
function RepairStatus({ slug, order: o, phone }: { slug: string; order: MyOrder; phone: string | null }) {
  const { t } = useTranslation()
  const paused = o.status === 'waiting_parts'
  const current = paused ? 1 : STEPS.indexOf(o.status as (typeof STEPS)[number])
  const ready = o.status === 'ready'
  return (
    <div className={cn('flex flex-col gap-3 rounded-md border p-3', ready && 'border-emerald-500 bg-emerald-50')}>
      <Link to={`/c/${slug}/orders/${o.id}`} className="flex flex-wrap items-center gap-2 hover:underline">
        {o.plate && <LicensePlate plate={o.plate} />}
        <span className="font-medium">{o.vehicle_label}</span>
        <span className="ml-auto font-mono text-xs text-muted-foreground">{formatOrderNumber(o.number_year, o.number)}</span>
      </Link>
      {ready && <p className="font-medium text-emerald-800">{t('portal.repairs.ready')}</p>}
      <ol className="grid grid-cols-3 gap-1">
        {STEPS.map((step, i) => (
          <li key={step} className="flex flex-col gap-1">
            <span className={cn('h-1.5 rounded-full', i <= current ? (ready ? 'bg-emerald-500' : paused && i === current ? 'bg-amber-400' : 'bg-primary') : 'bg-muted')} />
            <span className={cn('flex items-center gap-1 text-xs', i === current ? 'font-medium' : 'text-muted-foreground')}>
              {i < current && <CheckIcon className="size-3" />}
              {t(`orders.statuses.${step}`)}
            </span>
          </li>
        ))}
      </ol>
      {paused ? (
        <p className="flex items-center gap-1.5 self-start rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
          <PauseIcon className="size-3" />
          {t('portal.repairs.waitingParts', { date: formatDate(o.status_changed_at) })}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t('portal.repairs.since', { date: formatDate(o.status_changed_at) })}</p>
      )}
      {phone && (
        <Button asChild variant="outline" size="sm" className="self-start">
          <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
            <PhoneIcon />
            {t('portal.repairs.call')}
          </a>
        </Button>
      )}
    </div>
  )
}
