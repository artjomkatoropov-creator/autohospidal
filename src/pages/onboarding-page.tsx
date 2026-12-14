import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { useSignOut } from '@/features/auth/use-auth-actions'
import {
  onboardingSchema,
  type OnboardingInput,
  type OnboardingValues,
} from '@/features/company/schemas'
import { useCreateCompany } from '@/features/company/use-create-company'
import { ClosedSignupNotice } from '@/features/staff/closed-signup'
import { useSignupOpen } from '@/features/staff/use-staff'
import { errorToKey } from '@/lib/errors'

export function OnboardingPage() {
  const { t } = useTranslation()
  const createCompany = useCreateCompany()
  const signOut = useSignOut()
  const { register, handleSubmit, formState } = useForm<OnboardingInput, unknown, OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      companyName: '',
      fullName: '',
      regCode: '',
      vatNumber: '',
      phone: '',
      email: '',
      address: '',
    },
  })
  const { errors } = formState
  const signupOpen = useSignupOpen()

  return (
    <AuthLayout
      title={signupOpen.data === false ? t('staff.closedTitle') : t('onboarding.title')}
      description={signupOpen.data === false ? undefined : t('onboarding.subtitle')}
      footer={
        <Button variant="ghost" size="sm" onClick={() => signOut.mutate()}>
          {t('nav.logout')}
        </Button>
      }
    >
      {signupOpen.data === false ? (
        <ClosedSignupNotice to="cabinet" />
      ) : (
      /* After success the profile reloads and the route guard opens the app. */
      <form noValidate onSubmit={handleSubmit((v) => createCompany.mutate(v))}>
        <FieldGroup>
          {createCompany.error && (
            <FormAlert variant="error" messageKey={errorToKey(createCompany.error)} />
          )}
          <TextField
            id="companyName"
            autoComplete="organization"
            label={t('onboarding.companyName')}
            errorKey={errors.companyName?.message}
            {...register('companyName')}
          />
          <TextField
            id="fullName"
            autoComplete="name"
            label={t('onboarding.fullName')}
            errorKey={errors.fullName?.message}
            {...register('fullName')}
          />

          <FieldSet>
            <FieldLegend variant="label">{t('onboarding.detailsLegend')}</FieldLegend>
            <FieldGroup>
              <TextField
                id="regCode"
                inputMode="numeric"
                optional
                label={t('onboarding.regCode')}
                placeholder="12345678"
                errorKey={errors.regCode?.message}
                {...register('regCode')}
              />
              <TextField
                id="vatNumber"
                optional
                label={t('onboarding.vatNumber')}
                placeholder="EE123456789"
                errorKey={errors.vatNumber?.message}
                {...register('vatNumber')}
              />
              <TextField
                id="phone"
                type="tel"
                autoComplete="tel"
                optional
                label={t('onboarding.phone')}
                placeholder="+372 5123 4567"
                errorKey={errors.phone?.message}
                {...register('phone')}
              />
              <TextField
                id="companyEmail"
                type="email"
                inputMode="email"
                optional
                label={t('onboarding.companyEmail')}
                errorKey={errors.email?.message}
                {...register('email')}
              />
              <TextField
                id="address"
                autoComplete="street-address"
                optional
                label={t('onboarding.address')}
                errorKey={errors.address?.message}
                {...register('address')}
              />
            </FieldGroup>
          </FieldSet>

          <SubmitButton isPending={createCompany.isPending}>{t('onboarding.submit')}</SubmitButton>
        </FieldGroup>
      </form>
      )}
    </AuthLayout>
  )
}
