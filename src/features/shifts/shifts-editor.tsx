import { PencilIcon, PlusIcon, TrashIcon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { TextField } from '@/components/text-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import type { TranslationKey } from '@/lib/i18n/types'
import { addDays, formatIsoDate, fromTallinn, todayInTallinn, toTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import { FORGOTTEN_MS, formatHours, shiftErrorKey, shiftMs, useDeleteShift, useNow, useSaveShift, useShifts, type Shift } from './use-shifts'

const PERIODS = ['month', 'lastMonth'] as const
type Period = (typeof PERIODS)[number]

function range(period: Period): [string, string] {
  const today = todayInTallinn()
  const monthStart = `${today.slice(0, 7)}-01`
  if (period === 'month') return [monthStart, today]
  const lastMonthEnd = addDays(monthStart, -1)
  return [`${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd]
}

/** Owner: one staff member's shifts — check, correct, add, delete. */
export function ShiftsEditor({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<Period>('month')
  const [editing, setEditing] = useState<Shift | 'new' | null>(null)
  const [from, to] = range(period)
  const shifts = useShifts(userId, from, to)
  const remove = useDeleteShift()
  const now = useNow(60_000)
  const total = (shifts.data ?? []).reduce((sum, s) => sum + shiftMs(s, now), 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('shifts.owner.title')}</CardTitle>
        <CardDescription>{t('shifts.owner.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1" role="radiogroup">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={period === p}
                onClick={() => setPeriod(p)}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-sm',
                  period === p ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary',
                )}
              >
                {t(`me.results.periods.${p}`)}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
            <PlusIcon />
            {t('shifts.owner.add')}
          </Button>
        </div>

        {editing === 'new' && <ShiftForm userId={userId} onDone={() => setEditing(null)} />}

        {shifts.isError ? (
          <ErrorState onRetry={() => void shifts.refetch()} />
        ) : shifts.isPending ? (
          <div className="flex justify-center p-4 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : shifts.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('shifts.owner.empty')}</p>
        ) : (
          <>
            <p className="text-sm">
              {t('shifts.owner.total')} <span className="font-semibold tabular-nums">{formatHours(total)}</span>
            </p>
            <ul className="flex flex-col divide-y rounded-md border text-sm">
              {shifts.data.map((s) =>
                editing !== 'new' && editing?.id === s.id ? (
                  <li key={s.id} className="p-3">
                    <ShiftForm userId={userId} shift={s} onDone={() => setEditing(null)} />
                  </li>
                ) : (
                  <ShiftRow key={s.id} shift={s} now={now} onEdit={() => setEditing(s)} onDelete={() => remove.mutate(s.id)} />
                ),
              )}
            </ul>
          </>
        )}
        {remove.isError && <FormAlert variant="error" messageKey={shiftErrorKey(remove.error)} />}
      </CardContent>
    </Card>
  )
}

function ShiftRow({ shift, now, onEdit, onDelete }: { shift: Shift; now: number; onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const start = toTallinn(shift.started_at)
  const end = shift.ended_at ? toTallinn(shift.ended_at) : null
  const ms = shiftMs(shift, now)
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
      <span className="w-24 font-medium">{formatIsoDate(start.date)}</span>
      <span className="tabular-nums">
        {start.time}–{end ? `${end.time}${end.date !== start.date ? ' (+1)' : ''}` : '…'}
      </span>
      <span className="font-semibold tabular-nums">{formatHours(ms)}</span>
      {!shift.ended_at && <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">{t('shifts.owner.running')}</Badge>}
      {!shift.ended_at && ms > FORGOTTEN_MS && (
        <span className="flex items-center gap-1 text-amber-700">
          <TriangleAlertIcon className="size-3.5" />
          {t('shifts.forgotten')}
        </span>
      )}
      {shift.edited_at && <Badge variant="outline">{t('shifts.owner.edited')}</Badge>}
      {shift.note && <span className="w-full text-xs text-muted-foreground sm:w-auto">{shift.note}</span>}
      <span className="ml-auto flex gap-1">
        <Button size="icon" variant="ghost" onClick={onEdit} aria-label={t('common.edit')}>
          <PencilIcon />
        </Button>
        <ConfirmButton
          title={t('shifts.owner.deleteTitle')}
          description={t('shifts.owner.deleteText')}
          confirmLabel={t('common.delete')}
          onConfirm={onDelete}
          className="size-9 px-0"
        >
          <TrashIcon />
          <span className="sr-only">{t('common.delete')}</span>
        </ConfirmButton>
      </span>
    </li>
  )
}

function ShiftForm({ userId, shift, onDone }: { userId: string; shift?: Shift; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveShift()
  const start = shift ? toTallinn(shift.started_at) : null
  const end = shift?.ended_at ? toTallinn(shift.ended_at) : null
  const [date, setDate] = useState(start?.date ?? todayInTallinn())
  const [from, setFrom] = useState(start?.time ?? '09:00')
  const [to, setTo] = useState(end?.time ?? (shift ? '' : '18:00'))
  const [note, setNote] = useState(shift?.note ?? '')
  const [error, setError] = useState<TranslationKey | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(from)) return setError('shifts.errors.invalid')
    if (!to && !shift) return setError('shifts.errors.endRequired')
    const startedAt = fromTallinn(date, from)
    // an end time earlier than the start means the shift went past midnight
    const endedAt = to ? fromTallinn(to > from ? date : addDays(date, 1), to) : null
    setError(null)
    save.mutate({ id: shift?.id, userId, startedAt, endedAt, note }, { onSuccess: onDone })
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3 rounded-md bg-muted/50 p-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextField id="shift-date" type="date" label={t('shifts.owner.date')} value={date} max={todayInTallinn()} onChange={(e) => setDate(e.target.value)} />
        <TextField id="shift-from" type="time" label={t('shifts.owner.from')} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField
          id="shift-to"
          type="time"
          label={t('shifts.owner.to')}
          hint={shift && !shift.ended_at ? t('shifts.owner.toRunningHint') : undefined}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <TextField id="shift-note" label={t('shifts.owner.note')} placeholder={t('shifts.owner.notePlaceholder')} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      {(error || save.error) && <FormAlert variant="error" messageKey={error ?? shiftErrorKey(save.error)} />}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending && <Spinner />}
          {t('common.save')}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}
