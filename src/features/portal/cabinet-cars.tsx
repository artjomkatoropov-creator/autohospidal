import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmButton } from '@/components/confirm-button'
import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

import { CabinetCard } from './cabinet-parts'
import { cabinetErrorKey, useDeleteMyVehicle, useMyVehicles, useSaveMyVehicle, type MyVehicle } from './use-cabinet'

export function CabinetCars() {
  const { t, i18n } = useTranslation()
  const vehicles = useMyVehicles()
  const remove = useDeleteMyVehicle()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const km = (n: number) => new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE').format(n)

  return (
    <>
    {editing === 'new' && (
      <Card>
        <CardContent>
          <p className="mb-3 font-medium">{t('portal.cars.add')}</p>
          <CarForm onDone={() => setEditing(null)} />
        </CardContent>
      </Card>
    )}
    <CabinetCard
      title={t('portal.cars.title')}
      query={vehicles}
      empty={t('portal.cars.empty')}
      action={
        editing !== 'new' && (
          <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
            <PlusIcon />
            {t('portal.cars.add')}
          </Button>
        )
      }
    >
      {(items) => (
        <>
          {remove.error && <FormAlert variant="error" messageKey={cabinetErrorKey(remove.error) ?? errorToKey(remove.error)} />}
          {items.map((v) =>
            editing === v.id ? (
              <CarForm key={v.id} vehicle={v} onDone={() => setEditing(null)} />
            ) : (
              <div key={v.id} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-3">
                <LicensePlate plate={v.plate} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{[v.make, v.model, v.year].filter(Boolean).join(' ') || '—'}</span>
                  {v.mileage_km !== null && (
                    <span className="text-muted-foreground">{t('portal.cars.mileage', { km: km(v.mileage_km) })}</span>
                  )}
                </span>
                <Button size="icon" variant="ghost" aria-label={t('common.edit')} onClick={() => setEditing(v.id)}>
                  <PencilIcon />
                </Button>
                {!v.has_history && (
                  <ConfirmButton
                    title={t('portal.cars.removeTitle')}
                    description={t('portal.cars.removeText')}
                    confirmLabel={t('common.delete')}
                    disabled={remove.isPending}
                    onConfirm={() => remove.mutate(v.id)}
                  >
                    <Trash2Icon />
                  </ConfirmButton>
                )}
              </div>
            ),
          )}
        </>
      )}
    </CabinetCard>
    </>
  )
}

/** Add or change one car. */
export function CarForm({ vehicle, onDone }: { vehicle?: MyVehicle; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveMyVehicle()
  const [f, setF] = useState({
    plate: vehicle?.plate ?? '',
    make: vehicle?.make ?? '',
    model: vehicle?.model ?? '',
    year: vehicle?.year ? String(vehicle.year) : '',
    mileage: vehicle?.mileage_km !== null && vehicle?.mileage_km !== undefined ? String(vehicle.mileage_km) : '',
  })
  const [error, setError] = useState<TranslationKey | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const plate = f.plate.replace(/[\s-]/g, '').toUpperCase()
    const year = f.year.trim() ? Number(f.year) : null
    const mileage = f.mileage.trim() ? Number(f.mileage.replace(/\s/g, '')) : null
    if (!/^[A-Z0-9]{1,12}$/.test(plate)) return setError('validation.plate')
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1)) return setError('validation.year')
    if (mileage !== null && (!Number.isInteger(mileage) || mileage < 0 || mileage > 5_000_000)) return setError('portal.cars.mileageInvalid')
    setError(null)
    save.mutate({ id: vehicle?.id ?? null, plate, make: f.make.trim(), model: f.model.trim(), year, mileage }, { onSuccess: onDone })
  }

  return (
    <form noValidate onSubmit={submit} className="rounded-md border border-primary/40 p-3">
      <FieldGroup>
        {(error || save.error) && <FormAlert variant="error" messageKey={error ?? cabinetErrorKey(save.error) ?? errorToKey(save.error)} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="plate" label={t('portal.cars.plate')} placeholder="123 ABC" value={f.plate} onChange={set('plate')} />
          <TextField id="mileage" inputMode="numeric" optional label={t('portal.cars.mileageLabel')} value={f.mileage} onChange={set('mileage')} />
          <TextField id="make" optional label={t('portal.cars.make')} placeholder="Toyota" value={f.make} onChange={set('make')} maxLength={60} />
          <TextField id="model" optional label={t('portal.cars.model')} placeholder="Corolla" value={f.model} onChange={set('model')} maxLength={60} />
          <TextField id="year" inputMode="numeric" optional label={t('portal.cars.year')} value={f.year} onChange={set('year')} />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
          <SubmitButton isPending={save.isPending} className="sm:w-auto">
            {t('common.save')}
          </SubmitButton>
        </div>
      </FieldGroup>
    </form>
  )
}
