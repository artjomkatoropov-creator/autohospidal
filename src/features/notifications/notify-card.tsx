import { BellRingIcon, MailIcon, MessageSquareIcon, PhoneIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { FormAlert } from '@/components/form-alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useIsManager } from '@/features/company/use-role'
import { formatOrderNumber } from '@/features/orders/format'
import { useCompany, type OrderWithDetails } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

import { readyMessage, type Channel, type MessageLanguage } from './templates'
import { useOrderNotifications, useSendNotification, type SendResult } from './use-notifications'

const LANGS: readonly MessageLanguage[] = ['et', 'ru', 'en']

/** "Your car is ready" for an order with status ready (plus the send log). */
export function NotifyCard({ order, open }: { order: OrderWithDetails; open: boolean }) {
  const { t } = useTranslation()
  const history = useOrderNotifications(order.id)
  const log = history.data ?? []
  if (!open && log.length === 0) return null
  return (
    <Card className={cn('gap-3 py-4', open && 'border-l-4 border-l-emerald-600')}>
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2">
          <BellRingIcon className="size-5 text-emerald-700" />
          {open ? t('notify.title') : t('notify.history')}
        </CardTitle>
        {open && <p className="text-sm text-muted-foreground">{t('notify.subtitle')}</p>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4">
        {open && order.customer && <Composer order={order} customer={order.customer} />}
        {log.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm">
            {open && <li className="font-medium">{t('notify.history')}</li>}
            {log.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                {n.channel === 'email' ? <MailIcon className="size-3.5" /> : <MessageSquareIcon className="size-3.5" />}
                <span>{formatDateTime(n.sent_at ?? n.created_at)}</span>
                <span className="truncate">{n.recipient}</span>
                <Badge variant={n.status === 'failed' ? 'destructive' : 'secondary'}>
                  {t(`notify.statuses.${n.status as 'sent'}`)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

type Customer = NonNullable<OrderWithDetails['customer']>

function Composer({ order, customer }: { order: OrderWithDetails; customer: Customer }) {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const company = useCompany()
  const send = useSendNotification()
  const [result, setResult] = useState<SendResult | null>(null)

  const channels: Channel[] = [...(customer.email ? ['email' as const] : []), ...(customer.phone ? ['sms' as const] : [])]
  const [channel, setChannel] = useState<Channel>(channels[0] ?? 'email')
  const language: MessageLanguage = LANGS.includes(customer.language as MessageLanguage)
    ? (customer.language as MessageLanguage)
    : 'et'

  const template = company.data
    ? readyMessage(language, channel, {
        customerName: customer.name,
        plate: order.vehicle?.plate ?? null,
        vehicleLabel: order.vehicle_label,
        orderNumber: formatOrderNumber(order.number_year, order.number),
        totalCents: order.total_gross_cents,
        companyName: company.data.name,
        companyPhone: company.data.phone,
        companyAddress: company.data.address,
      })
    : null
  // Edited text per channel; until edited, the template is shown.
  const [edits, setEdits] = useState<Partial<Record<Channel, { subject: string | null; body: string }>>>({})
  const message = edits[channel] ?? template

  if (channels.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <FormAlert variant="error" messageKey="notify.noContact" />
        {isManager && (
          <Button asChild variant="outline" className="self-start">
            <Link to={`/customers/${customer.id}/edit`}>{t('notify.addContact')}</Link>
          </Button>
        )}
      </div>
    )
  }
  if (!message) return null

  const recipient = channel === 'email' ? customer.email! : customer.phone!
  const submit = (mode: 'manual' | 'service') =>
    send.mutate(
      {
        n: {
          companyId: order.company_id,
          customerId: customer.id,
          orderId: order.id,
          channel,
          language,
          recipient,
          subject: message.subject,
          body: message.body.trim(),
        },
        mode,
      },
      { onSuccess: setResult },
    )

  const mailto = `mailto:${recipient}?subject=${encodeURIComponent(message.subject ?? '')}&body=${encodeURIComponent(message.body)}`
  const smsHref = `sms:${recipient.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(message.body)}`
  const tooLong = message.body.trim().length === 0 || message.body.length > 2000

  return (
    <div className="flex flex-col gap-3">
      {channels.length > 1 && (
        <div className="flex gap-2" role="radiogroup" aria-label={t('notify.channel')}>
          {channels.map((c) => (
            <Button
              key={c}
              type="button"
              role="radio"
              aria-checked={channel === c}
              variant={channel === c ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setChannel(c)
                setResult(null)
              }}
            >
              {c === 'email' ? <MailIcon /> : <MessageSquareIcon />}
              {t(`notify.${c}`)}
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm">
        <span className="text-muted-foreground">{t('notify.to')}: </span>
        <span className="font-medium">{recipient}</span>
        <span className="block text-xs text-muted-foreground">
          {t('notify.languageHint', { language: t(`notify.languages.${language}`) })}
        </span>
      </p>
      {message.subject !== null && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notify-subject">{t('notify.subject')}</Label>
          <Input
            id="notify-subject"
            maxLength={200}
            value={message.subject}
            onChange={(e) => setEdits({ ...edits, [channel]: { ...message, subject: e.target.value } })}
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="notify-body">{t('notify.message')}</Label>
        <Textarea
          id="notify-body"
          rows={channel === 'sms' ? 3 : 8}
          maxLength={2000}
          value={message.body}
          onChange={(e) => setEdits({ ...edits, [channel]: { ...message, body: e.target.value } })}
        />
        {channel === 'sms' && (
          <span className="text-xs text-muted-foreground">
            {/* one SMS = 160 Latin or 70 Cyrillic characters */}
            {message.body.length} / {/[^\u0020-\u00ff€\n]/.test(message.body) ? 70 : 160}
          </span>
        )}
      </div>

      {send.error && <FormAlert variant="error" messageKey={errorToKey(send.error)} />}
      {(result?.status === 'sent' || result?.status === 'manual') && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {result.status === 'sent' ? t('notify.sent') : t('notify.manualLogged')}
        </p>
      )}
      {result?.status === 'failed' && (
        <FormAlert variant="error" messageKey={result.error === 'not_configured' ? 'notify.notConfigured' : 'notify.failed'} />
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {channel === 'email' ? (
          <>
            <Button className="h-11" disabled={send.isPending || tooLong} onClick={() => submit('service')}>
              <SendIcon />
              {t('notify.send')}
            </Button>
            <Button asChild variant="outline" className="h-11">
              <a href={mailto} onClick={() => !tooLong && submit('manual')}>
                <MailIcon />
                {t('notify.openMail')}
              </a>
            </Button>
          </>
        ) : (
          <Button asChild className="h-11">
            <a href={smsHref} onClick={() => !tooLong && submit('manual')}>
              <MessageSquareIcon />
              {t('notify.openSms')}
            </a>
          </Button>
        )}
        {customer.phone && (
          <Button asChild variant="outline" className="h-11">
            <a href={`tel:${customer.phone.replace(/[^\d+]/g, '')}`}>
              <PhoneIcon />
              {t('notify.call')}
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
