import { BanknoteIcon, CalendarDaysIcon, CarFrontIcon, ChartColumnIcon, CircleDotIcon, ClipboardListIcon, ClockIcon, CoinsIcon, GlobeIcon, IdCardIcon, TruckIcon, HouseIcon, LogOutIcon, UserRoundIcon, PhoneIcon, StarIcon, UsersIcon, WrenchIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router'

import { BrandLogo } from '@/components/brand-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { ShiftChip, ShiftReminder } from '@/features/shifts/shift-reminder'
import { SiteLinkButton } from '@/features/site/site-link'
import type { TranslationKey } from '@/lib/i18n/types'
import { cn } from '@/lib/utils'

type Role = 'owner' | 'admin' | 'mechanic'
/** roles: who sees it (default all); desktopOnly: not in the 5-slot phone menu (reachable from home). */
type NavItem = { to: string; label: TranslationKey; icon: LucideIcon; end?: boolean; roles?: Role[]; desktopOnly?: boolean }

const NAV: NavItem[] = [
  { to: '/', label: 'nav.home', icon: HouseIcon, end: true },
  { to: '/calendar', label: 'nav.calendar', icon: CalendarDaysIcon },
  { to: '/orders', label: 'nav.orders', icon: ClipboardListIcon },
  { to: '/customers', label: 'nav.customers', icon: UsersIcon },
  { to: '/tires', label: 'nav.tires', icon: CircleDotIcon },
  { to: '/income', label: 'nav.income', icon: CoinsIcon, desktopOnly: true },
  { to: '/catalog', label: 'nav.catalog', icon: WrenchIcon, desktopOnly: true },
  { to: '/roadside', label: 'nav.roadside', icon: TruckIcon, desktopOnly: true },
  { to: '/rentals', label: 'nav.rentals', icon: CarFrontIcon, roles: ['owner', 'admin'], desktopOnly: true },
  { to: '/online-booking', label: 'nav.onlineBooking', icon: GlobeIcon, desktopOnly: true, roles: ['owner', 'admin'] },
  { to: '/debts', label: 'nav.debts', icon: BanknoteIcon, roles: ['owner', 'admin'], desktopOnly: true },
  { to: '/staff', label: 'nav.staff', icon: IdCardIcon, roles: ['owner'], desktopOnly: true },
  { to: '/reviews', label: 'nav.reviews', icon: StarIcon, roles: ['owner'], desktopOnly: true },
  { to: '/stats', label: 'nav.stats', icon: ChartColumnIcon, roles: ['owner'], desktopOnly: true },
]

/**
 * Main app shell in Autohospidal style: white header with logo,
 * dark side menu on desktop, bottom menu on phone.
 */
export function AppLayout() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const signOut = useSignOut()
  const nav = NAV.filter((item) => !item.roles || (profile && item.roles.includes(profile.role as Role)))

  return (
    <div className="min-h-svh bg-muted">
      <header className="sticky top-0 z-30 border-b bg-background">
        {/* Thin info bar like on autohospidal.ee */}
        <div className="hidden bg-sidebar text-sidebar-foreground md:block">
          <div className="flex justify-end gap-6 px-4 py-1 text-xs">
            <span className="flex items-center gap-1.5">
              <PhoneIcon className="size-3 text-primary" />
              {t('brand.phone')}
            </span>
            <span className="flex items-center gap-1.5">
              <ClockIcon className="size-3 text-primary" />
              {t('brand.hours')}
            </span>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="shrink-0" aria-label={t('nav.home')}>
            <BrandLogo className="h-7 md:h-8" />
          </Link>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link to="/me" className="hidden min-w-0 rounded-md px-2 py-1 text-right hover:bg-muted sm:block" title={t('nav.me')}>
              <p className="truncate text-sm font-medium">{profile?.full_name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {profile && t(`roles.${profile.role as 'owner' | 'admin' | 'mechanic'}`)}
                {profile?.company && <> · {profile.company.name}</>}
              </p>
            </Link>
            <Button asChild variant="outline" size="icon" className="sm:hidden">
              <Link to="/me" aria-label={t('nav.me')}>
                <UserRoundIcon />
              </Link>
            </Button>
            <ShiftChip />
            <SiteLinkButton className="hidden sm:inline-flex" />
            <LanguageSwitcher />
            <Button
              variant="outline"
              size="sm"
              onClick={() => signOut.mutate()}
              disabled={signOut.isPending}
              aria-label={t('nav.logout')}
            >
              <LogOutIcon />
              <span className="hidden lg:inline">{t('nav.logout')}</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="flex">
        <nav
          aria-label={t('nav.menu')}
          className="sticky top-[89px] hidden h-[calc(100svh-89px)] w-60 shrink-0 flex-col gap-1 bg-sidebar p-3 text-sidebar-foreground md:flex"
        >
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md border-l-4 px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-primary bg-sidebar-accent text-white'
                    : 'border-transparent text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-white',
                )
              }
            >
              <item.icon className="size-4" />
              {t(item.label)}
            </NavLink>
          ))}
        </nav>

        <main className="min-w-0 flex-1 p-4 pb-24 md:p-6 md:pb-6">
          <div className="mx-auto w-full max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ShiftReminder />

      <nav
        aria-label={t('nav.menu')}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {nav.filter((item) => !item.desktopOnly).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex min-w-0 flex-col items-center gap-1 border-t-2 py-2 text-[11px] font-medium',
                isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground',
              )
            }
          >
            <item.icon className="size-5" />
            {t(item.label)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
