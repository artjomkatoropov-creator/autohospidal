import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRightIcon, CarIcon, HandIcon, LockIcon, PackageIcon, PencilIcon, PrinterIcon, Trash2Icon, UserIcon, WrenchIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { CheckboxField } from '@/components/checkbox-field'
import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { LicensePlate } from '@/components/license-plate'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { FieldGroup } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { type Unit } from '@/features/catalog/constants'
import { useIsManager } from '@/features/company/use-role'
import { NEXT_STATUS, ORDER_STATUSES, type ItemType, type OrderStatus } from '@/features/orders/constants'
import { commonVatRate, formatOrderNumber, formatQuantity, lineGrossCents } from '@/features/orders/format'
import { ItemEditor } from '@/features/orders/item-editor'
import { PaymentCard } from '@/features/finance/payment-card'
import { OrderRentals } from '@/features/rentals/order-rentals'
import { NotifyCard } from '@/features/notifications/notify-card'
import { OrderStatusBadge } from '@/features/orders/order-status-badge'
import { OrderTotals } from '@/features/orders/order-totals'
import {
  orderDetailsSchema,
  toOrderDetailsRow,
  toOrderDetailsValues,
  type OrderDetailsValues,
} from '@/features/orders/schemas'
import { useDeleteItem, useDeleteOrder, useOrder, useStaff, useTakeOrder, useUpdateOrder, type OrderWithDetails } from '@/features/orders/use-orders'
import { errorToKey } from '@/lib/errors'
import { formatDateTime, formatMoney } from '@/lib/format'

export function OrderPage() {
  const { id } = useParams()
  const order = useOrder(id)

  if (order.isPending) return <FullPageSpinner />
  if (order.isError) return <ErrorState onRetry={() => void order.refetch()} />
  if (!order.data) return <ErrorState messageKey="errors.notFound" />
  return <OrderView order={order.data} />
}

function OrderView({ order }: { order: OrderWithDetails }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isManager = useIsManager()
  const remove = useDeleteOrder()
  const status = order.status as OrderStatus

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <BackLink to="/orders" />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 h-1 w-10 bg-primary" />
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-medium">
            <span className="font-mono">{formatOrderNumber(order.number_year, order.number)}</span>
            <OrderStatusBadge status={order.status} className="text-sm" />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('orders.created', { date: formatDateTime(order.created_at) })}
            {order.delivered_at && <> · {t('orders.deliveredAt', { date: formatDateTime(order.delivered_at) })}</>}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to={`/orders/${order.id}/print`}>
            <PrinterIcon />
            {t('common.print')}
          </Link>
        </Button>
      </div>

      {!isManager && !order.assignee && status !== 'delivered' ? (
        <TakeOrderCard orderId={order.id} />
      ) : (
        <StatusControl orderId={order.id} status={status} />
      )}
      <PaymentCard key={`${order.paid_at}-${order.due_date}`} order={order} />
      <NotifyCard order={order} open={status === 'ready'} />

      <Card className="gap-3 py-4">
        <CardContent className="flex flex-col gap-3 px-4 text-sm sm:flex-row sm:gap-8">
          <div className="flex items-start gap-2">
            <UserIcon className="mt-0.5 size-4 text-primary" />
            {order.customer ? (
              <Link to={`/customers/${order.customer.id}`} className="font-medium underline-offset-4 hover:underline">
                {order.customer.name}
                {order.customer.phone && (
                  <span className="block font-normal text-muted-foreground">{order.customer.phone}</span>
                )}
              </Link>
            ) : (
              <span className="text-muted-foreground">{t('orders.customerDeleted')}</span>
            )}
          </div>
          {(order.vehicle || order.vehicle_label) && (
            <div className="flex items-start gap-2">
              <CarIcon className="mt-0.5 size-4 text-primary" />
              <div className="flex flex-col gap-1">
                {order.vehicle && <LicensePlate plate={order.vehicle.plate} />}
                <span>{order.vehicle_label}</span>
                {order.vehicle?.vin && <span className="font-mono text-xs text-muted-foreground">VIN {order.vehicle.vin}</span>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ItemsCard order={order} />
      <OrderRentals order={order} />
      <DetailsCard order={order} />

      {isManager && status === 'accepted' && (
        <div className="flex flex-col gap-2 border-t pt-4">
          {remove.error && <FormAlert variant="error" messageKey={errorToKey(remove.error)} />}
          <ConfirmButton
            title={t('orders.deleteTitle')}
            description={t('orders.deleteDescription')}
            confirmLabel={t('customers.deleteConfirm')}
            disabled={remove.isPending}
            onConfirm={() => remove.mutate(order.id, { onSuccess: () => void navigate('/orders', { replace: true }) })}
          >
            <Trash2Icon />
            {t('orders.delete')}
          </ConfirmButton>
        </div>
      )}
    </div>
  )
}

/** Mechanic on a free order: take it to start working. */
function TakeOrderCard({ orderId }: { orderId: string }) {
  const { t } = useTranslation()
  const take = useTakeOrder()
  return (
    <Card className="gap-3 border-l-4 border-l-amber-400 py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        <p className="text-sm">{t('orders.free.hint')}</p>
        {take.error && <FormAlert variant="error" messageKey={take.error.message.includes('already taken') ? 'orders.free.taken' : errorToKey(take.error)} />}
        <Button className="h-12 text-base sm:self-start" disabled={take.isPending} onClick={() => take.mutate(orderId)}>
          {take.isPending ? <Spinner /> : <HandIcon />}
          {t('orders.free.take')}
        </Button>
      </CardContent>
    </Card>
  )
}

/** Big "next step" button (easy with a thumb) + choose any status. */
function StatusControl({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const { t } = useTranslation()
  const update = useUpdateOrder(orderId)
  const next = NEXT_STATUS[status]

  return (
    <Card className="gap-3 border-l-4 border-l-primary py-4">
      <CardContent className="flex flex-col gap-3 px-4 sm:flex-row sm:items-center">
        {next && (
          <Button
            className="h-12 flex-1 text-base"
            disabled={update.isPending}
            onClick={() => update.mutate({ status: next })}
          >
            {status === 'waiting_parts'
              ? t('orders.nextAction.resume')
              : t(`orders.nextAction.${next as Exclude<OrderStatus, 'accepted' | 'waiting_parts'>}`)}
            <ArrowRightIcon />
          </Button>
        )}
        <label className="flex items-center gap-2 text-sm sm:ml-auto">
          <span className="shrink-0 text-muted-foreground">{t('orders.changeStatus')}</span>
          <NativeSelect
            value={status}
            disabled={update.isPending}
            onChange={(e) => update.mutate({ status: e.target.value })}
            aria-label={t('orders.changeStatus')}
          >
            {ORDER_STATUSES.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {t(`orders.statuses.${s}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      </CardContent>
      {update.error && (
        <div className="px-4">
          <FormAlert variant="error" messageKey={errorToKey(update.error)} />
        </div>
      )}
    </Card>
  )
}

type Editing = { type: ItemType; itemId?: string } | null

function ItemsCard({ order }: { order: OrderWithDetails }) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState<Editing>(null)
  const removeItem = useDeleteItem()
  const locked = order.status === 'delivered'
  const money = (c: number) => formatMoney(c, i18n.language)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <WrenchIcon className="size-4 text-primary" />
          {t('orders.items')}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {removeItem.error && <FormAlert variant="error" messageKey={errorToKey(removeItem.error)} />}
        {order.items.length === 0 && !editing && <p className="text-sm text-muted-foreground">{t('orders.noItems')}</p>}

        {order.items.length > 0 && (
          <ul className="divide-y rounded-md border">
            {order.items.map((item) =>
              editing?.itemId === item.id ? (
                <li key={item.id} className="p-2">
                  <ItemEditor
                    orderId={order.id}
                    item={item}
                    type={item.type as ItemType}
                    onDone={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={item.id} className="flex items-start gap-3 px-3 py-2.5">
                  {item.type === 'service' ? (
                    <WrenchIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <PackageIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{item.name}</p>
                    <p className="text-muted-foreground">
                      {formatQuantity(Number(item.quantity), i18n.language)} {t(`units.${item.unit as Unit}`)} ×{' '}
                      {money(item.unit_price_cents)}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold whitespace-nowrap">
                    {money(lineGrossCents(Number(item.quantity), item.unit_price_cents))}
                  </span>
                  {!locked && (
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={t('common.edit')}
                        onClick={() => setEditing({ type: item.type as ItemType, itemId: item.id })}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        aria-label={t('common.delete')}
                        disabled={removeItem.isPending}
                        onClick={() => removeItem.mutate(item.id)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  )}
                </li>
              ),
            )}
          </ul>
        )}

        {editing && !editing.itemId && (
          <ItemEditor orderId={order.id} type={editing.type} onDone={() => setEditing(null)} />
        )}

        {locked ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LockIcon className="size-4" />
            {t('orders.locked')}
          </p>
        ) : (
          !editing && (
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button variant="outline" onClick={() => setEditing({ type: 'service' })}>
                <WrenchIcon />
                {t('orders.addService')}
              </Button>
              <Button variant="outline" onClick={() => setEditing({ type: 'part' })}>
                <PackageIcon />
                {t('orders.addPart')}
              </Button>
            </div>
          )
        )}

        <OrderTotals order={order} vatRate={commonVatRate(order.items)} />
      </CardContent>
    </Card>
  )
}

function DetailsCard({ order }: { order: OrderWithDetails }) {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const staff = useStaff()
  const update = useUpdateOrder(order.id)
  const { register, handleSubmit, control, formState, reset } = useForm<OrderDetailsValues>({
    resolver: zodResolver(orderDetailsSchema),
    values: toOrderDetailsValues(order),
  })
  const { errors, isDirty } = formState

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('orders.details')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          onSubmit={handleSubmit((values) =>
            update.mutate(toOrderDetailsRow(values, isManager), { onSuccess: () => reset(values) }),
          )}
        >
          <FieldGroup>
            {update.error && <FormAlert variant="error" messageKey={errorToKey(update.error)} />}
            <div className="grid gap-4 sm:grid-cols-2">
              {isManager ? (
                <SelectField
                  id="assignedTo"
                  label={t('orders.fields.assignedTo')}
                  options={[
                    { value: '', label: t('orders.fields.unassigned') },
                    ...(staff.data ?? []).map((p) => ({ value: p.id, label: p.full_name })),
                  ]}
                  {...register('assignedTo')}
                />
              ) : (
                <div className="text-sm">
                  <p className="font-medium">{t('orders.fields.assignedTo')}</p>
                  <p className="text-muted-foreground">{order.assignee?.full_name ?? t('orders.fields.unassigned')}</p>
                </div>
              )}
              <TextField
                id="mileage"
                optional
                inputMode="numeric"
                label={t('orders.fields.mileage')}
                errorKey={errors.mileage?.message}
                {...register('mileage')}
              />
            </div>
            {isManager ? (
              <TextareaField
                id="complaint"
                rows={3}
                label={t('orders.fields.complaint')}
                errorKey={errors.complaint?.message}
                {...register('complaint')}
              />
            ) : (
              order.complaint && (
                <div className="text-sm">
                  <p className="font-medium">{t('orders.fields.complaint')}</p>
                  <p className="whitespace-pre-line text-muted-foreground">{order.complaint}</p>
                </div>
              )
            )}
            <TextareaField
              id="notes"
              rows={3}
              label={t('orders.fields.notes')}
              errorKey={errors.notes?.message}
              {...register('notes')}
            />
            {isManager && (
              <CheckboxField control={control} name="returnOldParts" label={t('orders.fields.returnOldParts')} />
            )}
            {!isManager && order.return_old_parts && (
              <p className="text-sm font-medium text-primary">{t('orders.fields.returnOldParts')}</p>
            )}
            {isDirty && (
              <SubmitButton isPending={update.isPending} className="sm:w-auto sm:self-end">
                {t('common.save')}
              </SubmitButton>
            )}
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
