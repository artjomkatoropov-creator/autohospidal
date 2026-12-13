import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LanguageSwitcher } from '@/components/language-switcher'
import { SupabaseStatus } from '@/components/supabase-status'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatDate, formatMoney } from '@/lib/format'

export function HomePage() {
  const { t, i18n } = useTranslation()
  const [today] = useState(() => new Date())

  return (
    <div className="min-h-svh bg-background">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold">{t('app.name')}</h1>
          <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
        </div>
        <LanguageSwitcher />
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('home.setupTitle')}</CardTitle>
            <CardDescription>{t('home.setupDescription')}</CardDescription>
            <SupabaseStatus />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Input placeholder={t('home.searchPlaceholder')} />
            <Button>{t('home.primaryButton')}</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('home.formatTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{t('home.today')}</dt>
              <dd className="font-medium">{formatDate(today)}</dd>
              <dt className="text-muted-foreground">{t('home.sampleAmount')}</dt>
              <dd className="font-medium">{formatMoney(123450, i18n.language)}</dd>
            </dl>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
