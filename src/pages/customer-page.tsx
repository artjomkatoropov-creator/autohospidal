import {
  Building2Icon,
  CalendarDaysIcon,
  CarIcon,
  CircleDotIcon,
  ClipboardListIcon,
  MailIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  Trash2Icon,
  UserIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LicensePlate } from '@/components/license-plate'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useCustomerAppointments } from '@/features/appointments/use-appointments'
import { SeasonBadge } from '@/features/tires/season-badge'
import { useCustomerTireSets } from '@/features/tires/use-tires'
import { useIsManager } from '@/features/company/use-role'
import type { CustomerKind, CustomerLanguage } from '@/features/customers/constants'
import { useCustomer, useDeleteCustomer } from '@/features/customers/use-customers'
import { formatOrderNumber } from '@/features/orders/format'
import { CustomerCabinetCard } from '@/features/customers/customer-cabinet-card'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { useCustomerOrders } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatDate, formatMoney } from '@/lib/format'
import { formatIsoDate, toTallinn } from '@/lib/tallinn-time'

export function CustomerPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const isManager = useIsManager()
  const customer = useCustomer(id)
  const remove = useDeleteCustomer()

  if (customer.isPending) return <FullPageSpinner />
  if (customer.isError) return <ErrorState onRetry={() => void customer.refetch()} />
  if (!customer.data) return <ErrorState messageKey="errors.notFound" />

  const c = customer.data
  const number = new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE')

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <BackLink to="/customers" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-md bg-primary text-white">
            {c.kind === 'company' ? <Building2Icon className="size-6" /> : <UserIcon className="size-6" />}
          </span>
          <div>
            <h1 className="text-2xl font-medium">{c.name}</h1>
            <p className="text-sm text-muted-foreground">
              {t(`customers.kinds.${c.kind as CustomerKind}`)}
              {c.reg_code && <> · {c.reg_code}</>}
            </p>
          </div>
        </div>
        {isManager && (
          <div className="flex gap-2">
            <Button asChild>
              <Link to={`/orders/new?customer=${c.id}`}>
                <ClipboardListIcon />
                {t('customers.newOrder')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={`/customers/${c.id}/edit`}>
                <PencilIcon />
                {t('common.edit')}
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* One-tap call / email on the phone */}
      {(c.phone || c.email) && (
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {c.phone && (
            <Button asChild>
              <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>
                <PhoneIcon />
                {t('common.call')}
              </a>
            </Button>
          )}
          {c.email && (
            <Button asChild variant="outline">
              <a href={`mailto:${c.email}`}>
                <MailIcon />
                {t('common.write')}
              </a>
            </Button>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('customers.contacts')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {!c.phone && !c.email && <p className="text-muted-foreground">{t('customers.noContacts')}</p>}
          {c.phone && (
            <p className="flex items-center gap-2">
              <PhoneIcon className="size-4 text-primary" />
              {c.phone}
            </p>
          )}
          {c.email && (
            <p className="flex items-center gap-2 break-all">
              <MailIcon className="size-4 shrink-0 text-primary" />
              {c.email}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <Badge variant="secondary">
              {t('customers.fields.language')}: {t(`customers.languages.${c.language as CustomerLanguage}`)}
            </Badge>
            <Badge variant={c.marketing_consent ? 'default' : 'outline'}>
              {c.marketing_consent && c.consent_at
                ? t('customers.consentSince', { date: formatDate(c.consent_at) })
                : t('customers.consentNo')}
            </Badge>
          </div>
          {c.notes && <p className="mt-2 whitespace-pre-line text-muted-foreground">{c.notes}</p>}
        </CardContent>
      </Card>

      {isManager && <CustomerCabinetCard customerId={c.id} email={c.email} />}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase">
            <CarIcon className="size-4" />
            {t('customers.vehiclesTitle')}
          </h2>
          {isManager && (
            <Button asChild size="sm" variant="outline">
              <Link to={`/customers/${c.id}/vehicles/new`}>
                <PlusIcon />
                {t('customers.addVehicle')}
              </Link>
            </Button>
          )}
        </div>
        {c.vehicles.length === 0 ? (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t('customers.noVehicles')}
          </p>
        ) : (
          <Card className="gap-0 divide-y py-0">
            {c.vehicles.map((v) => {
              const body = (
                <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <LicensePlate plate={v.plate} className="self-start sm:self-center" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">
                      {[v.make, v.model].filter(Boolean).join(' ') || '—'}
                      {v.year && <span className="font-normal text-muted-foreground"> · {v.year}</span>}
                    </p>
                    <p className="text-muted-foreground">
                      {[
                        v.mileage_km !== null && t('vehicles.mileageValue', { value: number.format(v.mileage_km) }),
                        v.vin && `VIN ${v.vin}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
              )
              return isManager ? (
                <Link
                  key={v.id}
                  to={`/customers/${c.id}/vehicles/${v.id}`}
                  className="block hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  {body}
                </Link>
              ) : (
                <div key={v.id}>{body}</div>
              )
            })}
          </Card>
        )}
      </section>

      <UpcomingAppointments customerId={c.id} />
      <CustomerTires customerId={c.id} />
      <OrderHistory customerId={c.id} />

      {isManager && (
        <div className="flex flex-col gap-2 border-t pt-4">
          {remove.error && <FormAlert variant="error" messageKey={errorToKey(remove.error)} />}
          <ConfirmButton
            title={t('customers.deleteTitle')}
            description={t('customers.deleteDescription')}
            confirmLabel={t('customers.deleteConfirm')}
            disabled={remove.isPending}
            onConfirm={() =>
              remove.mutate(c.id, { onSuccess: () => void navigate('/customers', { replace: true }) })
            }
          >
            <Trash2Icon />
            {t('customers.delete')}
          </ConfirmButton>
        </div>
      )}
    </div>
  )
}

function OrderHistory({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation()
  const orders = useCustomerOrders(customerId)
  if (!orders.data) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase">
        <ClipboardListIcon className="size-4" />
        {t('orders.history')}
      </h2>
      {orders.data.length === 0 ? (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t('orders.noHistory')}
        </p>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {orders.data.map((o) => (
            <Link
              key={o.id}
              to={`/orders/${o.id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-muted/50"
            >
              <span className="font-mono font-medium">{formatOrderNumber(o.number_year, o.number)}</span>
              <span className="text-muted-foreground">{formatDate(o.created_at)}</span>
              <OrderStatusBadge status={o.status} />
              <span className="truncate text-muted-foreground">{o.vehicle_label}</span>
              <span className="ml-auto font-semibold whitespace-nowrap">
                {formatMoney(o.total_gross_cents, i18n.language)}
              </span>
            </Link>
          ))}
        </Card>
      )}
    </section>
  )
}

function UpcomingAppointments({ customerId }: { customerId: string }) {
  const { t } = useTranslation()
  const appointments = useCustomerAppointments(customerId)
  if (!appointments.data?.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase">
        <CalendarDaysIcon className="size-4" />
        {t('calendar.upcoming')}
      </h2>
      <Card className="gap-0 divide-y py-0">
        {appointments.data.map((a) => {
          const start = toTallinn(a.starts_at)
          return (
            <Link key={a.id} to={`/calendar/${a.id}`} className="flex flex-wrap items-center gap-x-3 px-4 py-3 text-sm hover:bg-muted/50">
              <span className="font-medium">
                {formatIsoDate(start.date)} {start.time}
              </span>
              <span>{a.title}</span>
              {a.assignee && <span className="text-muted-foreground">{a.assignee.full_name}</span>}
            </Link>
          )
        })}
      </Card>
    </section>
  )
}

function CustomerTires({ customerId }: { customerId: string }) {
  const { t } = useTranslation()
  const sets = useCustomerTireSets(customerId)
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase">
          <CircleDotIcon className="size-4" />
          {t('tires.customerTitle')}
        </h2>
        <Button asChild variant="outline" size="sm">
          <Link to={`/tires/new?customer=${customerId}`}>
            <PlusIcon />
            {t('tires.add')}
          </Link>
        </Button>
      </div>
      {sets.data && sets.data.length > 0 && (
        <Card className="gap-0 divide-y py-0">
          {sets.data.map((s) => (
            <Link key={s.id} to={`/tires/${s.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-muted/50">
              {s.status === 'stored' ? (
                <span className="rounded bg-sidebar px-2 py-0.5 font-mono font-medium text-white">{s.location}</span>
              ) : (
                <span className="text-xs text-muted-foreground">{t('tires.statuses.returned')}</span>
              )}
              <SeasonBadge season={s.season} />
              <span className="text-muted-foreground">
                {[s.size, s.brand, `${s.quantity} ${t('tires.pcs')}`, s.with_rims && t('tires.withRims')].filter(Boolean).join(' · ')}
              </span>
            </Link>
          ))}
        </Card>
      )}
    </section>
  )
}
