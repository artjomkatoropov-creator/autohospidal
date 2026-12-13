import { BanknoteIcon, CreditCardIcon, LandmarkIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { FormAlert } from '@/components/form-alert'
import { Button } from '@/components/ui/button'
import { errorToKey } from '@/lib/errors'

import { PAYMENT_METHODS, useUpdatePayment, type PaymentMethod } from './use-finance'

const ICONS: Record<PaymentMethod, typeof BanknoteIcon> = {
  cash: BanknoteIcon,
  card: CreditCardIcon,
  transfer: LandmarkIcon,
}

/** "Paid: cash / card / transfer" — one tap marks the order paid now. */
export function PaymentButtons({ orderId, compact }: { orderId: string; compact?: boolean }) {
  const { t } = useTranslation()
  const update = useUpdatePayment()
  return (
    <div className="flex flex-col gap-2">
      {update.error && <FormAlert variant="error" messageKey={errorToKey(update.error)} />}
      <div className="flex flex-wrap items-center gap-2">
        {!compact && <span className="text-sm text-muted-foreground">{t('finance.markPaid')}</span>}
        {PAYMENT_METHODS.map((m) => {
          const Icon = ICONS[m]
          return (
            <Button
              key={m}
              size="sm"
              variant="outline"
              disabled={update.isPending}
              onClick={() =>
                update.mutate({ orderId, patch: { paid_at: new Date().toISOString(), payment_method: m } })
              }
            >
              <Icon />
              {t(`finance.methods.${m}`)}
            </Button>
          )
        })}
      </div>
    </div>
  )
}
