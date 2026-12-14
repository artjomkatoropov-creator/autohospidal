import { LogOutIcon, MapPinIcon, PhoneIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { BrandLogo } from '@/components/brand-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { useSignOut } from '@/features/auth/use-auth-actions'

import type { PortalInfo } from './use-portal'

/** Frame of the customer cabinet: logo, language, logout, company contacts. */
export function PortalLayout({ slug, info, children }: { slug: string; info?: PortalInfo | null; children: ReactNode }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const signOut = useSignOut()
  return (
    <div className="flex min-h-svh flex-col bg-muted">
      <header className="flex items-center justify-between gap-2 border-b bg-background px-4 py-3 print:hidden">
        <Link to={`/c/${slug}`} aria-label={info?.company.name}>
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          {user && (
            <Button variant="outline" size="sm" disabled={signOut.isPending} onClick={() => signOut.mutate()} aria-label={t('nav.logout')}>
              <LogOutIcon />
              <span className="hidden sm:inline">{t('nav.logout')}</span>
            </Button>
          )}
        </div>
      </header>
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
