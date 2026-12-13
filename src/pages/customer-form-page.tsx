import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { CheckboxField } from '@/components/checkbox-field'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { useIsManager } from '@/features/company/use-role'
import { CUSTOMER_KINDS, CUSTOMER_LANGUAGES } from '@/features/customers/constants'
import {
  customerSchema,
  EMPTY_CUSTOMER,
  toCustomerFormValues,
  type Customer,
  type CustomerValues,
} from '@/features/customers/schemas'
import { useCustomer, useSaveCustomer } from '@/features/customers/use-customers'
import { errorToKey } from '@/lib/errors'

/** /customers/new and /customers/:id/edit (owner/admin). */
export function CustomerFormPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const customer = useCustomer(id)

  if (!isManager) return <Navigate to={id ? `/customers/${id}` : '/customers'} replace />
  if (!id) return <CustomerForm />
  if (customer.isPending) return <FullPageSpinner />
  if (customer.isError) return <ErrorState onRetry={() => void customer.refetch()} />
  if (!customer.data) return <ErrorState messageKey="errors.notFound" />
  return <CustomerForm key={customer.data.id} customer={customer.data} />
}

function CustomerForm({ customer }: { customer?: Customer }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const save = useSaveCustomer(customer?.id)
  const { register, handleSubmit, control, formState } = useForm<CustomerValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: customer ? toCustomerFormValues(customer) : EMPTY_CUSTOMER,
  })
  const { errors } = formState
  const kind = useWatch({ control, name: 'kind' })
  const backTo = customer ? `/customers/${customer.id}` : '/customers'

  const onSubmit = handleSubmit((values) =>
    save.mutate(values, { onSuccess: (id) => void navigate(`/customers/${id}`, { replace: true }) }),
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to={backTo} />
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-xl">
            {customer ? t('customers.editTitle') : t('customers.newTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={onSubmit}>
            <FieldGroup>
              {save.error && <FormAlert variant="error" messageKey={errorToKey(save.error)} />}

              <SelectField
                id="kind"
                label={t('customers.fields.kind')}
                options={CUSTOMER_KINDS.map((k) => ({ value: k, label: t(`customers.kinds.${k}`) }))}
                {...register('kind')}
              />
              <TextField
                id="name"
                label={kind === 'company' ? t('customers.fields.companyName') : t('customers.fields.name')}
                autoComplete="off"
                errorKey={errors.name?.message}
                {...register('name')}
              />
              {kind === 'company' && (
                <TextField
                  id="regCode"
                  optional
                  inputMode="numeric"
                  label={t('customers.fields.regCode')}
                  errorKey={errors.regCode?.message}
                  {...register('regCode')}
                />
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="phone"
                  type="tel"
                  optional
                  placeholder="+372 5123 4567"
                  label={t('customers.fields.phone')}
                  errorKey={errors.phone?.message}
                  {...register('phone')}
                />
                <TextField
                  id="email"
                  type="email"
                  optional
                  label={t('customers.fields.email')}
                  errorKey={errors.email?.message}
                  {...register('email')}
                />
              </div>
              <SelectField
                id="language"
                label={t('customers.fields.language')}
                options={CUSTOMER_LANGUAGES.map((l) => ({ value: l, label: t(`customers.languages.${l}`) }))}
                {...register('language')}
              />
              <p className="-mt-4 text-sm text-muted-foreground">{t('customers.fields.languageHint')}</p>
              <CheckboxField
                control={control}
                name="marketingConsent"
                label={t('customers.fields.consent')}
                hint={t('customers.fields.consentHint')}
              />
              <TextareaField
                id="notes"
                label={t('customers.fields.notes')}
                errorKey={errors.notes?.message}
                {...register('notes')}
              />

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link to={backTo}>{t('common.cancel')}</Link>
                </Button>
                <SubmitButton isPending={save.isPending} className="sm:w-auto">
                  {t('common.save')}
                </SubmitButton>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
