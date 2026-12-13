import { useTranslation } from 'react-i18next'

import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useCurrentProfile } from '@/features/company/use-current-profile'

export function DashboardPage() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('dashboard.welcome', { name: profile?.full_name ?? '' })}</CardTitle>
        <CardDescription>{t('dashboard.intro')}</CardDescription>
      </CardHeader>
    </Card>
  )
}
