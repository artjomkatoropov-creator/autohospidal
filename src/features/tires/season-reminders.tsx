import { CalendarPlusIcon, CheckIcon, MailIcon, MessageSquareIcon, PhoneIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useIsManager } from '@/features/company/use-role'
import { tireSeasonMessage, type Channel, type MessageLanguage } from '@/features/notifications/templates'
import { useSendNotification } from '@/features/notifications/use-notifications'
import { useCompany } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import { todayInTallinn } from '@/lib/tallinn-time'

import { swapTarget } from './constants'
import { SeasonBadge } from './season-badge'
import { useMarkTireReminded, type TireSetWithDetails } from './use-tires'

/** Customers whose next-season tyres are still in storage: remind and book. */
export function SeasonReminders({ sets }: { sets: TireSetWithDetails[] }) {
  const { t } = useTranslation()
  const target = swapTarget(todayInTallinn())
  const due = sets.filter((s) => target.seasons.includes(s.season as never))
  const pending = due.filter((s) => !s.reminded_at || s.reminded_at < target.since)
  const done = due.filter((s) => s.reminded_at && s.reminded_at >= target.since)

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-950">
        {t(`tires.reminders.${target.kind}`, { count: due.length })}
      </p>
      {due.length === 0 && (
        <p className="rounded-md border border-dashed p-8 text-center text-muted-foreground">{t('tires.reminders.none')}</p>
      )}
      {[...pending, ...done].map((s) => (
        <ReminderRow key={s.id} set={s} kind={target.kind} reminded={done.includes(s)} />
      ))}
    </div>
  )
}

function ReminderRow({ set: s, kind, reminded }: { set: TireSetWithDetails; kind: 'autumn' | 'spring'; reminded: boolean }) {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const company = useCompany()
  const send = useSendNotification()
  const mark = useMarkTireReminded()
  const c = s.customer
  const lang: MessageLanguage = ['et', 'ru', 'en'].includes(c?.language ?? '') ? (c!.language as MessageLanguage) : 'et'

  const remind = (channel: Channel) => {
    if (!c || !company.data) return
    const recipient = channel === 'email' ? c.email : c.phone
    if (!recipient) return
    const msg = tireSeasonMessage(lang, channel, {
      customerName: c.name,
      plate: s.vehicle?.plate ?? null,
      kind,
      companyName: company.data.name,
      companyPhone: company.data.phone,
    })
    const href =
      channel === 'email'
        ? `mailto:${recipient}?subject=${encodeURIComponent(msg.subject ?? '')}&body=${encodeURIComponent(msg.body)}`
        : `sms:${recipient.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(msg.body)}`
    send.mutate(
      {
        n: {
          companyId: s.company_id,
          customerId: c.id,
          orderId: null,
          template: 'tire_season',
          channel,
          language: lang,
          recipient,
          subject: msg.subject,
          body: msg.body,
        },
        mode: 'manual',
      },
      { onSuccess: () => mark.mutate(s.id) },
    )
    window.location.href = href
  }

  return (
    <Card className="gap-2 py-3">
      <CardContent className="flex flex-col gap-2 px-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-sidebar px-2 py-0.5 font-mono text-sm font-medium text-white">{s.location}</span>
          <Link to={`/tires/${s.id}`} className="font-medium hover:underline">
            {c?.name}
          </Link>
          {s.vehicle && <LicensePlate plate={s.vehicle.plate} />}
          <SeasonBadge season={s.season} />
          {reminded && s.reminded_at && (
            <span className="flex items-center gap-1 text-xs text-emerald-700">
              <CheckIcon className="size-3.5" />
              {t('tires.reminders.done', { date: formatDate(s.reminded_at) })}
            </span>
          )}
        </div>
        {(send.error ?? mark.error) && <FormAlert variant="error" messageKey={errorToKey(send.error ?? mark.error)} />}
        <div className="flex flex-wrap gap-2">
          {isManager && c?.phone && (
            <Button size="sm" variant={reminded ? 'outline' : 'default'} disabled={send.isPending} onClick={() => remind('sms')}>
              <MessageSquareIcon />
              {t('notify.sms')}
            </Button>
          )}
          {isManager && c?.email && (
            <Button size="sm" variant="outline" disabled={send.isPending} onClick={() => remind('email')}>
              <MailIcon />
              {t('notify.email')}
            </Button>
          )}
          {c?.phone && (
            <Button asChild size="sm" variant="outline">
              <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>
                <PhoneIcon />
                {t('notify.call')}
              </a>
            </Button>
          )}
          {isManager && c && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/calendar/new?customer=${c.id}&title=${encodeURIComponent(t('tires.swapTitle'))}`}>
                <CalendarPlusIcon />
                {t('tires.book')}
              </Link>
            </Button>
          )}
          {isManager && !reminded && (
            <Button size="sm" variant="ghost" disabled={mark.isPending} onClick={() => mark.mutate(s.id)}>
              <CheckIcon />
              {t('tires.reminders.markDone')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
