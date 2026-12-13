import { CheckIcon, ClipboardListIcon, NavigationIcon, Trash2Icon, TruckIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { useCatalog } from '@/features/catalog/use-catalog'
import { useIsManager } from '@/features/company/use-role'
import { CustomerPicker } from '@/features/customers/customer-picker'
import { formatPlate } from '@/features/customers/plate'
import { useCustomer } from '@/features/customers/use-customers'
import { formatOrderNumber } from '@/features/orders/format'
import { useStaff } from '@/features/orders/use-orders'
import {
  computePrice,
  roadsidePrice,
  ROADSIDE_KINDS,
  ROADSIDE_ZONES,
  STATUS_STYLES,
  type RoadsideKind,
  type RoadsideZone,
} from '@/features/roadside/constants'
import {
  useBillRoadsideJob,
  useDeleteRoadsideJob,
  useRoadsideJob,
  useSaveRoadsideJob,
  useUpdateRoadsideJob,
  type RoadsideJob,
} from '@/features/roadside/use-roadside'
import { errorToKey } from '@/lib/errors'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { TranslationKey } from '@/lib/i18n/types'
import { cn } from '@/lib/utils'

/** /roadside/new and /roadside/:id */
export function RoadsideJobPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const job = useRoadsideJob(id)
  if (!id) return isManager ? <JobForm /> : <ErrorState messageKey="errors.forbidden" />
  if (job.isPending) return <FullPageSpinner />
  if (job.isError) return <ErrorState onRetry={() => void job.refetch()} />
  if (!job.data) return <ErrorState messageKey="errors.notFound" />
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/roadside" />
      <JobActions job={job.data} />
      {isManager ? <JobForm key={job.data.updated_at} job={job.data} /> : <JobSummary job={job.data} />}
    </div>
  )
}

const PHONE_RE = /^\+?[0-9 ()-]{5,20}$/

function JobForm({ job }: { job?: RoadsideJob }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const catalog = useCatalog()
  const staff = useStaff()
  const save = useSaveRoadsideJob(job?.id)

  const [kind, setKind] = useState<RoadsideKind>((job?.kind as RoadsideKind) ?? 'tow')
  const [zone, setZone] = useState<RoadsideZone>((job?.zone as RoadsideZone) ?? 'city')
  const [customerId, setCustomerId] = useState(job?.customer_id ?? '')
  const [vehicleId, setVehicleId] = useState(job?.vehicle_id ?? '')
  const [f, setF] = useState({
    contactName: job?.contact_name ?? '',
    contactPhone: job?.contact_phone ?? '',
    carText: job?.car_text ?? '',
    pickup: job?.pickup_address ?? '',
    dropoff: job?.dropoff_address ?? '',
    km: job?.distance_km === null || job?.distance_km === undefined ? '' : String(job.distance_km),
    driver: job?.assigned_to ?? '',
    notes: job?.notes ?? '',
  })
  const [error, setError] = useState<TranslationKey | null>(null)
  const customer = useCustomer(customerId || undefined)
  const locked = job?.status === 'done' || job?.status === 'cancelled'

  // A saved job keeps its prices; a new one (or changed kind/zone) takes today's price list.
  const keepPrice = job && job.kind === kind && job.zone === zone
  const price = keepPrice
    ? { unit: job.unit_price_cents, min: job.min_charge_cents }
    : roadsidePrice(catalog.data, kind, zone)
  const km = f.km === '' ? null : Number(f.km.replace(',', '.'))
  const total = computePrice(zone, price, km)
  const money = (c: number) => formatMoney(c, i18n.language)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.value })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!customerId && !f.contactName.trim() && !f.contactPhone.trim()) return setError('roadside.needContact')
    if (f.contactPhone.trim() && !PHONE_RE.test(f.contactPhone.trim())) return setError('validation.phone')
    if (km !== null && (!Number.isFinite(km) || km < 0 || km > 2000)) return setError('roadside.kmRange')
    setError(null)
    save.mutate(
      {
        kind,
        zone,
        customer_id: customerId || null,
        contact_name: customerId ? null : f.contactName.trim() || null,
        contact_phone: customerId ? null : f.contactPhone.trim() || null,
        vehicle_id: customerId ? vehicleId || null : null,
        car_text: f.carText.trim() || null,
        pickup_address: f.pickup.trim() || null,
        dropoff_address: kind === 'tow' ? f.dropoff.trim() || null : null,
        distance_km: zone === 'outside' ? km : null,
        unit_price_cents: price.unit,
        min_charge_cents: price.min,
        assigned_to: f.driver || null,
        notes: f.notes.trim() || null,
      },
      { onSuccess: (id) => void navigate(job ? '/roadside' : `/roadside/${id}`) },
    )
  }

  const toggle = <T extends string>(values: readonly T[], value: T, onChange: (v: T) => void, label: (v: T) => string) => (
    <div className="flex gap-2" role="radiogroup">
      {values.map((v) => (
        <Button key={v} type="button" role="radio" aria-checked={value === v} variant={value === v ? 'default' : 'outline'} onClick={() => onChange(v)}>
          {label(v)}
        </Button>
      ))}
    </div>
  )

  const card = (
    <Card className="border-t-4 border-t-primary">
      <CardHeader>
        <CardTitle className="text-xl">{job ? t('roadside.editTitle') : t('roadside.newTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <fieldset disabled={locked} className="contents">
            <FieldGroup>
              {(error || save.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(save.error)} />}
              {toggle(ROADSIDE_KINDS, kind, setKind, (k) => t(`roadside.kinds.${k}`))}
              {toggle(ROADSIDE_ZONES, zone, setZone, (z) => t(`roadside.zones.${z}`))}

              <Field>
                <FieldLabel>{t('calendar.fields.customer')}</FieldLabel>
                {customerId && customer.data ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                    <Link to={`/customers/${customerId}`} className="font-medium hover:underline">
                      {customer.data.name}
                    </Link>
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setCustomerId(''); setVehicleId('') }}>
                      {t('orders.changeCustomer')}
                    </Button>
                  </div>
                ) : (
                  <CustomerPicker onPick={setCustomerId} />
                )}
              </Field>
              {!customerId && (
                <div className="grid gap-4 rounded-md border border-dashed p-3 sm:grid-cols-2">
                  <p className="text-sm text-muted-foreground sm:col-span-2">{t('roadside.orCaller')}</p>
                  <TextField id="contactName" label={t('calendar.fields.contactName')} value={f.contactName} onChange={set('contactName')} />
                  <TextField id="contactPhone" type="tel" label={t('calendar.fields.contactPhone')} placeholder="+372 5123 4567" value={f.contactPhone} onChange={set('contactPhone')} />
                </div>
              )}
              {customerId && customer.data?.vehicles && customer.data.vehicles.length > 0 && (
                <SelectField
                  id="vehicleId"
                  label={t('calendar.fields.vehicle')}
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  options={[
                    { value: '', label: t('calendar.fields.noVehicle') },
                    ...customer.data.vehicles.map((v) => ({ value: v.id, label: [formatPlate(v.plate), v.make, v.model].filter(Boolean).join(' · ') })),
                  ]}
                />
              )}
              {!vehicleId && (
                <TextField id="carText" optional label={t('roadside.fields.car')} placeholder="VW Golf, 123 ABC" value={f.carText} onChange={set('carText')} />
              )}
              <TextField id="pickup" optional label={t('roadside.fields.pickup')} placeholder="Riia 130, Tartu" value={f.pickup} onChange={set('pickup')} />
              {kind === 'tow' && (
                <TextField id="dropoff" optional label={t('roadside.fields.dropoff')} placeholder={t('roadside.fields.dropoffPlaceholder')} value={f.dropoff} onChange={set('dropoff')} />
              )}
              {zone === 'outside' && (
                <TextField id="km" inputMode="decimal" label={t('roadside.fields.km')} hint={t('roadside.fields.kmHint')} value={f.km} onChange={set('km')} />
              )}
              <p className="rounded-md bg-muted px-3 py-2 text-sm">
                {zone === 'city' ? (
                  <span className="font-medium">{t('roadside.priceCity', { price: money(price.unit) })}</span>
                ) : (
                  <>
                    {t('roadside.priceOutside', {
                      perKm: money(price.unit),
                      km: new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE').format(km ?? 0),
                      min: price.min ? money(price.min) : '—',
                    })}
                    <span className="ml-2 font-medium">= {money(total)}</span>
                  </>
                )}
              </p>
              <SelectField
                id="driver"
                label={t('roadside.fields.driver')}
                value={f.driver}
                onChange={set('driver')}
                options={[{ value: '', label: t('calendar.unassigned') }, ...(staff.data ?? []).map((p) => ({ value: p.id, label: p.full_name }))]}
              />
              <TextareaField id="notes" label={t('calendar.fields.notes')} value={f.notes} onChange={set('notes')} maxLength={2000} />
              {!locked && (
                <div className="flex justify-end">
                  <SubmitButton isPending={save.isPending} className="sm:w-auto">
                    {job ? t('common.save') : t('roadside.create')}
                  </SubmitButton>
                </div>
              )}
            </FieldGroup>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  )
  return job ? card : (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to="/roadside" />
      {card}
    </div>
  )
}

/** Driver view: what, where, who. */
function JobSummary({ job: j }: { job: RoadsideJob }) {
  const { t, i18n } = useTranslation()
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 text-sm">
        <p className="text-lg font-medium">
          {t(`roadside.kinds.${j.kind as 'tow'}`)} · {t(`roadside.zones.${j.zone as 'city'}`)} · {formatMoney(j.price_cents, i18n.language)}
        </p>
        <p>{j.customer?.name ?? j.contact_name}</p>
        {(j.vehicle || j.car_text) && <p>{j.vehicle ? `${formatPlate(j.vehicle.plate)} ${[j.vehicle.make, j.vehicle.model].filter(Boolean).join(' ')}` : j.car_text}</p>}
        {j.pickup_address && <p>{t('roadside.fields.pickup')}: {j.pickup_address}</p>}
        {j.dropoff_address && <p>{t('roadside.fields.dropoff')}: {j.dropoff_address}</p>}
        {j.notes && <p className="whitespace-pre-line text-muted-foreground">{j.notes}</p>}
      </CardContent>
    </Card>
  )
}

/** Status buttons, navigation, km for the driver, bill as work order. */
function JobActions({ job: j }: { job: RoadsideJob }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isManager = useIsManager()
  const update = useUpdateRoadsideJob(j.id)
  const bill = useBillRoadsideJob()
  const remove = useDeleteRoadsideJob()
  const [km, setKm] = useState(j.distance_km === null ? '' : String(j.distance_km))
  const error = update.error ?? bill.error ?? remove.error
  const phone = j.customer?.phone ?? j.contact_phone
  const active = j.status === 'new' || j.status === 'on_way'

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn('rounded px-2 py-0.5 text-xs font-medium', STATUS_STYLES[j.status])}>
            {t(`roadside.statuses.${j.status as 'new'}`)}
          </span>
          <span className="text-muted-foreground">
            {formatDateTime(j.created_at)}
            {j.done_at && ` · ${t('roadside.doneAt', { date: formatDateTime(j.done_at) })}`}
          </span>
        </div>
        {error && <FormAlert variant="error" messageKey={errorToKey(error)} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {j.status === 'new' && (
            <Button className="h-11" disabled={update.isPending} onClick={() => update.mutate({ status: 'on_way' })}>
              <TruckIcon />
              {t('roadside.onWay')}
            </Button>
          )}
          {active && (
            <Button
              className="h-11"
              variant={j.status === 'on_way' ? 'default' : 'outline'}
              disabled={update.isPending}
              onClick={() => update.mutate({ status: 'done', ...(j.zone === 'outside' && km !== '' ? { distance_km: Number(km.replace(',', '.')) } : {}) })}
            >
              <CheckIcon />
              {t('roadside.done')}
            </Button>
          )}
          {j.pickup_address && active && (
            <Button asChild variant="outline" className="h-11">
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(j.pickup_address)}`} target="_blank" rel="noreferrer">
                <NavigationIcon />
                {t('roadside.navigate')}
              </a>
            </Button>
          )}
          {phone && active && (
            <Button asChild variant="outline" className="h-11">
              <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{t('notify.call')}</a>
            </Button>
          )}
        </div>
        {active && j.zone === 'outside' && !isManager && (
          <label className="flex items-center gap-2">
            {t('roadside.fields.km')}
            <input className="h-9 w-24 rounded-md border px-2" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} />
          </label>
        )}
        {isManager && (
          <div className="flex flex-wrap gap-2">
            {j.order ? (
              <Button asChild variant="outline">
                <Link to={`/orders/${j.order.id}`}>
                  <ClipboardListIcon />
                  {formatOrderNumber(j.order.number_year, j.order.number)}
                </Link>
              </Button>
            ) : (
              j.status !== 'cancelled' && (
                <Button variant="outline" disabled={bill.isPending} onClick={() => bill.mutate(j.id, { onSuccess: (orderId) => void navigate(`/orders/${orderId}`) })}>
                  <ClipboardListIcon />
                  {t('roadside.bill')}
                </Button>
              )
            )}
            {active && (
              <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ status: 'cancelled' })}>
                <XIcon />
                {t('roadside.cancel')}
              </Button>
            )}
            {!j.order && (
              <ConfirmButton
                title={t('roadside.deleteTitle')}
                description={t('roadside.deleteDescription')}
                confirmLabel={t('customers.deleteConfirm')}
                disabled={remove.isPending}
                onConfirm={() => remove.mutate(j.id, { onSuccess: () => void navigate('/roadside', { replace: true }) })}
              >
                <Trash2Icon />
                {t('roadside.delete')}
              </ConfirmButton>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
