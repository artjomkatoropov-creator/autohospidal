import { BatteryChargingIcon, CalendarDaysIcon, ClipboardListIcon, LogOutIcon, TruckIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/features/auth/auth-context'
import { useUpdatePassword } from '@/features/auth/use-auth-actions'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { formatOrderNumber } from '@/features/orders/format'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { MyRatingCard } from '@/features/reviews/my-rating-card'
import { ShiftCard } from '@/features/shifts/shift-card'
import { ResultsCard } from '@/features/staff/results-card'
import { useMyDay, useSignOutEverywhere, useUpdateMyProfile } from '@/features/staff/use-my-cabinet'
import { SiteLinkButton } from '@/features/site/site-link'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'
import { todayInTallinn, toTallinn } from '@/lib/tallinn-time'

const PHONE_RE = /^\+?[0-9 ()-]{5,20}$/

/** /me — every staff member: my day, my results, my profile. */
export function MePage() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const { user } = useAuth()
  if (!profile || !user) return null
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('me.title')} subtitle={`${profile.full_name} · ${t(`roles.${profile.role as 'owner'}`)}`} />
      {/* on phones the header has no room for it */}
      <SiteLinkButton withLabel className="self-start sm:hidden" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4">
          <ShiftCard />
          <MyDay />
          <ResultsCard userId={user.id} />
          {profile.role === 'mechanic' && <MyRatingCard userId={user.id} />}
        </div>
        <div className="flex flex-col gap-4">
          <ProfileCard fullName={profile.full_name} phone={profile.phone} email={user.email ?? ''} />
          <PasswordCard />
          <SessionsCard />
        </div>
      </div>
    </div>
  )
}

function MyDay() {
  const { t } = useTranslation()
  const day = useMyDay()
  const today = todayInTallinn()
  return (
    <Card className="border-t-4 border-t-primary">
      <CardHeader>
        <CardTitle>{t('me.day.title')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 text-sm">
        {day.isError ? (
          <ErrorState onRetry={() => void day.refetch()} />
        ) : day.isPending ? (
          <div className="flex justify-center p-4 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : (
          <>
            <Section icon={CalendarDaysIcon} title={t('me.day.appointments')} empty={day.data.appointments.length === 0 ? t('me.day.noAppointments') : null}>
              {day.data.appointments.map((a) => {
                const s = toTallinn(a.starts_at)
                return (
                  <Link key={a.id} to={`/calendar/${a.id}`} className="flex items-center gap-3 rounded-md border px-3 py-3 hover:bg-muted/50">
                    <span className="w-20 shrink-0 font-medium sm:w-24">
                      {s.date === today ? t('me.day.today') : t('me.day.tomorrow')} {s.time}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{a.title}</span>
                      <span className="truncate text-muted-foreground">
                        {[a.customer?.name ?? a.contact_name, a.vehicle ? [a.vehicle.make, a.vehicle.model].filter(Boolean).join(' ') : a.car_text].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {a.vehicle && (
                      <span className="hidden sm:inline-flex">
                        <LicensePlate plate={a.vehicle.plate} />
                      </span>
                    )}
                  </Link>
                )
              })}
            </Section>
            <Section icon={ClipboardListIcon} title={t('me.day.orders')} empty={day.data.orders.length === 0 ? t('me.day.noOrders') : null}>
              {day.data.orders.map((o) => (
                <Link key={o.id} to={`/orders/${o.id}`} className="flex items-center gap-3 rounded-md border px-3 py-3 hover:bg-muted/50">
                  <span className="w-24 shrink-0 font-mono font-medium">{formatOrderNumber(o.number_year, o.number)}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{o.vehicle_label ?? o.customer?.name}</span>
                    {o.complaint && <span className="truncate text-muted-foreground">{o.complaint}</span>}
                  </span>
                  <OrderStatusBadge status={o.status} />
                </Link>
              ))}
            </Section>
            {day.data.roadside.length > 0 && (
              <Section icon={TruckIcon} title={t('me.day.roadside')} empty={null}>
                {day.data.roadside.map((r) => {
                  const Icon = r.kind === 'tow' ? TruckIcon : BatteryChargingIcon
                  return (
                    <Link key={r.id} to={`/roadside/${r.id}`} className="flex items-center gap-3 rounded-md border px-3 py-3 hover:bg-muted/50">
                      <Icon className="size-5 shrink-0 text-primary" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span>{t(`roadside.kinds.${r.kind as 'tow'}`)} · {t(`roadside.statuses.${r.status as 'new'}`)}</span>
                        <span className="truncate text-muted-foreground">{r.pickup_address ?? r.customer?.name ?? r.contact_name}</span>
                      </span>
                    </Link>
                  )
                })}
              </Section>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Section({ icon: Icon, title, empty, children }: { icon: typeof TruckIcon; title: string; empty: string | null; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 font-medium">
        <Icon className="size-4 text-primary" />
        {title}
      </h2>
      {empty ? <p className="text-muted-foreground">{empty}</p> : children}
    </section>
  )
}

function ProfileCard({ fullName, phone, email }: { fullName: string; phone: string | null; email: string }) {
  const { t } = useTranslation()
  const update = useUpdateMyProfile()
  const [name, setName] = useState(fullName)
  const [tel, setTel] = useState(phone ?? '')
  const [error, setError] = useState<TranslationKey | null>(null)
  const [saved, setSaved] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('staff.nameRequired')
    if (tel.trim() && !PHONE_RE.test(tel.trim())) return setError('validation.phone')
    setError(null)
    setSaved(false)
    update.mutate({ full_name: name.trim(), phone: tel.trim() || null }, { onSuccess: () => setSaved(true) })
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('me.profile.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <FieldGroup>
            {(error || update.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(update.error)} />}
            {saved && <p className="text-sm text-emerald-700">{t('booking.saved')}</p>}
            <TextField id="email" label={t('fields.email')} value={email} readOnly disabled hint={t('me.profile.emailHint')} />
            <TextField id="fullName" label={t('staff.fullName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            <TextField id="phone" type="tel" optional label={t('me.profile.phone')} placeholder="+372 5123 4567" value={tel} onChange={(e) => setTel(e.target.value)} />
            <SubmitButton isPending={update.isPending}>{t('common.save')}</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

function PasswordCard() {
  const { t } = useTranslation()
  const update = useUpdatePassword()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<TranslationKey | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return setError('validation.passwordLettersDigits')
    if (password !== confirm) return setError('validation.passwordMismatch')
    setError(null)
    update.mutate({ password, confirmPassword: confirm }, { onSuccess: () => { setPassword(''); setConfirm('') } })
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('me.password.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <FieldGroup>
            {(error || update.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(update.error)} />}
            {update.isSuccess && <p className="text-sm text-emerald-700">{t('me.password.changed')}</p>}
            <TextField id="newPassword" type="password" autoComplete="new-password" label={t('fields.newPassword')} hint={t('fields.passwordHint')} value={password} onChange={(e) => setPassword(e.target.value)} />
            <TextField id="confirmNewPassword" type="password" autoComplete="new-password" label={t('fields.confirmPassword')} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <SubmitButton isPending={update.isPending}>{t('me.password.submit')}</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

function SessionsCard() {
  const { t } = useTranslation()
  const signOut = useSignOutEverywhere()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('me.sessions.title')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <p className="text-muted-foreground">{t('me.sessions.hint')}</p>
        {signOut.error && <FormAlert variant="error" messageKey={errorToKey(signOut.error)} />}
        <ConfirmButton
          title={t('me.sessions.confirmTitle')}
          description={t('me.sessions.confirmText')}
          confirmLabel={t('me.sessions.button')}
          disabled={signOut.isPending}
          onConfirm={() => signOut.mutate()}
          className="self-start"
        >
          <LogOutIcon />
          {t('me.sessions.button')}
        </ConfirmButton>
      </CardContent>
    </Card>
  )
}
