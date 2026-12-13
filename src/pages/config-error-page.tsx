import { useTranslation } from 'react-i18next'

import { AuthLayout } from '@/components/auth-layout'
import { FormAlert } from '@/components/form-alert'

/** Shown instead of the app when .env is missing or contains a secret key. */
export function ConfigErrorPage({ problem }: { problem: 'missing' | 'secret_key' }) {
  const { t } = useTranslation()
  return (
    <AuthLayout title={t('config.title')}>
      <FormAlert variant="error" messageKey={`config.${problem}`} />
    </AuthLayout>
  )
}
