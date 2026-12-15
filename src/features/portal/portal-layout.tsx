import { LayoutDashboardIcon, LogOutIcon, MapPinIcon, PhoneIcon, UserRoundIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { BrandLogo } from '@/components/brand-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { useCurrentProfile } from '@/features/company/use-current-profile'

import type { PortalInfo } from './use-portal'

/**
 * Top bar of the public pages: logo (→ home page), language, and
 * "My cabinet" / "Log in"; logout when someone is logged in.
 */
export function PortalHeader({ slug, accountsEnabled = true }: { slug: string; accountsEnabled?: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const signOut = useSignOut()
  const { pathname } = useLocation()
  const inCabinet = pathname.startsWith(`/c/${slug}/me`) || pathname.startsWith(`/c/${slug}/orders`)
  const onAuthPage = pathname.endsWith('/login') || pathname.endsWith('/signup')
  // Staff looking at the site: way back to the CRM instead of a cabinet
  const profile = useCurrentProfile()
  const isStaff = !!user && !!profile.data
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background px-4 py-3 print:hidden">
      <Link to={`/c/${slug}`} aria-label={t('site.home')}>
        <BrandLogo />
      </Link>
      <div className="flex items-center gap-2">
        <LanguageSwitcher />
        {isStaff && (
          <Button asChild size="sm">
            <Link to="/">
              <LayoutDashboardIcon />
              <span className="hidden sm:inline">{t('site.toCrm')}</span>
            </Link>
          </Button>
        )}
        {!isStaff && accountsEnabled && !inCabinet && !onAuthPage && (
          <Button asChild size="sm" variant={user ? 'default' : 'outline'}>
            <Link to={user ? `/c/${slug}/me` : `/c/${slug}/login`}>
              <UserRoundIcon />
              <span className="hidden sm:inline">{user ? t('portal.myCabinet') : t('site.login')}</span>
            </Link>
          </Button>
        )}
        {user && (
          <Button variant="outline" size="sm" disabled={signOut.isPending} onClick={() => signOut.mutate()} aria-label={t('nav.logout')}>
            <LogOutIcon />
            <span className="hidden sm:inline">{t('nav.logout')}</span>
          </Button>
        )}
      </div>
    </header>
  )
}

/** Frame of the customer cabinet: header, page, company contacts. */
export function PortalLayout({ slug, info, children }: { slug: string; info?: PortalInfo | null; children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-muted">
      <PortalHeader slug={slug} accountsEnabled={info?.accounts_enabled} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 pb-12">{children}</main>
      {info && (
        <footer className="border-t bg-background px-4 py-4 text-sm text-muted-foreground print:hidden">
          <div className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-1">
            <span className="font-medium text-foreground">{info.company.name}</span>
            {info.company.address && (
              <span className="flex items-center gap-1">
                <MapPinIcon className="size-4 text-primary" />
                {info.company.address}
              </span>
            )}
            {info.company.phone && (
              <a href={`tel:${info.company.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1 hover:underline">
                <PhoneIcon className="size-4 text-primary" />
                {info.company.phone}
              </a>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}
