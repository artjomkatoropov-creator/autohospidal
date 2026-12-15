import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextLink } from '@/components/text-link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/features/auth/auth-context'
import { ConsentBoxes } from '@/features/portal/consent-boxes'
import { GuestBookingCard } from '@/features/portal/guest-booking-card'
import { PortalLayout } from '@/features/portal/portal-layout'
import { clearSignupPrefill, readSignupPrefill } from '@/features/portal/prefill'
import { validPassword } from '@/features/portal/validation'
import { portalLanguage, registerErrorKey, usePortalInfo, useRegisterCustomer } from '@/features/portal/use-portal'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'
import { supabase } from '@/lib/supabase'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PHONE_RE = /^\+?[0-9 ()-]{5,20}$/


/** /c/:slug/login */
export function PortalLoginPage() {
  const { t } = useTranslation()
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const info = usePortalInfo(slug)
  const { session, isLoading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<TranslationKey | null>(null)
  const [pending, setPending] = useState(false)

  if (isLoading || info.isPending) return <FullPageSpinner />
  if (session) return <Navigate to={`/c/${slug}/me`} replace />
  if (info.isError) return <ErrorState onRetry={() => void info.refetch()} />
  if (!info.data) return <PortalLayout slug={slug}><ErrorState messageKey="portal.notFound" /></PortalLayout>

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(email.trim()) || !password) return setError('portal.fillLogin')
    setError(null)
    setPending(true)
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setPending(false)
    if (err) return setError(errorToKey(err))
    void navigate(`/c/${slug}/me`, { replace: true })
  }

  return (
    <PortalLayout slug={slug} info={info.data}>
      <Card className="mx-auto w-full max-w-md border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-2xl">{t('portal.login.title')}</CardTitle>
          <CardDescription>{t('portal.login.subtitle', { company: info.data.company.name })}</CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={(e) => void submit(e)}>
            <FieldGroup>
              {error && <FormAlert variant="error" messageKey={error} />}
              <TextField id="email" type="email" autoComplete="email" label={t('fields.email')} value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField id="password" type="password" autoComplete="current-password" label={t('fields.password')} value={password} onChange={(e) => setPassword(e.target.value)} />
              <SubmitButton isPending={pending}>{t('portal.login.submit')}</SubmitButton>
              <TextLink to="/forgot-password" className="self-center text-sm font-normal text-muted-foreground">
                {t('auth.login.forgot')}
              </TextLink>
              {info.data.accounts_enabled && (
                <p className="text-center text-sm">
                  {t('portal.login.noAccount')} <TextLink to={`/c/${slug}/signup`}>{t('portal.login.toSignup')}</TextLink>
                </p>
              )}
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      {info.data.guest_booking && <GuestBookingCard slug={slug} />}
    </PortalLayout>
  )
}

/** /c/:slug/signup */
export function PortalSignupPage() {
  const { t, i18n } = useTranslation()
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const info = usePortalInfo(slug)
  const { session, isLoading } = useAuth()
  const register = useRegisterCustomer(slug)
  const [f, setF] = useState(() => ({ name: '', phone: '', email: '', ...readSignupPrefill(slug), password: '', confirm: '' }))
  const [consent, setConsent] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [error, setError] = useState<TranslationKey | null>(null)
  const [pending, setPending] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  if (isLoading || info.isPending) return <FullPageSpinner />
  // Logged in (e.g. right after sign-up with confirmation off): the cabinet page finishes the job.
  if (session && !pending && !register.isPending) return <Navigate to={`/c/${slug}/me`} replace />
  if (info.isError) return <ErrorState onRetry={() => void info.refetch()} />
  if (!info.data) return <PortalLayout slug={slug}><ErrorState messageKey="portal.notFound" /></PortalLayout>

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (f.name.trim().length < 2) return setError('portal.nameRequired')
    if (f.phone.trim() && !PHONE_RE.test(f.phone.trim())) return setError('validation.phone')
    if (!EMAIL_RE.test(f.email.trim())) return setError('validation.email')
    if (!validPassword(f.password)) return setError('validation.passwordLettersDigits')
    if (f.password !== f.confirm) return setError('validation.passwordMismatch')
    if (!consent) return setError('portal.consentRequired')
    setError(null)
    setPending(true)
    // Name and phone wait in this browser until the email is confirmed (no personal data in the URL).
    clearSignupPrefill(slug)
    sessionStorage.setItem(`portal-signup:${slug}`, JSON.stringify({ name: f.name.trim(), phone: f.phone.trim(), marketing }))
    const { data, error: err } = await supabase.auth.signUp({
      email: f.email.trim(),
      password: f.password,
      options: { emailRedirectTo: `${window.location.origin}/c/${slug}/me` },
    })
    if (err) {
      setPending(false)
      return setError(errorToKey(err))
    }
    if (!data.session) {
      setPending(false)
      return setCheckEmail(true)
    }
    register.mutate(
      { name: f.name.trim(), phone: f.phone.trim(), marketing, language: portalLanguage(i18n.language) },
      {
        onSettled: () => setPending(false),
        onSuccess: () => {
          sessionStorage.removeItem(`portal-signup:${slug}`)
          void navigate(`/c/${slug}/me`, { replace: true })
        },
      },
    )
  }

  return (
    <PortalLayout slug={slug} info={info.data}>
      <Card className="mx-auto w-full max-w-md border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-2xl">{t('portal.signup.title')}</CardTitle>
          <CardDescription>{t('portal.signup.subtitle', { company: info.data.company.name })}</CardDescription>
        </CardHeader>
        <CardContent>
          {!info.data.accounts_enabled ? (
            <FormAlert variant="error" messageKey="portal.errors.closed" />
          ) : checkEmail ? (
            <FormAlert variant="success" title={t('auth.signup.checkEmailTitle')} message={t('auth.signup.checkEmail', { email: f.email })} />
          ) : (
            <form noValidate onSubmit={(e) => void submit(e)}>
              <FieldGroup>
                <ul className="list-inside list-disc text-sm text-muted-foreground">
                  <li>{t('portal.signup.benefit1')}</li>
                  <li>{t('portal.signup.benefit2')}</li>
                  <li>{t('portal.signup.benefit3')}</li>
                </ul>
                {(error || register.error) && (
                  <FormAlert variant="error" messageKey={error ?? registerErrorKey(register.error) ?? errorToKey(register.error)} />
                )}
                <TextField id="name" autoComplete="name" label={t('booking.public.name')} value={f.name} onChange={set('name')} maxLength={100} />
                <TextField id="phone" type="tel" optional autoComplete="tel" label={t('booking.public.phone')} placeholder="+372 5123 4567" value={f.phone} onChange={set('phone')} />
                <TextField id="email" type="email" autoComplete="email" label={t('fields.email')} value={f.email} onChange={set('email')} />
                <TextField id="password" type="password" autoComplete="new-password" label={t('fields.password')} hint={t('fields.passwordHint')} value={f.password} onChange={set('password')} />
                <TextField id="confirm" type="password" autoComplete="new-password" label={t('fields.confirmPassword')} value={f.confirm} onChange={set('confirm')} />
                <ConsentBoxes company={info.data.company.name} consent={consent} setConsent={setConsent} marketing={marketing} setMarketing={setMarketing} />
                <SubmitButton isPending={pending || register.isPending}>{t('portal.signup.submit')}</SubmitButton>
                <p className="text-center text-sm">
                  {t('portal.signup.haveAccount')} <TextLink to={`/c/${slug}/login`}>{t('portal.signup.toLogin')}</TextLink>
                </p>
              </FieldGroup>
            </form>
          )}
        </CardContent>
      </Card>
      {info.data.guest_booking && <GuestBookingCard slug={slug} />}
    </PortalLayout>
  )
}
