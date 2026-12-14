import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextLink } from '@/components/text-link'
import { FieldGroup } from '@/components/ui/field'
import { signupSchema, type SignupValues } from '@/features/auth/schemas'
import { useSignUp } from '@/features/auth/use-auth-actions'
import { ClosedSignupNotice } from '@/features/staff/closed-signup'
import { PORTAL_SLUG } from '@/features/staff/portal-slug'
import { useSignupOpen } from '@/features/staff/use-staff'
import { errorToKey } from '@/lib/errors'

export function SignupPage() {
  const { t } = useTranslation()
  const signUp = useSignUp()
  const { register, handleSubmit, formState, getValues } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  })
  const { errors } = formState
  const signupOpen = useSignupOpen()

  // When email confirmation is on, there is no session yet: ask to check email.
  const needsEmailConfirmation = signUp.isSuccess && signUp.data === false

  // One workshop, no new companies: whoever wants to sign up is a customer.
  if (signupOpen.data === false && PORTAL_SLUG) return <Navigate to={`/c/${PORTAL_SLUG}/signup`} replace />

  return (
    <AuthLayout
      title={t('auth.signup.title')}
      description={t('auth.signup.subtitle')}
      footer={
        <p>
          {t('auth.signup.haveAccount')} <TextLink to="/login">{t('auth.signup.toLogin')}</TextLink>
        </p>
      }
    >
      {signupOpen.data === false ? (
        <ClosedSignupNotice to="signup" />
      ) : needsEmailConfirmation ? (
        <FormAlert
          variant="success"
          title={t('auth.signup.checkEmailTitle')}
          message={t('auth.signup.checkEmail', { email: getValues('email') })}
        />
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => signUp.mutate(v))}>
          <FieldGroup>
            {signUp.error && <FormAlert variant="error" messageKey={errorToKey(signUp.error)} />}
            <TextField
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              label={t('fields.email')}
              errorKey={errors.email?.message}
              {...register('email')}
            />
            <TextField
              id="password"
              type="password"
              autoComplete="new-password"
              label={t('fields.password')}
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
            <SubmitButton isPending={signUp.isPending}>{t('auth.signup.submit')}</SubmitButton>
          </FieldGroup>
        </form>
      )}
    </AuthLayout>
  )
}
