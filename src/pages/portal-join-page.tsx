import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { useAuth } from '@/features/auth/auth-context'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { PortalLayout } from '@/features/portal/portal-layout'
import { joinErrorKey, useAcceptCustomerInvitation, useCustomerInvitationInfo, type CustomerInvitationInfo } from '@/features/portal/use-join'
import { usePortalInfo } from '@/features/portal/use-portal'
import { validPassword } from '@/features/portal/validation'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'
import { supabase } from '@/lib/supabase'

/** /c/:slug/join/:token — an existing customer, invited by the workshop, gets a cabinet with their history. */
export function PortalJoinPage() {
  const { t } = useTranslation()
  const { slug = '', token = '' } = useParams()
  const info = useCustomerInvitationInfo(token)
  const portal = usePortalInfo(slug)
  const { isLoading } = useAuth()

  let content: React.ReactNode
  if (info.isPending || portal.isPending || isLoading) content = <FullPageSpinner />
  else if (info.isError) content = <ErrorState onRetry={() => void info.refetch()} />
  else if (!info.data || info.data.slug !== slug) content = <FormAlert variant="error" messageKey="portal.join.invalid" />
  else if (info.data.status !== 'valid') content = <FormAlert variant="error" messageKey={`portal.join.${info.data.status}`} />
  else content = <Join slug={slug} token={token} info={info.data} />

  return (
    <PortalLayout slug={slug} info={portal.data}>
      <Card className="mx-auto w-full max-w-md border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-xl">{t('portal.join.title')}</CardTitle>
          {info.data && <CardDescription>{t('portal.join.subtitle', { company: info.data.company })}</CardDescription>}
        </CardHeader>
        <CardContent>{content}</CardContent>
      </Card>
    </PortalLayout>
  )
}

function Join({ slug, token, info }: { slug: string; token: string; info: CustomerInvitationInfo }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const accept = useAcceptCustomerInvitation()
  const signOut = useSignOut()
  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<TranslationKey | null>(null)
  const [pending, setPending] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const join = () => accept.mutate(token, { onSuccess: () => void navigate(`/c/${slug}/me`, { replace: true }) })
  const acceptError = accept.error ? (joinErrorKey(accept.error) ?? errorToKey(accept.error)) : null

  if (user && !pending) {
    if ((user.email ?? '').toLowerCase() !== info.email.toLowerCase()) {
      return (
        <div className="flex flex-col gap-3">
          <FormAlert variant="error" messageKey="portal.join.otherAccount" />
          <p className="text-sm text-muted-foreground">{t('staff.invite.loggedInAs', { email: user.email ?? '' })}</p>
          <Button variant="outline" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('nav.logout')}
          </Button>
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-3">
        {acceptError && <FormAlert variant="error" messageKey={acceptError} />}
        <p>{t('portal.join.ready')}</p>
        <SubmitButton isPending={accept.isPending} onClick={join} type="button">
          {t('portal.join.open')}
        </SubmitButton>
      </div>
    )
  }

  if (checkEmail) {
    return <FormAlert variant="success" title={t('auth.signup.checkEmailTitle')} message={t('staff.invite.checkEmail', { email: info.email })} />
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'signup') {
      if (!validPassword(password)) return setError('validation.passwordLettersDigits')
      if (password !== confirm) return setError('validation.passwordMismatch')
      if (!consent) return setError('portal.consentRequired')
    }
    setError(null)
    setPending(true)
    const res =
      mode === 'signup'
        ? await supabase.auth.signUp({ email: info.email, password, options: { emailRedirectTo: window.location.href } })
        : await supabase.auth.signInWithPassword({ email: info.email, password })
    if (res.error) {
      setPending(false)
      return setError(errorToKey(res.error))
    }
    if (!res.data.session) {
      setPending(false)
      return setCheckEmail(true)
    }
    accept.mutate(token, {
      onSuccess: () => void navigate(`/c/${slug}/me`, { replace: true }),
      onSettled: () => setPending(false),
    })
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <FieldGroup>
        <p className="text-sm text-muted-foreground">{t('portal.join.hint')}</p>
        {(error || acceptError) && <FormAlert variant="error" messageKey={error ?? acceptError!} />}
        <TextField id="email" type="email" label={t('fields.email')} value={info.email} readOnly disabled />
        <TextField
          id="password"
          type="password"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          label={t(mode === 'signup' ? 'staff.invite.newPassword' : 'fields.password')}
          hint={mode === 'signup' ? t('fields.passwordHint') : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {mode === 'signup' && (
          <>
            <TextField id="confirm" type="password" autoComplete="new-password" label={t('fields.confirmPassword')} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <Field orientation="horizontal">
              <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} />
              <FieldLabel htmlFor="consent" className="font-normal">
                {t('portal.signup.consent', { company: info.company })}
              </FieldLabel>
            </Field>
          </>
        )}
        <SubmitButton isPending={pending || accept.isPending}>
          {t(mode === 'signup' ? 'portal.join.createAndOpen' : 'portal.join.loginAndOpen')}
        </SubmitButton>
        <Button type="button" variant="link" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(null) }}>
          {t(mode === 'signup' ? 'staff.invite.haveAccount' : 'staff.invite.noAccount')}
        </Button>
      </FieldGroup>
    </form>
  )
}
