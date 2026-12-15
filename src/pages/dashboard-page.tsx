import { ArrowRightIcon, BanknoteIcon, CalendarDaysIcon, CarFrontIcon, ChartColumnIcon, CircleDotIcon, ClipboardListIcon, ClockIcon, CoinsIcon, MapPinIcon, PhoneIcon, TruckIcon, UserRoundIcon, UsersIcon, WrenchIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import building from '@/assets/brand/building.jpg'
import heroAlignment from '@/assets/brand/hero-alignment.jpg'
import { Card } from '@/components/ui/card'
import { useDebts } from '@/features/finance/use-finance'
import { useOpenRentals } from '@/features/rentals/use-rentals'
import { useRoadsideJobs } from '@/features/roadside/use-roadside'
import { useTireSets } from '@/features/tires/use-tires'
import { AppointmentBlock } from '@/features/appointments/appointment-block'
import { useAppointments } from '@/features/appointments/use-appointments'
import { useCatalog } from '@/features/catalog/use-catalog'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { PlateSearch } from '@/features/customers/plate-search'
import { useCustomerStats } from '@/features/customers/use-customer-stats'
import { useOrderCounts } from '@/features/orders/use-orders'
import { ShiftCard } from '@/features/shifts/shift-card'
import { isWorkshopOpen } from '@/lib/business-hours'
import { formatDate } from '@/lib/format'
import { addDays, todayInTallinn } from '@/lib/tallinn-time'

export function DashboardPage() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const catalog = useCatalog()
  const orderCounts = useOrderCounts()
  const open = isWorkshopOpen()
  const isManager = profile?.role === 'owner' || profile?.role === 'admin'
  const debts = useDebts(isManager)
  const tires = useTireSets('stored')
  const rentals = useOpenRentals(isManager)
  const roadside = useRoadsideJobs(true)
  const serviceCount = catalog.data?.filter((i) => i.is_active).length
  const today = todayInTallinn()
  const customerStats = useCustomerStats(addDays(today, -29), today, isManager)

  return (
    <div className="flex flex-col gap-6">
      {/* Hero banner like on autohospidal.ee */}
      <section className="relative overflow-hidden rounded-lg bg-sidebar text-white">
        <img src={heroAlignment} alt="" className="absolute inset-0 size-full object-cover object-right" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#071c1f] via-[#071c1f]/80 to-transparent" />
        <div className="relative flex min-h-48 flex-col justify-end gap-3 p-6 md:min-h-56 md:p-8">
          <div className="h-1 w-12 bg-primary" />
          <h1 className="text-2xl font-medium md:text-3xl">
            {t('dashboard.welcome', { name: profile?.full_name ?? '' })}
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/85">
            <span>{formatDate(new Date())}</span>
            <span className="flex items-center gap-1.5">
              <span
                className={`inline-block size-2 rounded-full ${open ? 'bg-emerald-400' : 'bg-primary'}`}
                aria-hidden
              />
              {open ? t('dashboard.openNow') : t('dashboard.closedNow')}
            </span>
          </p>
        </div>
      </section>

      <ShiftCard />

      <Card className="p-4 md:p-5">
        <PlateSearch />
      </Card>

      <TodayCard />

      <div className="grid gap-4 md:grid-cols-2">
        <NavTile to="/me" icon={UserRoundIcon} title={t('dashboard.meTile')} hint={t('dashboard.meTileHint')} />
        <NavTile to="/income" icon={CoinsIcon} title={t('pay.title')} hint={t('dashboard.incomeTileHint')} />
        <NavTile
          to="/orders"
          icon={ClipboardListIcon}
          title={t('dashboard.ordersTile')}
          hint={orderCounts.data ? t('dashboard.ordersTileHint', { count: orderCounts.data.active ?? 0 }) : undefined}
        />
        <NavTile
          to="/customers"
          icon={UsersIcon}
          title={t('dashboard.customersTile')}
          hint={
            customerStats.data
              ? t('dashboard.customersTileStats', {
                  total: customerStats.data.total,
                  cabinet: customerStats.data.with_cabinet,
                  new: customerStats.data.new,
                })
              : t('dashboard.customersTileHint')
          }
        />
        <NavTile
          to="/tires"
          icon={CircleDotIcon}
          title={t('dashboard.tiresTile')}
          hint={tires.data ? t('dashboard.tiresTileHint', { count: tires.data.length }) : undefined}
        />
        <NavTile
          to="/catalog"
          icon={WrenchIcon}
          title={t('dashboard.catalogTile')}
          hint={serviceCount === undefined ? undefined : t('dashboard.catalogTileHint', { count: serviceCount })}
        />
        {isManager && (
          <NavTile
            to="/debts"
            icon={BanknoteIcon}
            title={t('dashboard.debtsTile')}
            hint={
              debts.data
                ? debts.data.length > 0
                  ? t('dashboard.debtsTileHint', { count: debts.data.length })
                  : t('dashboard.debtsTileNone')
                : undefined
            }
          />
        )}
        <NavTile
          to="/roadside"
          icon={TruckIcon}
          title={t('dashboard.roadsideTile')}
          hint={
            roadside.data
              ? roadside.data.length > 0
                ? t('dashboard.roadsideTileHint', { count: roadside.data.length })
                : t('dashboard.roadsideTileNone')
              : undefined
          }
        />
        {isManager && (
          <NavTile
            to="/rentals"
            icon={CarFrontIcon}
            title={t('dashboard.rentalsTile')}
            hint={
              rentals.data
                ? (() => {
                    const out = rentals.data.filter((r) => r.status === 'active').length
                    return out > 0 ? t('dashboard.rentalsTileHint', { count: out }) : t('dashboard.rentalsTileNone')
                  })()
                : undefined
            }
          />
        )}
        {profile?.role === 'owner' && (
          <NavTile to="/stats" icon={ChartColumnIcon} title={t('dashboard.statsTile')} hint={t('dashboard.statsTileHint')} />
        )}

        <Card className="flex-row gap-0 overflow-hidden p-0">
          <img src={building} alt="" className="w-28 shrink-0 object-cover sm:w-36" />
          <div className="flex flex-col justify-center gap-2 p-4 text-sm">
            <p className="text-lg font-medium">{profile?.company?.name ?? t('brand.workshop')}</p>
            <p className="flex items-center gap-2 text-muted-foreground">
              <MapPinIcon className="size-4 text-primary" />
              {t('brand.address')}
            </p>
            <p className="flex items-center gap-2 text-muted-foreground">
              <PhoneIcon className="size-4 text-primary" />
              {t('brand.phone')}
            </p>
            <p className="flex items-center gap-2 text-muted-foreground">
              <ClockIcon className="size-4 text-primary" />
              {t('brand.hours')}
            </p>
          </div>
        </Card>
      </div>

      <p className="text-sm text-muted-foreground">{t('dashboard.intro')}</p>
    </div>
  )
}

function NavTile({ to, icon: Icon, title, hint }: { to: string; icon: LucideIcon; title: string; hint?: string }) {
  return (
    <Link to={to} className="group">
      <Card className="h-full gap-3 border-l-4 border-l-primary p-5 transition-shadow group-hover:shadow-md">
        <div className="flex items-center justify-between">
          <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="size-5" />
          </span>
          <ArrowRightIcon className="size-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </div>
        <div>
          <p className="text-lg font-medium">{title}</p>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      </Card>
    </Link>
  )
}

function TodayCard() {
  const { t } = useTranslation()
  const today = todayInTallinn()
  const appointments = useAppointments(today, addDays(today, 1))
  const active = (appointments.data ?? []).filter((a) => a.status === 'scheduled' || a.status === 'arrived')
  return (
    <Card className="gap-3 p-4 md:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase">
          <CalendarDaysIcon className="size-4" />
          {t('dashboard.todayTitle')}
        </h2>
        <Link to="/calendar" className="text-sm text-muted-foreground hover:text-foreground">
          {t('dashboard.openCalendar')} →
        </Link>
      </div>
      {appointments.data && active.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('dashboard.todayEmpty')}</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {active.slice(0, 6).map((a) => (
          <AppointmentBlock key={a.id} appointment={a} colorClass="border-l-primary bg-background" className="py-2 text-sm" />
        ))}
      </div>
    </Card>
  )
}
