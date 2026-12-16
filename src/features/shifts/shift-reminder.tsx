import { BellRingIcon, TimerIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { todayInTallinn, toTallinn } from '@/lib/tallinn-time'

import { formatHours, shiftMs, useMyOpenShift, useNow, useStopShift } from './use-shifts'

/** Hour (Tallinn time) when a running timer gets a reminder. */
// DEMO: temporarily 9–23 for the sales demo (normal: 18). Revert before release, see docs/launch-checklist.md.
const REMIND_AT_MINUTES = 23 * 60

/** Small "at work 3:05" pill in the header while the timer runs. */
export function ShiftChip() {
  const { t } = useTranslation()
  const open = useMyOpenShift()
  const now = useNow(30_000)
  if (!open.data) return null
  return (
    <Link
      to="/me"
      title={t('shifts.chip')}
      className="flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
    >
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
      </span>
      <TimerIcon className="hidden size-3.5 sm:block" />
      <span className="tabular-nums">{formatHours(shiftMs(open.data, now))}</span>
    </Link>
  )
}

/**
 * From 18:00 (or at once, if the timer runs since an earlier day) asks
 * "still at work?" — in the app, and as a system notification when allowed.
 * Works while the app is open; closed apps need push notifications (later).
 */
export function ShiftReminder() {
  const { t } = useTranslation()
  const open = useMyOpenShift()
  const stop = useStopShift()
  const now = useNow(60_000)
  const today = todayInTallinn()
  const key = `shift-reminder-${open.data?.id ?? ''}-${today}`
  const [dismissed, setDismissed] = useState<string | null>(() => readDismissed())

  const shift = open.data
  const overnight = !!shift && toTallinn(shift.started_at).date < today
  const due = !!shift && (overnight || toTallinn(new Date(now)).minutes >= REMIND_AT_MINUTES)
  const visible = due && dismissed !== key

  // one system notification per shift and day
  useEffect(() => {
    if (!visible || !('Notification' in window) || Notification.permission !== 'granted') return
    if (localStorage.getItem(`${key}-notified`)) return
    localStorage.setItem(`${key}-notified`, '1')
    try {
      new Notification(t('shifts.reminder.title'), { body: t(overnight ? 'shifts.reminder.overnight' : 'shifts.reminder.body'), tag: 'shift-reminder' })
    } catch {
      // some phones only allow notifications from a service worker: the banner is enough
    }
  }, [visible, key, t, overnight])

  if (!visible || !shift) return null

  function dismiss() {
    localStorage.setItem('shift-reminder-dismissed', key)
    setDismissed(key)
  }

  return (
    <div role="alert" className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-lg md:bottom-4">
      <div className="flex items-start gap-3">
        <BellRingIcon className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{t('shifts.reminder.title')}</p>
          <p className="text-sm">
            {t(overnight ? 'shifts.reminder.overnight' : 'shifts.reminder.body')} {t('shifts.reminder.elapsed', { hours: formatHours(shiftMs(shift, now)) })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={stop.isPending} onClick={() => stop.mutate(undefined, { onSuccess: dismiss })}>
              {stop.isPending && <Spinner />}
              {t('shifts.stop')}
            </Button>
            <Button size="sm" variant="outline" onClick={dismiss}>
              {t('shifts.reminder.later')}
            </Button>
          </div>
          {stop.isError && (
            <p className="mt-2 text-sm text-destructive">
              {t('shifts.errors.tooLong')}{' '}
              <Link to="/me" className="underline">
                {t('nav.me')}
              </Link>
            </p>
          )}
        </div>
        <button type="button" onClick={dismiss} className="rounded p-1 hover:bg-amber-100" aria-label={t('common.close')}>
          <XIcon className="size-4" />
        </button>
      </div>
    </div>
  )
}

function readDismissed(): string | null {
  try {
    return localStorage.getItem('shift-reminder-dismissed')
  } catch {
    return null
  }
}
