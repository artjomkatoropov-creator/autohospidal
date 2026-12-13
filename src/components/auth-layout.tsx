import { ClockIcon, MapPinIcon, PhoneIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import building from '@/assets/brand/building.jpg'
import heroOil from '@/assets/brand/hero-oil.jpg'
import { BrandLogo } from '@/components/brand-logo'
import { LanguageSwitcher } from '@/components/language-switcher'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

type AuthLayoutProps = {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

/**
 * Login, signup, password and onboarding screens.
 * Desktop: photo of the workshop on the left, form on the right.
 * Phone: photo banner on top, form below.
 */
export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden lg:block">
        <img src={building} alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#071c1f] via-[#071c1f]/70 to-[#071c1f]/20" />
        <div className="relative flex h-full flex-col justify-end gap-6 p-10 text-white">
          <div className="h-1 w-16 bg-primary" />
          <div>
            <h2 className="text-3xl font-medium">{t('brand.tagline')}</h2>
            <p className="mt-2 text-white/80">{t('brand.since')}</p>
          </div>
          <BrandContacts />
        </div>
      </aside>

      <div className="flex min-h-svh flex-col bg-muted">
        <header className="flex items-center justify-between border-b bg-background px-4 py-3">
          <BrandLogo />
          <LanguageSwitcher />
        </header>

        {/* Phone: photo banner */}
        <div className="relative h-36 overflow-hidden lg:hidden">
          <img src={heroOil} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-[#071c1f]/40" />
          <p className="relative flex h-full items-end p-4 text-lg font-medium text-white">
            {t('brand.tagline')}
          </p>
        </div>

        <main className="flex flex-1 items-start justify-center px-4 pt-6 pb-10 sm:items-center">
          <Card className="w-full max-w-md border-t-4 border-t-primary">
            <CardHeader>
              <CardTitle className="text-xl">{title}</CardTitle>
              {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>
            <CardContent>{children}</CardContent>
            {footer && (
              <CardFooter className="flex-col gap-2 text-sm text-muted-foreground">{footer}</CardFooter>
            )}
          </Card>
        </main>

        <footer className="px-4 pb-6 text-center text-xs text-muted-foreground lg:hidden">
          {t('brand.address')} · {t('brand.phone')} · {t('brand.hours')}
        </footer>
      </div>
    </div>
  )
}

function BrandContacts() {
  const { t } = useTranslation()
  return (
    <ul className="flex flex-col gap-2 text-sm text-white/90">
      <li className="flex items-center gap-2">
        <MapPinIcon className="size-4 text-primary" />
        {t('brand.address')}
      </li>
      <li className="flex items-center gap-2">
        <PhoneIcon className="size-4 text-primary" />
        {t('brand.phone')}
      </li>
      <li className="flex items-center gap-2">
        <ClockIcon className="size-4 text-primary" />
        {t('brand.hours')}
      </li>
    </ul>
  )
}
