import { zodResolver } from '@hookform/resolvers/zod'
import { Trash2Icon } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { useIsManager } from '@/features/company/use-role'
import { CAR_MAKES } from '@/features/customers/constants'
import { PlateMatch } from '@/features/customers/plate-match'
import {
  EMPTY_VEHICLE,
  toVehicleFormValues,
  vehicleSchema,
  type Vehicle,
  type VehicleValues,
} from '@/features/customers/schemas'
import { useCustomer, useDeleteVehicle, useSaveVehicle } from '@/features/customers/use-customers'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

/** /customers/:id/vehicles/new and /customers/:id/vehicles/:vehicleId (owner/admin). */
export function VehicleFormPage() {
  const { id, vehicleId } = useParams()
  const isManager = useIsManager()
  const customer = useCustomer(id)

  if (!id) return <Navigate to="/customers" replace />
  if (!isManager) return <Navigate to={`/customers/${id}`} replace />
  if (customer.isPending) return <FullPageSpinner />
  if (customer.isError) return <ErrorState onRetry={() => void customer.refetch()} />
  if (!customer.data) return <ErrorState messageKey="errors.notFound" />

  const vehicle = vehicleId ? customer.data.vehicles.find((v) => v.id === vehicleId) : undefined
  if (vehicleId && !vehicle) return <ErrorState messageKey="errors.notFound" />
  return (
    <VehicleForm key={vehicle?.id ?? 'new'} customerId={id} customerName={customer.data.name} vehicle={vehicle} />
  )
}

function VehicleForm({
  customerId,
  customerName,
  vehicle,
}: {
  customerId: string
  customerName: string
  vehicle?: Vehicle
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const save = useSaveVehicle(customerId, vehicle?.id)
  const remove = useDeleteVehicle()
  const { register, handleSubmit, formState, control } = useForm<VehicleValues>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: vehicle ? toVehicleFormValues(vehicle) : EMPTY_VEHICLE,
  })
  const { errors } = formState
  const plate = useWatch({ control, name: 'plate' })
  const backTo = `/customers/${customerId}`
  const done = () => void navigate(backTo, { replace: true })

  const saveErrorKey: TranslationKey | null = save.error
    ? errorToKey(save.error) === 'errors.duplicate'
      ? 'vehicles.plateTaken'
      : errorToKey(save.error)
    : null

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to={backTo} />
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-xl">{vehicle ? t('vehicles.editTitle') : t('vehicles.newTitle')}</CardTitle>
          <CardDescription>
            {t('vehicles.owner')}: {customerName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit((values) => save.mutate(values, { onSuccess: done }))}>
            <FieldGroup>
              {saveErrorKey && <FormAlert variant="error" messageKey={saveErrorKey} />}

              <TextField
                id="plate"
                label={t('vehicles.fields.plate')}
                placeholder="123 ABC"
                autoComplete="off"
                autoCapitalize="characters"
                className="font-mono text-lg tracking-wider uppercase"
                errorKey={errors.plate?.message}
                {...register('plate')}
              />
              <PlateMatch
                plate={plate ?? ''}
                customerId={customerId}
                customerName={customerName}
                currentVehicleId={vehicle?.id}
                onMoved={done}
              />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  id="make"
                  optional
                  list="car-makes"
                  autoComplete="off"
                  label={t('vehicles.fields.make')}
                  errorKey={errors.make?.message}
                  {...register('make')}
                />
                <datalist id="car-makes">
                  {CAR_MAKES.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                <TextField
                  id="model"
                  optional
                  autoComplete="off"
                  label={t('vehicles.fields.model')}
                  errorKey={errors.model?.message}
                  {...register('model')}
                />
                <TextField
                  id="year"
                  optional
                  inputMode="numeric"
                  label={t('vehicles.fields.year')}
                  errorKey={errors.year?.message}
                  {...register('year')}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="vin"
                  optional
                  autoComplete="off"
                  autoCapitalize="characters"
                  className="font-mono uppercase"
                  label={t('vehicles.fields.vin')}
                  hint={t('vehicles.fields.vinHint')}
                  errorKey={errors.vin?.message}
                  {...register('vin')}
                />
                <TextField
                  id="mileage"
                  optional
                  inputMode="numeric"
                  label={t('vehicles.fields.mileage')}
                  errorKey={errors.mileage?.message}
                  {...register('mileage')}
                />
              </div>
              <TextareaField
                id="notes"
                label={t('vehicles.fields.notes')}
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

      {vehicle && (
        <div className="flex flex-col gap-2">
          {remove.error && <FormAlert variant="error" messageKey={errorToKey(remove.error)} />}
          <ConfirmButton
            title={t('vehicles.deleteTitle')}
            description={t('vehicles.deleteDescription')}
            confirmLabel={t('customers.deleteConfirm')}
            disabled={remove.isPending}
            onConfirm={() => remove.mutate(vehicle.id, { onSuccess: done })}
          >
            <Trash2Icon />
            {t('vehicles.delete')}
          </ConfirmButton>
        </div>
      )}
    </div>
  )
}
