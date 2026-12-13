import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { CheckboxField } from '@/components/checkbox-field'
import { FormAlert } from '@/components/form-alert'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { useIsManager } from '@/features/company/use-role'
import { formatPlate } from '@/features/customers/plate'
import { CustomerPicker } from '@/features/customers/customer-picker'
import { useCustomer } from '@/features/customers/use-customers'
import { newOrderSchema, type NewOrderValues } from '@/features/orders/schemas'
import { useCreateOrder, useStaff } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

/** /orders/new?customer=…&vehicle=… — receive a car into the workshop. */
export function OrderNewPage() {
  const isManager = useIsManager()
  if (!isManager) return <Navigate to="/orders" replace />
  return <OrderNewForm />
}

function OrderNewForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const create = useCreateOrder()
  const staff = useStaff()

  const { register, handleSubmit, control, setValue, formState } = useForm<NewOrderValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: {
      customerId: params.get('customer') ?? '',
      vehicleId: params.get('vehicle') ?? '',
      assignedTo: '',
      mileage: '',
      complaint: '',
      returnOldParts: false,
    },
  })
  const { errors } = formState
  const customerId = useWatch({ control, name: 'customerId' })
  const customer = useCustomer(customerId || undefined)
  const vehicles = customer.data?.vehicles
  const onlyVehicleId = vehicles?.length === 1 ? vehicles[0].id : null

  // Pick the only car automatically.
  useEffect(() => {
    if (onlyVehicleId && !params.get('vehicle')) setValue('vehicleId', onlyVehicleId)
  }, [onlyVehicleId, params, setValue])

  const onSubmit = handleSubmit((values) =>
    create.mutate(values, { onSuccess: (id) => void navigate(`/orders/${id}`, { replace: true }) }),
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/orders" />
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-xl">{t('orders.newTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={onSubmit}>
            <FieldGroup>
              {create.error && <FormAlert variant="error" messageKey={errorToKey(create.error)} />}

              <Field data-invalid={!!errors.customerId}>
                <FieldLabel>{t('orders.fields.customer')}</FieldLabel>
                {customerId && customer.data ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                    <span className="font-medium">{customer.data.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setValue('customerId', '')
                        setValue('vehicleId', '')
                      }}
                    >
                      {t('orders.changeCustomer')}
                    </Button>
                  </div>
                ) : (
                  <CustomerPicker onPick={(id) => setValue('customerId', id, { shouldValidate: true })} />
                )}
                <FieldError>{errors.customerId?.message && t(errors.customerId.message as TranslationKey)}</FieldError>
              </Field>

              {customerId && vehicles && vehicles.length > 0 && (
                <SelectField
                  id="vehicleId"
                  label={t('orders.fields.vehicle')}
                  options={[
                    { value: '', label: t('orders.fields.noVehicle') },
                    ...vehicles.map((v) => ({
                      value: v.id,
                      label: [formatPlate(v.plate), v.make, v.model].filter(Boolean).join(' · '),
                    })),
                  ]}
                  {...register('vehicleId')}
                />
              )}

              <SelectField
                id="assignedTo"
                label={t('orders.fields.assignedTo')}
                options={[
                  { value: '', label: t('orders.fields.unassigned') },
                  ...(staff.data ?? []).map((p) => ({ value: p.id, label: p.full_name })),
                ]}
                {...register('assignedTo')}
              />
              <TextField
                id="mileage"
                optional
                inputMode="numeric"
                label={t('orders.fields.mileage')}
                errorKey={errors.mileage?.message}
                {...register('mileage')}
              />
              <TextareaField
                id="complaint"
                rows={3}
                label={t('orders.fields.complaint')}
                placeholder={t('orders.fields.complaintPlaceholder')}
                errorKey={errors.complaint?.message}
                {...register('complaint')}
              />
              <CheckboxField control={control} name="returnOldParts" label={t('orders.fields.returnOldParts')} />

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link to="/orders">{t('common.cancel')}</Link>
                </Button>
                <SubmitButton isPending={create.isPending} className="sm:w-auto">
                  {t('orders.add')}
                </SubmitButton>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
