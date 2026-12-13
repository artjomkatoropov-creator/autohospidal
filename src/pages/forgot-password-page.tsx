import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextLink } from '@/components/text-link'
import { FieldGroup } from '@/components/ui/field'
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/auth/schemas'
import { useRequestPasswordReset } from '@/features/auth/use-auth-actions'
import { errorToKey } from '@/lib/errors'

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const requestReset = useRequestPasswordReset()
  const { register, handleSubmit, formState, getValues } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  return (
    <AuthLayout
      title={t('auth.forgot.title')}
      description={t('auth.forgot.subtitle')}
      footer={<TextLink to="/login">{t('auth.forgot.backToLogin')}</TextLink>}
    >
      {requestReset.isSuccess ? (
        // Same message whether or not the account exists: don't reveal who is registered.
        <FormAlert
          variant="success"
          title={t('auth.forgot.sentTitle')}
          message={t('auth.forgot.sent', { email: getValues('email') })}
        />
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => requestReset.mutate(v))}>
          <FieldGroup>
            {requestReset.error && (
              <FormAlert variant="error" messageKey={errorToKey(requestReset.error)} />
            )}
            <TextField
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              label={t('fields.email')}
              errorKey={formState.errors.email?.message}
              {...register('email')}
            />
            <SubmitButton isPending={requestReset.isPending}>{t('auth.forgot.submit')}</SubmitButton>
          </FieldGroup>
        </form>
      )}
    </AuthLayout>
  )
}
