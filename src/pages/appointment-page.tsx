import { zodResolver } from '@hookform/resolvers/zod'
import {
  ClipboardListIcon,
  PhoneIcon,
  RotateCcwIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UserXIcon,
  XIcon,
} from 'lucide-react'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LicensePlate } from '@/components/license-plate'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { DURATIONS, isOutsideHours, type AppointmentStatus } from '@/features/appointments/constants'
import {
  appointmentSchema,
  toAppointmentValues,
  type AppointmentValues,
} from '@/features/appointments/schemas'
import { useAppointment, useDeleteAppointment, useSaveAppointment, useSetAppointmentStatus, useSetAttendance, useStartOrderFromAppointment, type AppointmentWithDetails } from '@/features/appointments/use-appointments'
import { localized } from '@/features/catalog/pricing'
import { useCatalog } from '@/features/catalog/use-catalog'
import { useAuth } from '@/features/auth/auth-context'
import { useIsManager } from '@/features/company/use-role'
import { CustomerPicker } from '@/features/customers/customer-picker'
import { formatPlate } from '@/features/customers/plate'
import { useCustomer } from '@/features/customers/use-customers'
import { useStaff } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatIsoDate, fromTallinn, toTallinn, todayInTallinn, weekdayOf } from '@/lib/tallinn-time'

/** /calendar/new and /calendar/:id */
export function AppointmentPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const appointment = useAppointment(id)

  if (!id) return isManager ? <AppointmentForm /> : <ErrorState messageKey="errors.forbidden" />
  if (appointment.isPending) return <FullPageSpinner />
  if (appointment.isError) return <ErrorState onRetry={() => void appointment.refetch()} />
  if (!appointment.data) return <ErrorState messageKey="errors.notFound" />
  return isManager ? (
    <AppointmentForm key={appointment.data.id} appointment={appointment.data} />
  ) : (
    <AppointmentReadOnly appointment={appointment.data} />
  )
}

function backTo(date: string) {
  return `/calendar?date=${date}`
}

function AppointmentForm({ appointment }: { appointment?: AppointmentWithDetails }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const save = useSaveAppointment(appointment?.id)
  const staff = useStaff()
  const catalog = useCatalog()

  const defaults: AppointmentValues = appointment
    ? toAppointmentValues(appointment)
    : {
        customerId: params.get('customer') ?? '',
        contactName: '',
        contactPhone: '',
        vehicleId: '',
        assignedTo: params.get('mechanic') ?? '',
        serviceId: '',
        title: params.get('title')?.slice(0, 200) ?? '',
        date: params.get('date') ?? todayInTallinn(),
        time: params.get('time') ?? '09:00',
        duration: '60',
        notes: '',
      }
  const { register, handleSubmit, control, setValue, formState } = useForm<AppointmentValues>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: defaults,
  })
  const { errors } = formState
  const [customerId, date, time, duration] = useWatch({ control, name: ['customerId', 'date', 'time', 'duration'] })
  const customer = useCustomer(customerId || undefined)
  const vehicles = customer.data?.vehicles
  const onlyVehicleId = vehicles?.length === 1 ? vehicles[0].id : null
  useEffect(() => {
    if (onlyVehicleId && !appointment) setValue('vehicleId', onlyVehicleId)
  }, [onlyVehicleId, appointment, setValue])

  const outside = (() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return false
    const start = toTallinn(fromTallinn(date, time)).minutes
    return isOutsideHours(weekdayOf(date), start, start + Number(duration))
  })()

  const durationOptions = [...new Set([...DURATIONS.map(String), duration])]
    .sort((a, b) => +a - +b)
    .map((m) => ({
      value: m,
      label: +m % 60 === 0 && +m >= 60 ? t('calendar.hours', { count: +m / 60 }) : t('calendar.minutes', { count: +m }),
    }))

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to={backTo(date)} />
      {appointment && <AppointmentActions appointment={appointment} />}
      {appointment && <OnlineInfo appointment={appointment} />}
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            {appointment ? t('calendar.editTitle') : t('calendar.newTitle')}
            {appointment && <StatusBadge status={appointment.status} />}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            onSubmit={handleSubmit((values) => save.mutate(values, { onSuccess: () => void navigate(backTo(values.date)) }))}
          >
            <FieldGroup>
              {save.error && <FormAlert variant="error" messageKey={errorToKey(save.error)} />}

              <Field>
                <FieldLabel>{t('calendar.fields.customer')}</FieldLabel>
                {customerId && customer.data ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                    <Link to={`/customers/${customerId}`} className="font-medium hover:underline">
                      {customer.data.name}
                    </Link>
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
              </Field>

              {!customerId && (
                <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
                  <p className="text-sm text-muted-foreground">{t('calendar.fields.orContact')}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="contactName"
                      label={t('calendar.fields.contactName')}
                      autoComplete="off"
                      errorKey={errors.contactName?.message}
                      {...register('contactName')}
                    />
                    <TextField
                      id="contactPhone"
                      type="tel"
                      optional
                      placeholder="+372 5123 4567"
                      label={t('calendar.fields.contactPhone')}
                      errorKey={errors.contactPhone?.message}
                      {...register('contactPhone')}
                    />
                  </div>
                </div>
              )}

              {customerId && vehicles && vehicles.length > 0 && (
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

              <SelectField
                id="serviceId"
                label={t('calendar.fields.service')}
                options={[
                  { value: '', label: t('calendar.fields.noService') },
                  ...(catalog.data ?? [])
                    .filter((c) => c.is_active)
                    .map((c) => ({ value: c.id, label: localized(c, i18n.language).name })),
                ]}
                {...register('serviceId', {
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    const c = catalog.data?.find((x) => x.id === e.target.value)
                    if (!c) return
                    setValue('title', localized(c, 'et').name)
                    if (c.duration_min) setValue('duration', String(c.duration_min))
                  },
                })}
              />
              <TextField
                id="title"
                optional
                label={t('calendar.fields.title')}
                placeholder={t('calendar.fields.titlePlaceholder')}
                errorKey={errors.title?.message}
                {...register('title')}
              />
              <SelectField
                id="assignedTo"
                label={t('calendar.fields.mechanic')}
                options={[
                  { value: '', label: t('calendar.unassigned') },
                  ...(staff.data ?? []).map((p) => ({ value: p.id, label: p.full_name })),
                ]}
                {...register('assignedTo')}
              />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <TextField id="date" type="date" label={t('calendar.fields.date')} errorKey={errors.date?.message} {...register('date')} />
                <TextField id="time" type="time" step={900} label={t('calendar.fields.time')} errorKey={errors.time?.message} {...register('time')} />
                <SelectField id="duration" label={t('calendar.fields.duration')} options={durationOptions} {...register('duration')} />
              </div>
              {outside && (
                <p className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <TriangleAlertIcon className="size-4 shrink-0" />
                  {t('calendar.outsideHours')}
                </p>
              )}
              <TextareaField id="notes" label={t('calendar.fields.notes')} errorKey={errors.notes?.message} {...register('notes')} />

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link to={backTo(date)}>{t('common.cancel')}</Link>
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

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation()
  return (
    <Badge variant={status === 'scheduled' ? 'default' : 'secondary'}>
      {t(`calendar.statuses.${status as AppointmentStatus}`)}
    </Badge>
  )
}

/** Customer arrived / didn't come / cancel / delete. */
function AppointmentActions({ appointment: a }: { appointment: AppointmentWithDetails }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const start = useStartOrderFromAppointment()
  const setStatus = useSetAppointmentStatus(a.id)
  const remove = useDeleteAppointment()
  const error = start.error ?? setStatus.error ?? remove.error
  const date = toTallinn(a.starts_at).date

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        {error && <FormAlert variant="error" messageKey={errorToKey(error)} />}
        {a.status === 'scheduled' && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              className="h-12 text-base sm:flex-1"
              disabled={start.isPending}
              onClick={() => start.mutate(a.id, { onSuccess: (orderId) => void navigate(`/orders/${orderId}`) })}
            >
              <ClipboardListIcon />
              {t('calendar.arrived')}
            </Button>
            <Button variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate('no_show')}>
              <UserXIcon />
              {t('calendar.noShow')}
            </Button>
            <Button variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate('cancelled')}>
              <XIcon />
              {t('calendar.cancel')}
            </Button>
          </div>
        )}
        {a.work_order_id && (
          <Button asChild className="self-start">
            <Link to={`/orders/${a.work_order_id}`}>
              <ClipboardListIcon />
              {t('calendar.openOrder')}
            </Link>
          </Button>
        )}
        {(a.status === 'cancelled' || a.status === 'no_show') && (
          <Button variant="outline" className="self-start" disabled={setStatus.isPending} onClick={() => setStatus.mutate('scheduled')}>
            <RotateCcwIcon />
            {t('calendar.reopen')}
          </Button>
        )}
        {a.status !== 'arrived' && (
          <ConfirmButton
            title={t('calendar.deleteTitle')}
            description={t('calendar.deleteDescription')}
            confirmLabel={t('customers.deleteConfirm')}
            disabled={remove.isPending}
            onConfirm={() => remove.mutate(a.id, { onSuccess: () => void navigate(backTo(date), { replace: true }) })}
          >
            <Trash2Icon />
            {t('calendar.delete')}
          </ConfirmButton>
        )}
      </CardContent>
    </Card>
  )
}

/** Mechanic: details only. */
function AppointmentReadOnly({ appointment: a }: { appointment: AppointmentWithDetails }) {
  const { t } = useTranslation()
  const start = toTallinn(a.starts_at)
  const phone = a.customer?.phone ?? a.contact_phone
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <BackLink to={backTo(start.date)} />
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            {a.title ?? t('calendar.editTitle')}
            <StatusBadge status={a.status} />
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <p className="font-medium">
            {formatIsoDate(start.date)} {start.time}–{toTallinn(a.ends_at).time}
          </p>
          <p>{a.customer?.name ?? a.contact_name}</p>
          {a.vehicle && (
            <p className="flex items-center gap-2">
              <LicensePlate plate={a.vehicle.plate} />
              {[a.vehicle.make, a.vehicle.model].filter(Boolean).join(' ')}
            </p>
          )}
          {phone && (
            <Button asChild className="self-start">
              <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                <PhoneIcon />
                {t('common.call')}
              </a>
            </Button>
          )}
          {a.car_text && !a.vehicle && <p>{a.car_text}</p>}
          {a.source === 'online' && <Badge variant="outline" className="self-start">{t('booking.online')}</Badge>}
          {a.notes && <p className="whitespace-pre-line text-muted-foreground">{a.notes}</p>}
          {a.work_order_id && (
            <Button asChild variant="outline" className="self-start">
              <Link to={`/orders/${a.work_order_id}`}>{t('calendar.openOrder')}</Link>
            </Button>
          )}
        </CardContent>
      </Card>
      <MechanicActions appointment={a} />
    </div>
  )
}

/** Mechanic: "customer arrived" (makes the order) or "did not come". Cancelling stays with owner/admin. */
function MechanicActions({ appointment: a }: { appointment: AppointmentWithDetails }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const start = useStartOrderFromAppointment()
  const attendance = useSetAttendance(a.id)
  const error = start.error ?? attendance.error
  if (a.status !== 'scheduled' && a.status !== 'no_show') return null
  // a colleague's booking: the order goes to that colleague, so stay here
  const mine = !a.assigned_to || a.assigned_to === user?.id

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        {error && <FormAlert variant="error" messageKey={errorToKey(error)} />}
        {a.status === 'scheduled' ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="h-12 text-base sm:flex-1"
              disabled={start.isPending}
              onClick={() => start.mutate(a.id, { onSuccess: (orderId) => mine && void navigate(`/orders/${orderId}`) })}
            >
              {start.isPending ? <Spinner /> : <ClipboardListIcon />}
              {t('calendar.arrived')}
            </Button>
            <Button variant="outline" className="h-12" disabled={attendance.isPending} onClick={() => attendance.mutate('no_show')}>
              <UserXIcon />
              {t('calendar.noShow')}
            </Button>
          </div>
        ) : (
          <Button variant="outline" className="self-start" disabled={attendance.isPending} onClick={() => attendance.mutate('scheduled')}>
            <RotateCcwIcon />
            {t('calendar.reopen')}
          </Button>
        )}
        {!mine && a.status === 'scheduled' && <p className="text-xs text-muted-foreground">{t('calendar.colleagueOrder')}</p>}
      </CardContent>
    </Card>
  )
}


/** What the visitor typed on the website (car, email) — not part of the edit form. */
function OnlineInfo({ appointment: a }: { appointment: AppointmentWithDetails }) {
  const { t } = useTranslation()
  const guest = !a.customer && !a.work_order_id && !!a.contact_name
  if (a.source !== 'online' && !a.car_text && !a.contact_email && !guest) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-dashed bg-background px-4 py-2 text-sm">
      {a.source === 'online' && <Badge variant="outline">{t('booking.online')}</Badge>}
      {a.car_text && (
        <span>
          <span className="text-muted-foreground">{t('booking.car')}:</span> {a.car_text}
        </span>
      )}
      {a.contact_email && (
        <a href={`mailto:${a.contact_email}`} className="hover:underline">
          {a.contact_email}
        </a>
      )}
      {guest && <p className="w-full text-muted-foreground">{t('calendar.guestHint')}</p>}
    </div>
  )
}
