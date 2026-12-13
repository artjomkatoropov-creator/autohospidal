import { zodResolver } from '@hookform/resolvers/zod'
import { ArchiveRestoreIcon, PackageCheckIcon, PrinterIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { CheckboxField } from '@/components/checkbox-field'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useIsManager } from '@/features/company/use-role'
import { CustomerPicker } from '@/features/customers/customer-picker'
import { formatPlate } from '@/features/customers/plate'
import { useCustomer } from '@/features/customers/use-customers'
import { STORAGE_FEE_CENTS, TIRE_SEASONS } from '@/features/tires/constants'
import { tireSetSchema, toTireSetValues, type TireSetValues } from '@/features/tires/schemas'
import {
  useDeleteTireSet,
  useSaveTireSet,
  useSetTireStatus,
  useTireSet,
  type TireSetWithDetails,
} from '@/features/tires/use-tires'
import { errorToKey } from '@/lib/errors'
import { formatDate, formatMoney } from '@/lib/format'

/** /tires/new and /tires/:id */
export function TireSetPage() {
  const { id } = useParams()
  const set = useTireSet(id)
  if (!id) return <TireSetForm />
  if (set.isPending) return <FullPageSpinner />
  if (set.isError) return <ErrorState onRetry={() => void set.refetch()} />
  if (!set.data) return <ErrorState messageKey="errors.notFound" />
  return <TireSetForm key={`${set.data.id}-${set.data.status}`} set={set.data} />
}

function TireSetForm({ set }: { set?: TireSetWithDetails }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const save = useSaveTireSet(set?.id)

  const { register, handleSubmit, control, setValue, formState } = useForm<TireSetValues>({
    resolver: zodResolver(tireSetSchema),
    defaultValues: set
      ? toTireSetValues(set)
      : {
          customerId: params.get('customer') ?? '',
          vehicleId: '',
          season: 'winter_studded',
          brand: '',
          size: '',
          quantity: '4',
          withRims: false,
          treadMm: '',
          location: '',
          notes: '',
        },
  })
  const { errors } = formState
  const customerId = useWatch({ control, name: 'customerId' })
  const customer = useCustomer(customerId || undefined)
  const vehicles = customer.data?.vehicles
  const onlyVehicleId = vehicles?.length === 1 ? vehicles[0].id : null
  useEffect(() => {
    if (onlyVehicleId && !set) setValue('vehicleId', onlyVehicleId)
  }, [onlyVehicleId, set, setValue])

  const returned = set?.status === 'returned'

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to={returned ? '/tires?tab=returned' : '/tires'} />
      {set && <TireActions set={set} />}
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            {set ? t('tires.editTitle') : t('tires.newTitle')}
            {set && <Badge variant={returned ? 'secondary' : 'default'}>{t(`tires.statuses.${set.status as 'stored'}`)}</Badge>}
          </CardTitle>
          {set && (
            <p className="text-sm text-muted-foreground">
              {set.stored_at && t('tires.storedOn', { date: formatDate(set.stored_at) })}
              {set.returned_at && returned && <> · {t('tires.returnedOn', { date: formatDate(set.returned_at) })}</>}
            </p>
          )}
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={handleSubmit((values) =>
              save.mutate(values, { onSuccess: (newId) => void navigate(set ? '/tires' : `/tires/${newId}`) }),
            )}
          >
            <FieldGroup>
              {save.error && <FormAlert variant="error" messageKey={errorToKey(save.error, 'tires.placeTaken')} />}

              <Field data-invalid={!!errors.customerId}>
                <FieldLabel>{t('calendar.fields.customer')}</FieldLabel>
                {customerId && customer.data ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                    <Link to={`/customers/${customerId}`} className="font-medium hover:underline">
                      {customer.data.name}
                    </Link>
                    {!set && (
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
                    )}
                  </div>
                ) : (
                  <CustomerPicker onPick={(id) => setValue('customerId', id, { shouldValidate: true })} />
                )}
                {errors.customerId?.message && (
                  <p className="text-sm text-destructive">{t('tires.needCustomer')}</p>
                )}
              </Field>

              {vehicles && vehicles.length > 0 && (
                <SelectField
                  id="vehicleId"
                  label={t('calendar.fields.vehicle')}
                  options={[
                    { value: '', label: t('calendar.fields.noVehicle') },
                    ...vehicles.map((v) => ({
                      value: v.id,
                      label: [formatPlate(v.plate), v.make, v.model].filter(Boolean).join(' · '),
                    })),
                  ]}
                  {...register('vehicleId')}
                />
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  id="season"
                  label={t('tires.fields.season')}
                  options={TIRE_SEASONS.map((s) => ({ value: s, label: t(`tires.seasons.${s}`) }))}
                  {...register('season')}
                />
                <TextField
                  id="location"
                  label={t('tires.fields.location')}
                  placeholder="A-12"
                  autoComplete="off"
                  className="font-mono uppercase"
                  disabled={returned}
                  errorKey={errors.location?.message}
                  {...register('location')}
                />
                <TextField
                  id="size"
                  optional
                  label={t('tires.fields.size')}
                  placeholder="205/55 R16"
                  errorKey={errors.size?.message}
                  {...register('size')}
                />
                <TextField id="brand" optional label={t('tires.fields.brand')} placeholder="Nokian" errorKey={errors.brand?.message} {...register('brand')} />
                <SelectField
                  id="quantity"
                  label={t('tires.fields.quantity')}
                  options={['1', '2', '3', '4', '5', '6', '7', '8'].map((q) => ({ value: q, label: q }))}
                  {...register('quantity')}
                />
                <TextField
                  id="treadMm"
                  optional
                  inputMode="decimal"
                  label={t('tires.fields.tread')}
                  placeholder="6.5"
                  errorKey={errors.treadMm?.message}
                  {...register('treadMm')}
                />
              </div>
              <CheckboxField control={control} name="withRims" label={t('tires.fields.withRims')} />
              <TextareaField
                id="notes"
                label={t('tires.fields.notes')}
                placeholder={t('tires.fields.notesPlaceholder')}
                errorKey={errors.notes?.message}
                {...register('notes')}
              />
              {!set && (
                <p className="text-sm text-muted-foreground">
                  {t('tires.feeHint', { price: formatMoney(STORAGE_FEE_CENTS, i18n.language) })}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link to="/tires">{t('common.cancel')}</Link>
                </Button>
                <SubmitButton isPending={save.isPending} className="sm:w-auto">
                  {set ? t('common.save') : t('tires.store')}
                </SubmitButton>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/** Return to customer / store again / label / delete. */
function TireActions({ set }: { set: TireSetWithDetails }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isManager = useIsManager()
  const status = useSetTireStatus(set.id)
  const remove = useDeleteTireSet()
  const [location, setLocation] = useState('')
  const error = status.error ?? remove.error

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        {error && <FormAlert variant="error" messageKey={errorToKey(error, 'tires.placeTaken')} />}
        {set.status === 'stored' ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <ConfirmButton
              title={t('tires.returnTitle')}
              description={t('tires.returnDescription', { location: set.location })}
              confirmLabel={t('tires.returnConfirm')}
              primary
              className="h-11"
              disabled={status.isPending}
              onConfirm={() => status.mutate({ status: 'returned' })}
            >
              <PackageCheckIcon />
              {t('tires.returnToCustomer')}
            </ConfirmButton>
            <Button asChild variant="outline" className="h-11">
              <Link to={`/tires/${set.id}/label`}>
                <PrinterIcon />
                {t('tires.printLabel')}
              </Link>
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault()
              if (location.trim()) status.mutate({ status: 'stored', location })
            }}
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="new-location" className="text-sm font-medium">
                {t('tires.fields.location')}
              </label>
              <Input
                id="new-location"
                className="w-40 font-mono uppercase"
                placeholder="A-12"
                maxLength={20}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <Button type="submit" className="h-11" disabled={status.isPending || !location.trim()}>
              <ArchiveRestoreIcon />
              {t('tires.storeAgain')}
            </Button>
          </form>
        )}
        {isManager && (
          <ConfirmButton
            title={t('tires.deleteTitle')}
            description={t('tires.deleteDescription')}
            confirmLabel={t('customers.deleteConfirm')}
            disabled={remove.isPending}
            onConfirm={() => remove.mutate(set.id, { onSuccess: () => void navigate('/tires', { replace: true }) })}
          >
            <Trash2Icon />
            {t('tires.delete')}
          </ConfirmButton>
        )}
      </CardContent>
    </Card>
  )
}
