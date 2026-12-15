import { UserRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

import { PORTAL_SLUG } from './portal-slug'


/**
 * Shown instead of "create your car service" when company sign-up is closed:
 * staff join by invitation, customers go to the customer cabinet.
 */
export function ClosedSignupNotice({ to }: { to: 'signup' | 'cabinet' }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground">{t('staff.signupClosedStaff')}</p>
      {PORTAL_SLUG && (
        <div className="flex flex-col gap-2 rounded-md border p-4">
          <p className="font-medium">{t('staff.areYouCustomer')}</p>
          <p className="text-sm text-muted-foreground">{t('staff.customerHint')}</p>
          <Button asChild className="self-start">
            <Link to={to === 'signup' ? `/c/${PORTAL_SLUG}/signup` : `/c/${PORTAL_SLUG}/me`}>
              <UserRoundIcon />
              {t('staff.toCustomerCabinet')}
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
}
