import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextLink } from '@/components/text-link'
import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/features/auth/auth-context'
import { resetPasswordSchema, type ResetPasswordValues } from '@/features/auth/schemas'
import { useUpdatePassword } from '@/features/auth/use-auth-actions'
import { errorToKey } from '@/lib/errors'

/** Opened from the "reset password" email link, which logs the user in. */
export function ResetPasswordPage() {
  const { t } = useTranslation()
  const { session, isLoading } = useAuth()
  const updatePassword = useUpdatePassword()
  const { register, handleSubmit, formState } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })
  const { errors } = formState

  if (isLoading) return <FullPageSpinner />
  if (updatePassword.isSuccess) return <Navigate to="/" replace />

  return (
    <AuthLayout title={t('auth.reset.title')} description={t('auth.reset.subtitle')}>
      {!session ? (
        <FieldGroup>
          <FormAlert variant="error" messageKey="auth.reset.invalidLink" />
          <TextLink to="/forgot-password" className="self-center text-sm">
            {t('auth.reset.requestNew')}
          </TextLink>
        </FieldGroup>
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => updatePassword.mutate(v))}>
          <FieldGroup>
            {updatePassword.error && (
              <FormAlert variant="error" messageKey={errorToKey(updatePassword.error)} />
            )}
            <TextField
              id="password"
              type="password"
              autoComplete="new-password"
              label={t('fields.newPassword')}
              hint={t('fields.passwordHint')}
              errorKey={errors.password?.message}
              {...register('password')}
            />
            <TextField
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              label={t('fields.confirmPassword')}
              errorKey={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <SubmitButton isPending={updatePassword.isPending}>{t('auth.reset.submit')}</SubmitButton>
          </FieldGroup>
        </form>
      )}
    </AuthLayout>
  )
}
