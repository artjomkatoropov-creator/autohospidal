import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/features/auth/auth-context'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { useAcceptInvitation, useInvitationInfo, type InvitationInfo } from '@/features/staff/use-staff'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'
import { supabase } from '@/lib/supabase'

/** /invite/:token — invited staff member creates a password (or logs in) and joins. */
export function InvitePage() {
  const { t } = useTranslation()
  const { token = '' } = useParams()
  const info = useInvitationInfo(token)
  const { isLoading } = useAuth()

  if (info.isPending || isLoading) return <FullPageSpinner />
  if (info.isError || !info.data) {
    return (
      <AuthLayout title={t('staff.invite.title')}>
        <FormAlert variant="error" messageKey={info.isError ? 'errors.loadFailed' : 'staff.invite.invalid'} />
      </AuthLayout>
    )
  }
  const i = info.data
  return (
    <AuthLayout
      title={t('staff.invite.title')}
      description={t('staff.invite.subtitle', { company: i.company, role: t(`roles.${i.role}`) })}
    >
      {i.status !== 'valid' ? <FormAlert variant="error" messageKey={`staff.invite.${i.status}`} /> : <Join token={token} info={i} />}
    </AuthLayout>
  )
}

function Join({ token, info }: { token: string; info: InvitationInfo }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const accept = useAcceptInvitation()
  const signOut = useSignOut()
  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [knownEmail, setKnownEmail] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<TranslationKey | null>(null)
  const [pending, setPending] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const join = () => accept.mutate(token, { onSuccess: () => void navigate('/', { replace: true }) })

  if (user) {
    if ((user.email ?? '').toLowerCase() !== info.email.toLowerCase()) {
      return (
        <div className="flex flex-col gap-3">
          <FormAlert variant="error" messageKey="staff.invite.otherAccount" />
          <p className="text-sm text-muted-foreground">{t('staff.invite.loggedInAs', { email: user.email ?? '' })}</p>
          <Button variant="outline" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('nav.logout')}
          </Button>
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-3">
        {accept.error && <FormAlert variant="error" messageKey={errorToKey(accept.error, 'staff.invite.alreadyMember')} />}
        <p>{t('staff.invite.hello', { name: info.full_name })}</p>
        <SubmitButton isPending={accept.isPending} onClick={join} type="button">
          {t('staff.invite.join', { company: info.company })}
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
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) return setError('validation.passwordLettersDigits')
      if (password !== confirm) return setError('validation.passwordMismatch')
    }
    setError(null)
    setPending(true)
    const res =
      mode === 'signup'
        ? await supabase.auth.signUp({ email: info.email, password, options: { emailRedirectTo: window.location.href } })
        : await supabase.auth.signInWithPassword({ email: info.email, password })
    setPending(false)
    if (res.error) {
      // The email already has a login (e.g. an old customer account): switch to "log in" right away.
      if (mode === 'signup' && errorToKey(res.error) === 'errors.userExists') {
        setMode('login')
        setPassword('')
        setConfirm('')
        setKnownEmail(true)
        return
      }
      return setError(errorToKey(res.error))
    }
    if (!res.data.session) return setCheckEmail(true)
    join()
  }

  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <FieldGroup>
        <p>{t('staff.invite.hello', { name: info.full_name })}</p>
        {knownEmail && mode === 'login' && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{t('staff.invite.knownEmail')}</p>
        )}
        {(error || accept.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(accept.error, 'staff.invite.alreadyMember')} />}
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
          <TextField id="confirmPassword" type="password" autoComplete="new-password" label={t('fields.confirmPassword')} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        )}
        <SubmitButton isPending={pending || accept.isPending}>
          {t(mode === 'signup' ? 'staff.invite.createAndJoin' : 'staff.invite.loginAndJoin')}
        </SubmitButton>
        {mode === 'login' && (
          <Link to="/forgot-password" className="text-center text-sm text-muted-foreground hover:underline">
            {t('auth.login.forgot')}
          </Link>
        )}
        <Button type="button" variant="link" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(null) }}>
          {t(mode === 'signup' ? 'staff.invite.haveAccount' : 'staff.invite.noAccount')}
        </Button>
      </FieldGroup>
    </form>
  )
}
