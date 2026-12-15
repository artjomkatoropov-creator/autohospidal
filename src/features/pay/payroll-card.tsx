import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { formatHours } from '@/features/shifts/use-shifts'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

import { payRange, usePayroll } from './use-pay'

const PERIODS = ['month', 'lastMonth'] as const

/** Owner: hours and pay of all staff for a month. */
export function PayrollCard() {
  const { t, i18n } = useTranslation()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>('month')
  const [from, to] = payRange(period)
  const payroll = usePayroll(from, to)
  const rows = (payroll.data ?? []).filter((r) => r.minutes > 0 || r.rate_cents > 0)
  const total = rows.reduce((s, r) => s + r.earned_cents, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('pay.payrollTitle')}</CardTitle>
        <CardDescription>{t('pay.payrollHint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1" role="radiogroup">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn('rounded-md border px-3 py-1.5 text-sm', period === p ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary')}
            >
              {t(`pay.periods.${p}`)}
            </button>
          ))}
        </div>
        {payroll.isError ? (
          <ErrorState onRetry={() => void payroll.refetch()} />
        ) : payroll.isPending ? (
          <div className="flex justify-center p-4 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('pay.payrollEmpty')}</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {rows.map((r) => (
              <li key={r.user_id}>
                <Link to={`/staff/${r.user_id}`} className="flex items-center gap-3 py-2 hover:underline">
                  <span className="min-w-0 flex-1 truncate font-medium">{r.full_name}</span>
                  <span className="tabular-nums text-muted-foreground">{formatHours(r.minutes * 60_000)}</span>
                  <span className="w-24 text-right font-medium tabular-nums">{formatMoney(r.earned_cents, i18n.language)}</span>
                </Link>
              </li>
            ))}
            <li className="flex items-center justify-between py-2 font-semibold">
              <span>{t('pay.payrollTotal')}</span>
              <span className="tabular-nums">{formatMoney(total, i18n.language)}</span>
            </li>
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
