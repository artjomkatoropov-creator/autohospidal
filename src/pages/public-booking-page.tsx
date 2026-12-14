import { CalendarCheckIcon, ClockIcon, MapPinIcon, PhoneIcon, UserRoundIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { BrandLogo } from '@/components/brand-logo'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LanguageSwitcher } from '@/components/language-switcher'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import {
  bookingErrorCode,
  usePublicBook,
  usePublicBookingInfo,
  usePublicSlots,
  type PublicBookingInfo,
  type PublicService,
} from '@/features/booking/use-booking'
import { formatMoney } from '@/lib/format'
import { addDays, formatIsoDate, todayInTallinn, weekdayOf } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

/** /book/:slug — public page for the company's website (no login). */
export function PublicBookingPage() {
  const { t } = useTranslation()
  const { slug = '' } = useParams()
  const info = usePublicBookingInfo(slug)

  return (
    <div className="min-h-svh bg-muted">
      <header className="flex items-center justify-between gap-2 border-b bg-background px-4 py-3">
        <BrandLogo />
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/c/${slug}`}>
              <UserRoundIcon />
              <span className="hidden sm:inline">{t('portal.myCabinet')}</span>
            </Link>
          </Button>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 pb-12">
        {info.isPending ? (
          <FullPageSpinner />
        ) : info.isError ? (
          <ErrorState onRetry={() => void info.refetch()} />
        ) : info.data === null ? (
          <ErrorState messageKey="booking.public.closed" />
        ) : (
          <BookingFlow slug={slug} info={info.data} />
        )}
      </main>
    </div>
  )
}

const NAME_MIN = 2
const PHONE_RE = /^\+?[0-9 ()-]{5,20}$/
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function BookingFlow({ slug, info }: { slug: string; info: PublicBookingInfo }) {
  const { t, i18n } = useTranslation()
  const [service, setService] = useState<PublicService | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [f, setF] = useState({ name: '', phone: '', email: '', car: '', note: '' })
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<'name' | 'phone' | 'email' | 'consent', string>>>({})
  const slots = usePublicSlots(slug, service?.id ?? null, date)
  const book = usePublicBook(slug)
  const ru = i18n.language === 'ru'

  // Working days from tomorrow… up to the limit (max 20 shown)
  const today = todayInTallinn()
  const days: string[] = []
  for (let i = 0; i <= info.days_ahead && days.length < 20; i++) {
    const d = addDays(today, i)
    if (weekdayOf(d) < 5) days.push(d)
  }
  const weekday = (d: string) =>
    new Intl.DateTimeFormat(ru ? 'ru-RU' : 'et-EE', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))

  if (book.data) {
    return (
      <Card className="border-t-4 border-t-primary text-center">
        <CardContent className="flex flex-col items-center gap-3 py-6">
          <CalendarCheckIcon className="size-12 text-emerald-600" />
          <h1 className="text-2xl font-medium">{t('booking.public.doneTitle')}</h1>
          <p className="text-lg">
            {book.data.service}
            <br />
            <span className="font-medium">
              {formatIsoDate(book.data.date)} {book.data.time}
            </span>
          </p>
          <p className="text-muted-foreground">{t('booking.public.doneText', { company: info.company.name })}</p>
          <p className="text-sm text-muted-foreground">{t('booking.public.ref', { ref: book.data.ref })}</p>
          <Button variant="outline" onClick={() => { book.reset(); setTime(null) }}>
            {t('booking.public.another')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (f.name.trim().length < NAME_MIN) next.name = 'validation.required'
    if (!PHONE_RE.test(f.phone.trim())) next.phone = 'validation.phone'
    if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) next.email = 'validation.email'
    if (!consent) next.consent = 'booking.public.consentRequired'
    setErrors(next)
    if (Object.keys(next).length > 0 || !service || !date || !time) return
    book.mutate({ serviceId: service.id, date, time, ...f, consent })
  }

  const code = book.error ? bookingErrorCode(book.error) : null
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="h-1 w-12 bg-primary" />
        <h1 className="text-2xl font-medium sm:text-3xl">{t('booking.public.title')}</h1>
        <p className="text-muted-foreground">{info.company.name}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {info.company.address && (
            <li className="flex items-center gap-1">
              <MapPinIcon className="size-4 text-primary" />
              {info.company.address}
            </li>
          )}
          {info.company.phone && (
            <li className="flex items-center gap-1">
              <PhoneIcon className="size-4 text-primary" />
              <a href={`tel:${info.company.phone.replace(/[^\d+]/g, '')}`} className="hover:underline">
                {info.company.phone}
              </a>
            </li>
          )}
          <li className="flex items-center gap-1">
            <ClockIcon className="size-4 text-primary" />
            {t('brand.hours')}
          </li>
        </ul>
      </div>

      <Step n={1} title={t('booking.public.stepService')}>
        {info.services.length === 0 ? (
          <p className="text-muted-foreground">{t('booking.public.noServices')}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {info.services.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={service?.id === s.id}
                onClick={() => { setService(s); setTime(null) }}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-md border bg-background p-3 text-left hover:border-primary',
                  service?.id === s.id && 'border-primary ring-2 ring-primary/30',
                )}
              >
                <span className="font-medium">{(ru && s.name_ru) || s.name}</span>
                <span className="text-sm text-muted-foreground">
                  {s.price_cents > 0 && (
                    <>
                      {s.price_is_from && `${t('booking.public.from')} `}
                      {formatMoney(s.price_cents, i18n.language)}
                      {' · '}
                    </>
                  )}
                  {t('booking.public.minutes', { count: s.duration_min })}
                </span>
              </button>
            ))}
          </div>
        )}
      </Step>

      {service && (
        <Step n={2} title={t('booking.public.stepTime')}>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => { setDate(d); setTime(null) }}
                className={cn(
                  'flex min-w-16 flex-col items-center rounded-md border bg-background px-2 py-2 text-sm hover:border-primary',
                  date === d && 'border-primary bg-primary text-primary-foreground hover:border-primary',
                )}
              >
                <span className="text-xs uppercase">{weekday(d)}</span>
                <span className="font-medium">{formatIsoDate(d).slice(0, 5)}</span>
              </button>
            ))}
          </div>
          {date &&
            (slots.isPending ? (
              <div className="flex justify-center p-4 text-muted-foreground">
                <Spinner className="size-5" />
              </div>
            ) : slots.isError ? (
              <ErrorState onRetry={() => void slots.refetch()} />
            ) : slots.data.length === 0 ? (
              <p className="text-muted-foreground">{t('booking.public.noSlots')}</p>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.data.map((s) => (
                  <Button key={s} type="button" variant={time === s ? 'default' : 'outline'} onClick={() => setTime(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            ))}
        </Step>
      )}

      {service && date && time && (
        <Step n={3} title={t('booking.public.stepContact')}>
          <form noValidate onSubmit={submit}>
            <FieldGroup>
              <p className="rounded-md bg-muted px-3 py-2 text-sm">
                {(ru && service.name_ru) || service.name} · <span className="font-medium">{formatIsoDate(date)} {time}</span>
              </p>
              {code && <FormAlert variant="error" messageKey={`booking.public.errors.${code}`} />}
              <TextField id="name" label={t('booking.public.name')} autoComplete="name" value={f.name} onChange={set('name')} errorKey={errors.name} maxLength={100} />
              <TextField id="phone" type="tel" label={t('booking.public.phone')} autoComplete="tel" placeholder="+372 5123 4567" value={f.phone} onChange={set('phone')} errorKey={errors.phone} />
              <TextField id="email" type="email" optional label={t('booking.public.email')} autoComplete="email" value={f.email} onChange={set('email')} errorKey={errors.email} hint={t('booking.public.emailHint')} />
              <TextField id="car" optional label={t('booking.public.car')} placeholder="Toyota Corolla, 123 ABC" value={f.car} onChange={set('car')} maxLength={100} />
              <TextareaField id="note" label={t('booking.public.note')} value={f.note} onChange={set('note')} maxLength={500} />
              <Field orientation="horizontal" data-invalid={!!errors.consent}>
                <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} />
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor="consent" className="font-normal">
                    {t('booking.public.consent', { company: info.company.name })}
                  </FieldLabel>
                  {errors.consent && <p className="text-sm text-destructive">{t('booking.public.consentRequired')}</p>}
                </div>
              </Field>
              <SubmitButton isPending={book.isPending}>{t('booking.public.submit')}</SubmitButton>
            </FieldGroup>
          </form>
        </Step>
      )}
    </>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground">{n}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  )
}
