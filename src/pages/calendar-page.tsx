import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { AppointmentBlock } from '@/features/appointments/appointment-block'
import {
  DAY_END_MIN,
  DAY_START_MIN,
  MECHANIC_COLORS,
  OPEN_FROM_MIN,
  OPEN_TO_MIN,
  SLOT_MIN,
  UNASSIGNED_COLOR,
} from '@/features/appointments/constants'
import { useAppointments, type AppointmentWithDetails } from '@/features/appointments/use-appointments'
import { useIsManager } from '@/features/company/use-role'
import { useStaff } from '@/features/orders/use-orders'
import {
  addDays,
  formatIsoDate,
  startOfWeek,
  todayInTallinn,
  toTallinn,
  weekdayOf,
} from '@/lib/tallinn-time'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'

const HOUR_PX = 56
const PX_PER_MIN = HOUR_PX / 60

export function CalendarPage() {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const wide = useMediaQuery('(min-width: 768px)')
  const [params, setParams] = useSearchParams()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : todayInTallinn()
  const mechanic = params.get('mechanic') ?? ''
  const staff = useStaff()

  const from = wide ? startOfWeek(date) : date
  const to = addDays(from, wide ? 7 : 1)
  const appointments = useAppointments(from, to)

  const colorOf = useMemo(() => {
    const ids = (staff.data ?? []).map((p) => p.id)
    return (id: string | null) => (id && ids.includes(id) ? MECHANIC_COLORS[ids.indexOf(id) % MECHANIC_COLORS.length] : UNASSIGNED_COLOR)
  }, [staff.data])

  const visible = (appointments.data ?? []).filter((a) => !mechanic || a.assigned_to === mechanic)

  const setParam = (next: Record<string, string>) => {
    const merged = { date, mechanic, ...next }
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), { replace: true })
  }
  const step = wide ? 7 : 1

  if (appointments.isError) return <ErrorState onRetry={() => void appointments.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('calendar.title')}
        subtitle={t('calendar.subtitle')}
        actions={
          isManager && (
            <Button asChild>
              <Link to={`/calendar/new?date=${date}${mechanic ? `&mechanic=${mechanic}` : ''}`}>
                <PlusIcon />
                {t('calendar.add')}
              </Link>
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={wide ? t('calendar.prevWeek') : t('calendar.prevDay')}
          onClick={() => setParam({ date: addDays(date, -step) })}
        >
          <ChevronLeftIcon />
        </Button>
        <Button variant="outline" onClick={() => setParam({ date: todayInTallinn() })}>
          {t('calendar.today')}
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label={wide ? t('calendar.nextWeek') : t('calendar.nextDay')}
          onClick={() => setParam({ date: addDays(date, step) })}
        >
          <ChevronRightIcon />
        </Button>
        <span className="font-medium">
          {wide
            ? t('calendar.week', { from: formatIsoDate(from), to: formatIsoDate(addDays(from, 6)) })
            : `${(t('calendar.weekdays', { returnObjects: true }) as string[])[weekdayOf(date)]} ${formatIsoDate(date)}`}
        </span>
        {isManager && (
          <NativeSelect
            className="ml-auto"
            value={mechanic}
            onChange={(e) => setParam({ mechanic: e.target.value })}
            aria-label={t('calendar.fields.mechanic')}
          >
            <NativeSelectOption value="">{t('calendar.allMechanics')}</NativeSelectOption>
            {(staff.data ?? []).map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>
                {p.full_name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </div>

      {/* Mechanic colors */}
      {isManager && (staff.data?.length ?? 0) > 1 && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {staff.data!.map((p) => (
            <span key={p.id} className="flex items-center gap-1.5">
              <span className={cn('size-3 rounded-sm border-l-4', colorOf(p.id))} />
              {p.full_name}
            </span>
          ))}
        </div>
      )}

      {!isManager && <p className="text-sm text-muted-foreground">{t('calendar.readOnly')}</p>}

      {appointments.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : wide ? (
        <WeekGrid from={from} appointments={visible} colorOf={colorOf} mechanic={mechanic} canBook={isManager} />
      ) : (
        <DayList appointments={visible} colorOf={colorOf} />
      )}
    </div>
  )
}

type ColorOf = (id: string | null) => string

function WeekGrid({
  from,
  appointments,
  colorOf,
  mechanic,
  canBook,
}: {
  from: string
  appointments: AppointmentWithDetails[]
  colorOf: ColorOf
  mechanic: string
  canBook: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const weekdays = t('calendar.weekdays', { returnObjects: true }) as string[]
  const today = todayInTallinn()

  const byDay = new Map<string, AppointmentWithDetails[]>()
  for (const a of appointments) {
    const d = toTallinn(a.starts_at).date
    byDay.set(d, [...(byDay.get(d) ?? []), a])
  }
  // Mon–Fri always; Sat/Sun only if something is booked
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d, i) => i < 5 || byDay.has(d))
  const hours = Array.from({ length: (DAY_END_MIN - DAY_START_MIN) / 60 }, (_, i) => DAY_START_MIN / 60 + i)
  const height = (DAY_END_MIN - DAY_START_MIN) * PX_PER_MIN

  function book(day: string, e: React.MouseEvent<HTMLDivElement>) {
    if (!canBook) return
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    const minutes = DAY_START_MIN + Math.floor(y / PX_PER_MIN / SLOT_MIN) * SLOT_MIN
    const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    void navigate(`/calendar/new?date=${day}&time=${time}${mechanic ? `&mechanic=${mechanic}` : ''}`)
  }

  return (
    <Card className="gap-0 overflow-x-auto py-0">
      <div className="grid min-w-[640px]" style={{ gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-b" />
        {days.map((d) => (
          <div
            key={d}
            className={cn('border-b border-l px-2 py-2 text-center text-sm', d === today && 'bg-primary/5 font-semibold text-primary')}
          >
            {weekdays[weekdayOf(d)]} {formatIsoDate(d).slice(0, 5)}
          </div>
        ))}

        <div className="relative" style={{ height }}>
          {hours.map((h) => (
            <span
              key={h}
              className="absolute right-1 -translate-y-1/2 text-[10px] text-muted-foreground"
              style={{ top: (h * 60 - DAY_START_MIN) * PX_PER_MIN }}
            >
              {h}:00
            </span>
          ))}
        </div>
        {days.map((d) => {
          const closed = weekdayOf(d) > 4
          return (
            <div
              key={d}
              className={cn('relative border-l', canBook && 'cursor-pointer', closed && 'bg-muted/60')}
              style={{ height }}
              onClick={(e) => book(d, e)}
              role="presentation"
            >
              {/* closed hours shading */}
              <div className="absolute inset-x-0 top-0 bg-muted/60" style={{ height: (OPEN_FROM_MIN - DAY_START_MIN) * PX_PER_MIN }} />
              <div
                className="absolute inset-x-0 bottom-0 bg-muted/60"
                style={{ height: (DAY_END_MIN - OPEN_TO_MIN) * PX_PER_MIN }}
              />
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute inset-x-0 border-t border-dashed border-border/70"
                  style={{ top: (h * 60 - DAY_START_MIN) * PX_PER_MIN }}
                />
              ))}
              {layout(byDay.get(d) ?? []).map(({ a, column, columns }) => {
                const start = Math.max(toTallinn(a.starts_at).minutes, DAY_START_MIN)
                const endParts = toTallinn(a.ends_at)
                const end = Math.min(endParts.date === d ? endParts.minutes : DAY_END_MIN, DAY_END_MIN)
                const top = (start - DAY_START_MIN) * PX_PER_MIN
                const h = Math.max((end - start) * PX_PER_MIN, 22)
                return (
                  <AppointmentBlock
                    key={a.id}
                    appointment={a}
                    colorClass={colorOf(a.assigned_to)}
                    compact={h < 40}
                    className="absolute z-10"
                    style={{
                      top,
                      height: h,
                      left: `calc(${(column / columns) * 100}% + 2px)`,
                      width: `calc(${100 / columns}% - 4px)`,
                    }}
                  />
                )
              })}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/** Side-by-side columns for bookings that overlap in time (different mechanics). */
function layout(items: AppointmentWithDetails[]) {
  const sorted = [...items].sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const result: { a: AppointmentWithDetails; column: number; columns: number }[] = []
  let group: { a: AppointmentWithDetails; column: number }[] = []
  let groupEnd = ''
  const flush = () => {
    const columns = Math.max(...group.map((g) => g.column)) + 1
    for (const g of group) result.push({ ...g, columns })
    group = []
    groupEnd = ''
  }
  for (const a of sorted) {
    if (group.length && a.starts_at >= groupEnd) flush()
    const used = new Set(group.filter((g) => g.a.ends_at > a.starts_at).map((g) => g.column))
    let column = 0
    while (used.has(column)) column++
    group.push({ a, column })
    if (a.ends_at > groupEnd) groupEnd = a.ends_at
  }
  if (group.length) flush()
  return result
}

function DayList({ appointments, colorOf }: { appointments: AppointmentWithDetails[]; colorOf: ColorOf }) {
  const { t } = useTranslation()
  if (appointments.length === 0) {
    return <p className="rounded-md border border-dashed p-8 text-center text-muted-foreground">{t('calendar.empty')}</p>
  }
  return (
    <div className="flex flex-col gap-2">
      {appointments.map((a) => (
        <div key={a.id} className="flex flex-col gap-0.5">
          <AppointmentBlock appointment={a} colorClass={colorOf(a.assigned_to)} className="py-2 text-sm" />
          {a.assignee && <span className="pl-2 text-xs text-muted-foreground">{a.assignee.full_name}</span>}
        </div>
      ))}
    </div>
  )
}
