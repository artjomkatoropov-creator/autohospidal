import { LogOutIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

import { LanguageSwitcher } from '@/components/language-switcher'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/use-auth-actions'
import { useCurrentProfile } from '@/features/company/use-current-profile'

/** Main app shell: header with company, user, language and logout. */
export function AppLayout() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const signOut = useSignOut()

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{profile?.company?.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {profile?.full_name}
            {profile && <> · {t(`roles.${profile.role as 'owner' | 'admin' | 'mechanic'}`)}</>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Button
            variant="outline"
            size="sm"
            onClick={() => signOut.mutate()}
            disabled={signOut.isPending}
          >
            <LogOutIcon />
            <span className="sr-only sm:not-sr-only">{t('nav.logout')}</span>
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  )
}
