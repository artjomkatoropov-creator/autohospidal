import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormAlert } from '@/components/form-alert'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { errorToKey } from '@/lib/errors'
import { eurosToCents, formatMoney } from '@/lib/format'
import type { TranslationKey } from '@/lib/i18n/types'
import { formatIsoDate, todayInTallinn } from '@/lib/tallinn-time'

import { useRates, useSetRate } from './use-pay'

/** Owner: hourly rate of a staff member, with history. */
export function RateCard({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation()
  const rates = useRates(userId)
  const setRate = useSetRate(userId)
  const [rate, setRateText] = useState('')
  const [from, setFrom] = useState(todayInTallinn())
  const [error, setError] = useState<TranslationKey | null>(null)
  const today = todayInTallinn()
  const current = rates.data?.find((r) => r.valid_from <= today)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const euros = Number(rate.replace(',', '.'))
    if (!rate.trim() || !Number.isFinite(euros) || euros < 0 || euros > 1000) return setError('pay.rateInvalid')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return setError('pay.rateInvalid')
    setError(null)
    setRate.mutate({ rateCents: eurosToCents(euros), validFrom: from }, { onSuccess: () => setRateText('') })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('pay.rateTitle')}</CardTitle>
        <CardDescription>{t('pay.rateHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm">
          {t('pay.rateNow')}{' '}
          <span className="text-lg font-semibold">
            {current ? `${formatMoney(current.hourly_rate_cents, i18n.language)} / ${t('units.hour')}` : t('pay.noRate')}
          </span>
        </p>
        <form noValidate onSubmit={submit} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <TextField id="rate" inputMode="decimal" label={t('pay.newRate')} placeholder="12,50" value={rate} onChange={(e) => setRateText(e.target.value)} />
            <TextField id="rate-from" type="date" label={t('pay.validFrom')} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          {(error || setRate.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(setRate.error)} />}
          <Button type="submit" size="sm" className="self-start" disabled={setRate.isPending}>
            {setRate.isPending && <Spinner />}
            {t('pay.saveRate')}
          </Button>
        </form>
        {(rates.data?.length ?? 0) > 0 && (
          <div className="text-sm">
            <p className="mb-1 font-medium">{t('pay.history')}</p>
            <ul className="flex flex-col gap-1 text-muted-foreground">
              {rates.data!.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span>{t('pay.fromDate', { date: formatIsoDate(r.valid_from) })}</span>
                  <span className="tabular-nums">{formatMoney(r.hourly_rate_cents, i18n.language)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
