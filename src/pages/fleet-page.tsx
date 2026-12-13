import { zodResolver } from '@hookform/resolvers/zod'
import { PlusIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { CheckboxField } from '@/components/checkbox-field'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { useIsManager } from '@/features/company/use-role'
import { fleetCarSchema, toFleetCarValues, type FleetCar, type FleetCarValues } from '@/features/rentals/schemas'
import { useAddWebsiteCars, useFleetCars, useSaveFleetCar } from '@/features/rentals/use-rentals'
import { errorToKey } from '@/lib/errors'
import { formatMoney } from '@/lib/format'

/** /rentals/cars — the company's rental cars. */
export function FleetPage() {
  const { t, i18n } = useTranslation()
  const isManager = useIsManager()
  const cars = useFleetCars()
  const addWebsite = useAddWebsiteCars()
  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (cars.isError) return <ErrorState onRetry={() => void cars.refetch()} />
  if (cars.isPending) return <FullPageSpinner />
  const money = (c: number) => formatMoney(c, i18n.language)

  return (
    <div className="flex flex-col gap-4">
      <BackLink to="/rentals" />
      <PageHeader
        title={t('rentals.cars')}
        subtitle={t('rentals.carsSubtitle')}
        actions={
          <Button asChild>
            <Link to="/rentals/cars/new">
              <PlusIcon />
              {t('rentals.addCar')}
            </Link>
          </Button>
        }
      />
      {cars.data.length === 0 && (
        <Card className="items-start gap-3 p-6">
          <p>{t('rentals.websiteCarsHint')}</p>
          {addWebsite.error && <FormAlert variant="error" messageKey={errorToKey(addWebsite.error)} />}
          <Button disabled={addWebsite.isPending} onClick={() => addWebsite.mutate()}>
            {t('rentals.addWebsiteCars')}
          </Button>
        </Card>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {cars.data.map((c) => (
          <Link key={c.id} to={`/rentals/cars/${c.id}`}>
            <Card className="h-full gap-2 p-4 hover:shadow-md">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-medium">{[c.make, c.model, c.year].filter(Boolean).join(' ')}</span>
                {!c.is_active && <Badge variant="secondary">{t('rentals.inactive')}</Badge>}
              </div>
              {c.plate ? <LicensePlate plate={c.plate} /> : <span className="text-sm text-primary">{t('rentals.noPlate')}</span>}
              {c.description && <span className="text-sm text-muted-foreground">{c.description}</span>}
              <span className="text-sm">
                {t('rentals.priceLine', {
                  rental: money(c.daily_price_cents),
                  replacement: money(c.replacement_price_cents),
                  deposit: money(c.deposit_cents),
                })}
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

/** /rentals/cars/new and /rentals/cars/:id */
export function FleetCarPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const cars = useFleetCars()
  if (!isManager) return <ErrorState messageKey="errors.forbidden" />
  if (cars.isPending) return <FullPageSpinner />
  if (cars.isError) return <ErrorState onRetry={() => void cars.refetch()} />
  const car = id ? cars.data.find((c) => c.id === id) : undefined
  if (id && !car) return <ErrorState messageKey="errors.notFound" />
  return <FleetCarForm key={id ?? 'new'} car={car} />
}

function FleetCarForm({ car }: { car?: FleetCar }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const save = useSaveFleetCar(car?.id)
  const { register, handleSubmit, control, formState } = useForm<FleetCarValues>({
    resolver: zodResolver(fleetCarSchema),
    defaultValues: toFleetCarValues(car),
  })
  const { errors } = formState
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/rentals/cars" />
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="text-xl">{car ? t('rentals.editCar') : t('rentals.addCar')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit((v) => save.mutate(v, { onSuccess: () => void navigate('/rentals/cars') }))}>
            <FieldGroup>
              {save.error && <FormAlert variant="error" messageKey={errorToKey(save.error)} />}
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="make" label={t('vehicles.fields.make')} errorKey={errors.make?.message} {...register('make')} />
                <TextField id="model" optional label={t('vehicles.fields.model')} errorKey={errors.model?.message} {...register('model')} />
                <TextField id="plate" optional label={t('vehicles.fields.plate')} className="font-mono uppercase" errorKey={errors.plate?.message} {...register('plate')} />
                <TextField id="year" optional inputMode="numeric" label={t('vehicles.fields.year')} errorKey={errors.year?.message} {...register('year')} />
              </div>
              <TextField id="description" optional label={t('rentals.fields.description')} placeholder="automaat, diisel" errorKey={errors.description?.message} {...register('description')} />
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField id="dailyPrice" inputMode="decimal" label={t('rentals.fields.dailyPrice')} errorKey={errors.dailyPrice?.message} {...register('dailyPrice')} />
                <TextField id="replacementPrice" inputMode="decimal" label={t('rentals.fields.replacementPrice')} errorKey={errors.replacementPrice?.message} {...register('replacementPrice')} />
                <TextField id="deposit" inputMode="decimal" label={t('rentals.fields.deposit')} errorKey={errors.deposit?.message} {...register('deposit')} />
              </div>
              <CheckboxField control={control} name="isActive" label={t('rentals.fields.isActive')} />
              <div className="flex justify-end">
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
