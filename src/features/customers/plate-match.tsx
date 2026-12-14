import { ArrowRightLeftIcon, CarIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ConfirmButton } from '@/components/confirm-button'
import { FormAlert } from '@/components/form-alert'
import { LicensePlate } from '@/components/license-plate'
import { Button } from '@/components/ui/button'
import { errorToKey } from '@/lib/errors'

import { useMoveVehicle, usePlateLookup } from './use-plate-lookup'

/**
 * Under the plate field in the staff car form: shows the car if this plate
 * is already known, so it is opened or moved instead of typed in twice.
 */
export function PlateMatch(p: { plate: string; customerId: string; customerName: string; currentVehicleId?: string; onMoved: () => void }) {
  const { t, i18n } = useTranslation()
  const lookup = usePlateLookup(p.plate)
  const move = useMoveVehicle()
  const v = lookup.data
  if (!v || v.id === p.currentVehicleId) return null

  const sameCustomer = v.customer_id === p.customerId
  const km = v.mileage_km === null ? null : new Intl.NumberFormat(i18n.language === 'ru' ? 'ru-RU' : 'et-EE').format(v.mileage_km)
  return (
    <div className="flex flex-col gap-3 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <CarIcon className="size-4 text-amber-700" />
        {sameCustomer ? t('vehicles.match.sameCustomer') : t('vehicles.match.known')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <LicensePlate plate={v.plate} />
        <span>{[v.make, v.model, v.year].filter(Boolean).join(' ') || '—'}</span>
        {km && <span className="text-muted-foreground">· {km} km</span>}
        {!sameCustomer && v.customer && <span className="text-muted-foreground">· {t('vehicles.match.owner', { name: v.customer.name })}</span>}
      </div>
      {move.error && <FormAlert variant="error" messageKey={errorToKey(move.error)} />}
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link to={sameCustomer ? `/customers/${v.customer_id}/vehicles/${v.id}` : `/customers/${v.customer_id}`}>
            {sameCustomer ? t('vehicles.match.openCar') : t('vehicles.match.openCustomer')}
          </Link>
        </Button>
        {!sameCustomer && !p.currentVehicleId && (
          <ConfirmButton
            primary
            title={t('vehicles.match.moveTitle')}
            description={t('vehicles.match.moveText', { name: p.customerName })}
            confirmLabel={t('vehicles.match.move', { name: p.customerName })}
            disabled={move.isPending}
            onConfirm={() => move.mutate({ vehicleId: v.id, customerId: p.customerId }, { onSuccess: p.onMoved })}
          >
            <ArrowRightLeftIcon />
            {t('vehicles.match.move', { name: p.customerName })}
          </ConfirmButton>
        )}
      </div>
    </div>
  )
}
