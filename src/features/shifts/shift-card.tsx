import { LogInIcon, LogOutIcon, TimerIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/features/auth/auth-context'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { formatIsoDate, todayInTallinn, toTallinn } from '@/lib/tallinn-time'
import { cn } from '@/lib/utils'

import {
  FORGOTTEN_MS,
  formatHours,
  shiftErrorKey,
  shiftMs,
  useMyOpenShift,
  useNow,
  useOpenShifts,
  useShifts,
  useStartShift,
  useStopShift,
} from './use-shifts'

/** "I'm at work" / "Leaving" timer of the logged-in staff member (+ owner: who is at work now). */
export function ShiftCard() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { data: profile } = useCurrentProfile()
  const today = todayInTallinn()
  const open = useMyOpenShift()
  const todays = useShifts(user?.id, today, today)
  const start = useStartShift()
  const stop = useStopShift()
  const now = useNow(1000)

  if (open.isError) return <ErrorState onRetry={() => void open.refetch()} />

  const running = open.data
  const doneToday = (todays.data ?? []).filter((s) => s.ended_at).reduce((sum, s) => sum + shiftMs(s), 0)
  const elapsed = running ? shiftMs(running, now) : 0
  const seconds = String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')
  const error = start.error ?? stop.error

  function sinceText(startedAt: string) {
    const s = toTallinn(startedAt)
    return s.date === today ? t('shifts.atWorkSince', { time: s.time }) : t('shifts.atWorkSinceDate', { date: formatIsoDate(s.date), time: s.time })
  }

  function onStart() {
    // ask once, so the 18:00 reminder can also show as a system notification
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
    start.mutate(undefined)
  }

  return (
    <Card className={cn('border-l-4', running ? 'border-l-emerald-500' : 'border-l-primary')}>
      <CardContent className="flex flex-col gap-4">
        {open.isPending ? (
          <div className="flex justify-center p-2 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-md',
                  running ? 'bg-emerald-100 text-emerald-700' : 'bg-primary/10 text-primary',
                )}
              >
                <TimerIcon className="size-5" />
              </span>
              <div>
                {running ? (
                  <>
                    <p className="text-sm text-muted-foreground">{sinceText(running.started_at)}</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums" aria-live="off">
                      {formatHours(elapsed)}
                      <span className="text-base text-muted-foreground">:{seconds}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-medium">{t('shifts.notAtWork')}</p>
                    <p className="text-sm text-muted-foreground">{t('shifts.hint')}</p>
                  </>
                )}
                {doneToday > 0 && <p className="text-xs text-muted-foreground">{t('shifts.todayDone', { hours: formatHours(doneToday) })}</p>}
              </div>
            </div>
            {running ? (
              <Button size="lg" variant="outline" disabled={stop.isPending} onClick={() => stop.mutate(undefined)} className="sm:min-w-40">
                {stop.isPending ? <Spinner /> : <LogOutIcon />}
                {t('shifts.stop')}
              </Button>
            ) : (
              <Button size="lg" disabled={start.isPending} onClick={onStart} className="sm:min-w-40">
                {start.isPending ? <Spinner /> : <LogInIcon />}
                {t('shifts.start')}
              </Button>
            )}
          </div>
        )}
        {running && elapsed > FORGOTTEN_MS && (
          <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
            {t('shifts.overnight')}
          </p>
        )}
        {error && <FormAlert variant="error" messageKey={shiftErrorKey(error)} />}
        {profile?.role === 'owner' && <AtWorkNow />}
      </CardContent>
    </Card>
  )
}

function AtWorkNow() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const open = useOpenShifts(true)
  const now = useNow(60_000)
  const others = (open.data ?? []).filter((s) => s.user_id !== user?.id)
  if (open.isPending || open.isError) return null
  return (
    <div className="border-t pt-3 text-sm">
      <p className="mb-2 font-medium">{t('shifts.nowAtWork')}</p>
      {others.length === 0 ? (
        <p className="text-muted-foreground">{t('shifts.nobody')}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {others.map((s) => {
            const ms = shiftMs(s, now)
            return (
              <li key={s.id}>
                <Link to={`/staff/${s.user_id}`} className="flex items-center gap-2 hover:underline">
                  <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
                  <span className="font-medium">{s.person?.full_name}</span>
                  <span className="text-muted-foreground">
                    {t('shifts.since', { time: toTallinn(s.started_at).time })} · {formatHours(ms)}
                  </span>
                  {ms > FORGOTTEN_MS && <span className="text-amber-700">· {t('shifts.forgotten')}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
