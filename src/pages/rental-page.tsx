import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRoundIcon, PrinterIcon, Trash2Icon, UndoIcon, XIcon } from 'lucide-react'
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
import { Label } from '@/components/ui/label'
import { useIsManager } from '@/features/company/use-role'
import { CustomerPicker } from '@/features/customers/customer-picker'
import { formatPlate } from '@/features/customers/plate'
import { useCustomer } from '@/features/customers/use-customers'
import { formatOrderNumber } from '@/features/orders/format'
import { rentalPrice, rentalSchema, toRentalValues, type RentalValues } from '@/features/rentals/schemas'
import {
  useDeleteRental,
  useFleetCars,
  useRental,
  useSaveRental,
  useUpdateRental,
  type RentalWithDetails,
} from '@/features/rentals/use-rentals'
import { errorToKey } from '@/lib/errors'
import { formatDateTime, formatMoney } from '@/lib/format'
import { addDays, todayInTallinn } from '@/lib/tallinn-time'

/** /rentals/new and /rentals/:id */
export function RentalPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const rental = useRental(id)
  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (!id) return <RentalForm />
  if (rental.isPending) return <FullPageSpinner />
  if (rental.isError) return <ErrorState onRetry={() => void rental.refetch()} />
  if (!rental.data) return <ErrorState messageKey="errors.notFound" />
  return <RentalForm key={`${rental.data.id}-${rental.data.updated_at}`} rental={rental.data} />
}

/** 23P01 = the car is already booked for (part of) this time. */
function isOverlap(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23P01'
}

const centsInput = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, '')

function RentalForm({ rental }: { rental?: RentalWithDetails }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const cars = useFleetCars()
  const save = useSaveRental(rental?.id)
  const start = params.get('date') ?? todayInTallinn()
  const kindParam = params.get('kind') === 'replacement' ? 'replacement' : 'rental'

  const { register, handleSubmit, control, setValue, formState } = useForm<RentalValues>({
    resolver: zodResolver(rentalSchema),
    defaultValues: rental
      ? toRentalValues(rental)
      : {
          customerId: params.get('customer') ?? '',
          carId: params.get('car') ?? '',
          kind: kindParam,
          workOrderId: params.get('order') ?? '',
          startDate: start,
          startTime: '09:00',
          endDate: addDays(start, 1),
          endTime: '09:00',
          dailyPrice: kindParam === 'replacement' ? '30' : '25',
          deposit: kindParam === 'replacement' ? '0' : '200',
          conditionsConfirmed: false,
          mileageOut: '',
          notes: '',
        },
  })
  const { errors } = formState
  const v = useWatch({ control })
  const customer = useCustomer(v.customerId || undefined)
  const locked = rental && (rental.status === 'returned' || rental.status === 'cancelled')

  // Price and deposit follow the car and kind (until edited by hand on an existing rental).
  const car = cars.data?.find((c) => c.id === v.carId)
  useEffect(() => {
    if (!car || rental) return
    setValue('dailyPrice', centsInput(v.kind === 'replacement' ? car.replacement_price_cents : car.daily_price_cents))
    setValue('deposit', centsInput(v.kind === 'replacement' ? 0 : car.deposit_cents))
  }, [car, v.kind, rental, setValue])

  const price = rentalPrice({
    startDate: v.startDate ?? '',
    startTime: v.startTime ?? '',
    endDate: v.endDate ?? '',
    endTime: v.endTime ?? '',
    dailyPrice: (v.dailyPrice ?? '0').replace(',', '.'),
  })

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/rentals" />
      {rental && <RentalActions rental={rental} />}
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            {rental ? t('rentals.editTitle') : t('rentals.newTitle')}
            {rental && <Badge variant={rental.status === 'active' ? 'default' : 'secondary'}>{t(`rentals.statuses.${rental.status as 'booked'}`)}</Badge>}
          </CardTitle>
          {rental?.handed_over_at && (
            <p className="text-sm text-muted-foreground">
              {t('rentals.handedOverAt', { date: formatDateTime(rental.handed_over_at) })}
              {rental.returned_at && <> · {t('rentals.returnedAt', { date: formatDateTime(rental.returned_at) })}</>}
            </p>
          )}
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={handleSubmit((values) =>
              save.mutate(values, { onSuccess: (newId) => void navigate(rental ? '/rentals' : `/rentals/${newId}`) }),
            )}
          >
            <fieldset disabled={locked} className="contents">
              <FieldGroup>
                {save.error && (
                  <FormAlert
                    variant="error"
                    messageKey={isOverlap(save.error) ? 'rentals.carBusy' : errorToKey(save.error)}
                  />
                )}

                <div className="flex gap-2" role="radiogroup" aria-label={t('rentals.fields.kind')}>
                  {(['rental', 'replacement'] as const).map((k) => (
                    <Button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={v.kind === k}
                      variant={v.kind === k ? 'default' : 'outline'}
                      onClick={() => setValue('kind', k)}
                    >
                      {t(`rentals.kinds.${k}`)}
                    </Button>
                  ))}
                </div>

                <Field>
                  <FieldLabel>{t('calendar.fields.customer')}</FieldLabel>
                  {v.customerId && customer.data ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                      <Link to={`/customers/${v.customerId}`} className="font-medium hover:underline">
                        {customer.data.name}
                      </Link>
                      {!rental && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setValue('customerId', '')}>
                          {t('orders.changeCustomer')}
                        </Button>
                      )}
                    </div>
                  ) : rental && !rental.customer_id ? (
                    <span className="text-muted-foreground">{t('orders.customerDeleted')}</span>
                  ) : (
                    <CustomerPicker onPick={(id) => setValue('customerId', id, { shouldValidate: true })} />
                  )}
                  {errors.customerId && <p className="text-sm text-destructive">{t('rentals.needCustomer')}</p>}
                </Field>

                {rental?.order && (
                  <p className="text-sm">
                    {t('rentals.forOrder')}{' '}
                    <Link to={`/orders/${rental.order.id}`} className="font-mono font-medium hover:underline">
                      {formatOrderNumber(rental.order.number_year, rental.order.number)}
                    </Link>
                  </p>
                )}

                <SelectField
                  id="carId"
                  label={t('rentals.fields.car')}
                  options={[
                    { value: '', label: t('rentals.chooseCar') },
                    ...(cars.data ?? [])
                      .filter((c) => c.is_active || c.id === v.carId)
                      .map((c) => ({
                        value: c.id,
                        label: [c.make, c.model, c.plate && formatPlate(c.plate)].filter(Boolean).join(' · '),
                      })),
                  ]}
                  {...register('carId')}
                />
                {errors.carId && <p className="-mt-2 text-sm text-destructive">{t('rentals.chooseCar')}</p>}

                <div className="grid grid-cols-2 gap-4">
                  <TextField id="startDate" type="date" label={t('rentals.fields.start')} errorKey={errors.startDate?.message} {...register('startDate')} />
                  <TextField id="startTime" type="time" step={900} label={t('calendar.fields.time')} {...register('startTime')} />
                  <TextField id="endDate" type="date" label={t('rentals.fields.end')} errorKey={errors.endDate?.message} {...register('endDate')} />
                  <TextField id="endTime" type="time" step={900} label={t('calendar.fields.time')} {...register('endTime')} />
                  <TextField id="dailyPrice" inputMode="decimal" label={t('rentals.fields.dailyPrice')} errorKey={errors.dailyPrice?.message} {...register('dailyPrice')} />
                  <TextField id="deposit" inputMode="decimal" label={t('rentals.fields.deposit')} errorKey={errors.deposit?.message} {...register('deposit')} />
                </div>
                {price && (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm">
                    {t('rentals.priceSummary', { count: price.days, total: formatMoney(price.total, i18n.language) })}
                  </p>
                )}

                {v.kind === 'rental' && (
                  <CheckboxField control={control} name="conditionsConfirmed" label={t('rentals.fields.conditions')} hint={t('rentals.fields.conditionsHint')} />
                )}
                <TextField id="mileageOut" optional inputMode="numeric" label={t('rentals.fields.mileageOut')} errorKey={errors.mileageOut?.message} {...register('mileageOut')} />
                <TextareaField id="notes" label={t('calendar.fields.notes')} placeholder={t('rentals.notesPlaceholder')} errorKey={errors.notes?.message} {...register('notes')} />

                {!locked && (
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button asChild variant="outline">
                      <Link to="/rentals">{t('common.cancel')}</Link>
                    </Button>
                    <SubmitButton isPending={save.isPending} className="sm:w-auto">
                      {rental ? t('common.save') : t('rentals.book')}
                    </SubmitButton>
                  </div>
                )}
              </FieldGroup>
            </fieldset>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/** Hand over / return (mileage, deposit) / cancel / delete. */
function RentalActions({ rental: r }: { rental: RentalWithDetails }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const update = useUpdateRental(r.id)
  const remove = useDeleteRental()
  const [mileageIn, setMileageIn] = useState('')
  const [keepDeposit, setKeepDeposit] = useState(false)
  const needConditions = r.status === 'booked' && r.kind === 'rental' && !r.conditions_confirmed
  const error = update.error ?? remove.error
  const money = (c: number) => formatMoney(c, i18n.language)

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        {needConditions && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">{t('rentals.conditionsFirst')}</p>
        )}
        {error && <FormAlert variant="error" messageKey={errorToKey(error)} />}
        <p className="flex flex-wrap gap-x-4 font-medium">
          <span>{t('rentals.priceSummary', { count: r.days, total: money(r.total_cents) })}</span>
          {r.deposit_cents > 0 && (
            <span>
              {t('rentals.depositLine', { amount: money(r.deposit_cents) })}
              {r.deposit_status !== 'none' && ` · ${t(`rentals.deposit.${r.deposit_status as 'held'}`)}`}
            </span>
          )}
        </p>

        {r.status === 'booked' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button className="h-11" disabled={update.isPending || needConditions} onClick={() => update.mutate({ status: 'active' })}>
              <KeyRoundIcon />
              {t('rentals.handOver')}
            </Button>
            <Button variant="outline" className="h-11" disabled={update.isPending} onClick={() => update.mutate({ status: 'cancelled' })}>
              <XIcon />
              {t('rentals.cancel')}
            </Button>
          </div>
        )}

        {r.status === 'active' && (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              update.mutate({
                status: 'returned',
                mileage_in: mileageIn === '' ? null : Number(mileageIn),
                deposit_status: r.deposit_cents > 0 ? (keepDeposit ? 'kept' : 'returned') : 'none',
              })
            }}
          >
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="mileage-in">{t('rentals.fields.mileageIn')}</Label>
                <Input id="mileage-in" inputMode="numeric" className="w-40" value={mileageIn} onChange={(e) => setMileageIn(e.target.value.replace(/\D/g, '').slice(0, 7))} />
              </div>
              {r.deposit_cents > 0 && (
                <label className="flex items-center gap-2 pb-2">
                  <input type="checkbox" className="size-4 accent-[#c40408]" checked={keepDeposit} onChange={(e) => setKeepDeposit(e.target.checked)} />
                  {t('rentals.keepDeposit')}
                </label>
              )}
            </div>
            <Button type="submit" className="h-11 self-start" disabled={update.isPending}>
              <UndoIcon />
              {t('rentals.returnCar')}
            </Button>
          </form>
        )}

        {r.status === 'returned' && r.mileage_out !== null && r.mileage_in !== null && (
          <p>{t('rentals.driven', { km: r.mileage_in - r.mileage_out })}</p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/rentals/${r.id}/print`}>
              <PrinterIcon />
              {t('rentals.printContract')}
            </Link>
          </Button>
          {(r.status === 'booked' || r.status === 'cancelled') && (
            <ConfirmButton
              title={t('rentals.deleteTitle')}
              description={t('rentals.deleteDescription')}
              confirmLabel={t('customers.deleteConfirm')}
              disabled={remove.isPending}
              onConfirm={() => remove.mutate(r.id, { onSuccess: () => void navigate('/rentals', { replace: true }) })}
            >
              <Trash2Icon />
              {t('rentals.delete')}
            </ConfirmButton>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
