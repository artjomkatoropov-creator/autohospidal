import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextLink } from '@/components/text-link'
import { FieldGroup } from '@/components/ui/field'
import { PORTAL_SLUG } from '@/features/staff/portal-slug'
import { useSignupOpen } from '@/features/staff/use-staff'
import { loginSchema, type LoginValues } from '@/features/auth/schemas'
import { useSignIn } from '@/features/auth/use-auth-actions'
import { errorToKey } from '@/lib/errors'

export function LoginPage() {
  const { t } = useTranslation()
  const signIn = useSignIn()
  const { register, handleSubmit, formState } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const { errors } = formState
  const signupOpen = useSignupOpen()

  return (
    <AuthLayout
      title={t('auth.login.title')}
      description={t('auth.login.subtitle')}
      footer={
        signupOpen.data !== false ? (
          <p>
            {t('auth.login.noAccount')} <TextLink to="/signup">{t('auth.login.toSignup')}</TextLink>
          </p>
        ) : (
          PORTAL_SLUG && (
            <p>
              {t('staff.areYouCustomer')} <TextLink to={`/c/${PORTAL_SLUG}/login`}>{t('staff.toCustomerCabinet')}</TextLink>
              {' · '}
              <TextLink to={`/book/${PORTAL_SLUG}`}>{t('portal.guest.button')}</TextLink>
            </p>
          )
        )
      }
    >
      {/* After success the route guard redirects automatically. */}
      <form noValidate onSubmit={handleSubmit((v) => signIn.mutate(v))}>
        <FieldGroup>
          {signIn.error && <FormAlert variant="error" messageKey={errorToKey(signIn.error)} />}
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
            autoComplete="current-password"
            label={t('fields.password')}
            errorKey={errors.password?.message}
            {...register('password')}
          />
          <SubmitButton isPending={signIn.isPending}>{t('auth.login.submit')}</SubmitButton>
          <TextLink to="/forgot-password" className="self-center text-sm font-normal text-muted-foreground">
            {t('auth.login.forgot')}
          </TextLink>
        </FieldGroup>
      </form>
    </AuthLayout>
  )
}
