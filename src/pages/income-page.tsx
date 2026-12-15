import { useTranslation } from 'react-i18next'

import { PageHeader } from '@/components/page-header'
import { useAuth } from '@/features/auth/auth-context'
import { EarningsView } from '@/features/pay/earnings-view'

/** /income — every staff member: my hours, pay and done work. */
export function IncomePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  if (!user) return null
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('pay.title')} subtitle={t('pay.subtitle')} />
      <EarningsView userId={user.id} />
    </div>
  )
}
