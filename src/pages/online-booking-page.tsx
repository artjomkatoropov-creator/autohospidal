import { CopyIcon, ExternalLinkIcon, GlobeIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { PageHeader } from '@/components/page-header'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  slugify,
  useBookingSettings,
  useOnlineBookings,
  useSaveBookingSettings,
  useSetBookable,
} from '@/features/booking/use-booking'
import { localized } from '@/features/catalog/pricing'
import { useCatalog } from '@/features/catalog/use-catalog'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { useIsManager } from '@/features/company/use-role'
import { errorToKey } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import type { TranslationKey } from '@/lib/i18n/types'

const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,40}$/

/** Owner/admin: online booking for the company's website. */
export function OnlineBookingPage() {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const settings = useBookingSettings()
  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (settings.isPending) return <FullPageSpinner />
  if (settings.isError) return <ErrorState onRetry={() => void settings.refetch()} />
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('booking.title')} subtitle={t('booking.subtitle')} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <SettingsCard settings={settings.data} />
          {settings.data && <LinkCard slug={settings.data.slug} enabled={settings.data.enabled} />}
        </div>
        <div className="flex flex-col gap-4">
          <ServicesCard />
          <LatestCard />
        </div>
      </div>
    </div>
  )
}

type Settings = NonNullable<ReturnType<typeof useBookingSettings>['data']>

function SettingsCard({ settings }: { settings: Settings | null }) {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const save = useSaveBookingSettings()
  const [enabled, setEnabled] = useState(settings?.enabled ?? true)
  const [accounts, setAccounts] = useState(settings?.accounts_enabled ?? true)
  const [requireAccount, setRequireAccount] = useState(settings?.require_account ?? false)
  const [slug, setSlug] = useState(settings?.slug ?? slugify(profile?.company?.name ?? ''))
  const [capacity, setCapacity] = useState(String(settings?.capacity ?? 2))
  const [daysAhead, setDaysAhead] = useState(String(settings?.days_ahead ?? 30))
  const [error, setError] = useState<TranslationKey | null>(null)
  const [saved, setSaved] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const cap = Number(capacity)
    const days = Number(daysAhead)
    if (!SLUG_RE.test(slug)) return setError('booking.slugInvalid')
    if (!Number.isInteger(cap) || cap < 1 || cap > 20) return setError('booking.capacityInvalid')
    if (!Number.isInteger(days) || days < 1 || days > 90) return setError('booking.daysInvalid')
    setError(null)
    setSaved(false)
    save.mutate({ enabled, slug, capacity: cap, days_ahead: days, accounts_enabled: accounts, require_account: accounts && requireAccount }, { onSuccess: () => setSaved(true) })
  }

  return (
    <Card className="border-t-4 border-t-primary">
      <CardHeader>
        <CardTitle>{t('booking.settings')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <FieldGroup>
            {(error || save.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(save.error, 'booking.slugTaken')} />}
            {saved && <p className="text-sm text-emerald-700">{t('booking.saved')}</p>}
            <Field orientation="horizontal">
              <Checkbox id="enabled" checked={enabled} onCheckedChange={(v) => setEnabled(v === true)} />
              <FieldLabel htmlFor="enabled" className="font-normal">
                {t('booking.enabled')}
              </FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <Checkbox id="accounts" checked={accounts} onCheckedChange={(v) => setAccounts(v === true)} />
              <div className="flex flex-col gap-1">
                <FieldLabel htmlFor="accounts" className="font-normal">
                  {t('booking.accountsEnabled')}
                </FieldLabel>
                <p className="text-sm text-muted-foreground">{t('booking.accountsHint')}</p>
              </div>
            </Field>
            {accounts && (
              <Field orientation="horizontal" className="pl-6">
                <Checkbox id="requireAccount" checked={requireAccount} onCheckedChange={(v) => setRequireAccount(v === true)} />
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="requireAccount" className="font-normal">
                    {t('booking.requireAccount')}
                  </FieldLabel>
                  <p className="text-sm text-muted-foreground">{t('booking.requireAccountHint')}</p>
                </div>
              </Field>
            )}
            <TextField
              id="slug"
              label={t('booking.slug')}
              hint={`${window.location.origin}/book/${slug}`}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="capacity" inputMode="numeric" label={t('booking.capacity')} hint={t('booking.capacityHint')} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              <TextField id="daysAhead" inputMode="numeric" label={t('booking.daysAhead')} value={daysAhead} onChange={(e) => setDaysAhead(e.target.value)} />
            </div>
            <p className="text-sm text-muted-foreground">{t('booking.rules')}</p>
            <div className="flex justify-end">
              <SubmitButton isPending={save.isPending} className="sm:w-auto">
                {t('common.save')}
              </SubmitButton>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

function LinkCard({ slug, enabled }: { slug: string; enabled: boolean }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState<string | null>(null)
  const url = `${window.location.origin}/book/${slug}`
  const embed = `<iframe src="${url}" style="width:100%;min-height:900px;border:0" title="Online booking"></iframe>`
  const copy = (text: string) => {
    void navigator.clipboard.writeText(text).then(() => setCopied(text))
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <GlobeIcon className="size-5 text-primary" />
          {t('booking.linkTitle')}
        </CardTitle>
        <CardDescription>{enabled ? t('booking.linkHint') : t('booking.disabledHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <code className="rounded-md bg-muted px-3 py-2 break-all">{url}</code>
        <p className="text-muted-foreground">
          {t('booking.cabinetLink')} <code className="break-all">{`${window.location.origin}/c/${slug}`}</code>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => copy(url)}>
            <CopyIcon />
            {copied === url ? t('booking.copied') : t('booking.copyLink')}
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLinkIcon />
              {t('booking.open')}
            </a>
          </Button>
        </div>
        <p className="mt-2 text-muted-foreground">{t('booking.embedHint')}</p>
        <code className="rounded-md bg-muted px-3 py-2 text-xs break-all">{embed}</code>
        <Button variant="outline" size="sm" className="self-start" onClick={() => copy(embed)}>
          <CopyIcon />
          {copied === embed ? t('booking.copied') : t('booking.copyEmbed')}
        </Button>
      </CardContent>
    </Card>
  )
}

function ServicesCard() {
  const { t, i18n } = useTranslation()
  const catalog = useCatalog()
  const setBookable = useSetBookable()
  const items = (catalog.data ?? []).filter((c) => c.is_active)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('booking.services')}</CardTitle>
        <CardDescription>{t('booking.servicesHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {setBookable.error && <FormAlert variant="error" messageKey={errorToKey(setBookable.error)} />}
        {catalog.isError ? (
          <ErrorState onRetry={() => void catalog.refetch()} />
        ) : items.length === 0 ? (
          <p className="text-muted-foreground">{t('booking.noCatalog')}</p>
        ) : (
          items.map((c) => (
            <label key={c.id} className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm hover:bg-muted/50">
              <Checkbox
                checked={c.bookable}
                disabled={setBookable.isPending}
                onCheckedChange={(v) => setBookable.mutate({ id: c.id, bookable: v === true })}
              />
              <span className="flex-1">{localized(c, i18n.language).name}</span>
              <span className="text-xs text-muted-foreground">{t('booking.public.minutes', { count: c.duration_min ?? 60 })}</span>
            </label>
          ))
        )}
      </CardContent>
    </Card>
  )
}

function LatestCard() {
  const { t } = useTranslation()
  const bookings = useOnlineBookings()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('booking.latest')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {bookings.isError ? (
          <ErrorState onRetry={() => void bookings.refetch()} />
        ) : !bookings.data ? null : bookings.data.length === 0 ? (
          <p className="text-muted-foreground">{t('booking.noBookings')}</p>
        ) : (
          bookings.data.map((b) => (
            <Link key={b.id} to={`/calendar/${b.id}`} className="flex flex-col rounded-md border px-3 py-2 hover:bg-muted/50">
              <span className="font-medium">
                {formatDateTime(b.starts_at)} · {b.title}
              </span>
              <span className="text-muted-foreground">
                {[b.customer?.name ?? b.contact_name, b.vehicle?.plate ?? b.car_text].filter(Boolean).join(' · ')}
                {b.status !== 'scheduled' && ` · ${t(`calendar.statuses.${b.status as 'scheduled'}`)}`}
                {b.customer && <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">{t('booking.fromCabinet')}</span>}
              </span>
              <span className="text-xs text-muted-foreground">{t('booking.receivedAt', { date: formatDateTime(b.created_at) })}</span>
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  )
}
