import { HouseIcon, LogOutIcon, WrenchIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet } from 'react-router'

import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import type { TranslationKey } from '@/lib/i18n/types'
import { cn } from '@/lib/utils'

type NavItem = { to: string; label: TranslationKey; icon: LucideIcon; end?: boolean }

const NAV: NavItem[] = [
  { to: '/', label: 'nav.home', icon: HouseIcon, end: true },
  { to: '/catalog', label: 'nav.catalog', icon: WrenchIcon },
]

/**
 * Main app shell. Desktop: header + left menu. Phone: header + bottom menu
 * (easy to reach with a thumb).
 */
export function AppLayout() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const signOut = useSignOut()

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b bg-background px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{profile?.company?.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {profile?.full_name}
            {profile && <> · {t(`roles.${profile.role as 'owner' | 'admin' | 'mechanic'}`)}</>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher />
          <Button
            variant="outline"
            size="sm"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
            aria-label={t('nav.logout')}
          >
            <LogOutIcon />
            <span className="hidden sm:inline">{t('nav.logout')}</span>
          </Button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl">
        <nav
          aria-label={t('nav.menu')}
          className="sticky top-[65px] hidden h-[calc(100svh-65px)] w-56 shrink-0 flex-col gap-1 p-3 md:flex"
        >
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
                  isActive ? 'bg-background shadow-sm' : 'text-muted-foreground hover:bg-background/60',
                )
              }
            >
              <item.icon className="size-4" />
              {t(item.label)}
            </NavLink>
          ))}
        </nav>

        <main className="min-w-0 flex-1 p-4 pb-24 md:pb-4">
          <Outlet />
        </main>
      </div>

      <nav
        aria-label={t('nav.menu')}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-2 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 py-2 text-xs font-medium',
                isActive ? 'text-foreground' : 'text-muted-foreground',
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
