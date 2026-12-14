import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/use-auth-actions'

/** Staff member whose access the owner turned off. */
export function AccessDisabledPage() {
  const { t } = useTranslation()
  const signOut = useSignOut()
  return (
    <AuthLayout title={t('staff.disabled.title')} description={t('staff.disabled.text')}>
      <Button variant="outline" className="w-full" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('nav.logout')}
      </Button>
    </AuthLayout>
  )
}
