import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ConfirmButton } from '@/components/confirm-button'
import { FormAlert } from '@/components/form-alert'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { useUpdatePassword } from '@/features/auth/use-auth-actions'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

import { cabinetErrorKey, useDeleteMyAccount, useUpdateMyCustomerProfile } from './use-cabinet'
import type { CustomerAccount } from './use-portal'
import { validPassword } from './validation'

export function CabinetProfile({ account }: { account: CustomerAccount }) {
  return (
    <>
      <ProfileForm account={account} />
      <PasswordForm />
      <DeleteAccount slug={account.slug} />
    </>
  )
}

function ProfileForm({ account }: { account: CustomerAccount }) {
  const { t, i18n } = useTranslation()
  const update = useUpdateMyCustomerProfile()
  const [name, setName] = useState(account.name)
  const [phone, setPhone] = useState(account.phone ?? '')
  const [language, setLanguage] = useState(account.language)
  const [marketing, setMarketing] = useState(account.marketing_consent)
  const [error, setError] = useState<TranslationKey | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) return setError('portal.nameRequired')
    if (phone.trim() && !/^\+?[0-9 ()-]{5,20}$/.test(phone.trim())) return setError('validation.phone')
    setError(null)
    update.mutate(
      { name: name.trim(), phone: phone.trim(), language, marketing },
      { onSuccess: () => { if (language !== 'en') void i18n.changeLanguage(language) } },
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('portal.myData')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <FieldGroup>
            {(error || update.error) && <FormAlert variant="error" messageKey={error ?? cabinetErrorKey(update.error) ?? errorToKey(update.error)} />}
            {update.isSuccess && <p className="text-sm text-emerald-700">{t('booking.saved')}</p>}
            <TextField id="email" label={t('fields.email')} value={account.email ?? ''} readOnly disabled />
            <TextField id="name" label={t('booking.public.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            <TextField id="phone" type="tel" optional label={t('booking.public.phone')} placeholder="+372 5123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <SelectField
              id="language"
              label={t('portal.profile.language')}
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'et' | 'ru' | 'en')}
              options={[
                { value: 'et', label: 'Eesti' },
                { value: 'ru', label: 'Русский' },
                { value: 'en', label: 'English' },
              ]}
            />
            <p className="-mt-3 text-sm text-muted-foreground">{t('portal.profile.languageHint')}</p>
            <Field orientation="horizontal">
              <Checkbox id="marketing" checked={marketing} onCheckedChange={(v) => setMarketing(v === true)} />
              <FieldLabel htmlFor="marketing" className="font-normal">
                {t('portal.signup.marketing')}
              </FieldLabel>
            </Field>
            <SubmitButton isPending={update.isPending}>{t('common.save')}</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}

function PasswordForm() {
  const { t } = useTranslation()
  const update = useUpdatePassword()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<TranslationKey | null>(null)
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!validPassword(password)) return setError('validation.passwordLettersDigits')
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

function DeleteAccount({ slug }: { slug: string | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const remove = useDeleteMyAccount()
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle>{t('portal.profile.deleteTitle')}</CardTitle>
        <CardDescription>{t('portal.profile.deleteText')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {remove.error && <FormAlert variant="error" messageKey={cabinetErrorKey(remove.error) ?? errorToKey(remove.error)} />}
        <ConfirmButton
          title={t('portal.profile.deleteConfirmTitle')}
          description={t('portal.profile.deleteConfirmText')}
          confirmLabel={t('portal.profile.deleteButton')}
          disabled={remove.isPending}
          onConfirm={() => remove.mutate(undefined, { onSuccess: () => void navigate(slug ? `/c/${slug}/login` : '/login', { replace: true }) })}
          className="self-start"
        >
          {t('portal.profile.deleteButton')}
        </ConfirmButton>
      </CardContent>
    </Card>
  )
}
