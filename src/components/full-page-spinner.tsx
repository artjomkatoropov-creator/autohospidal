import { useTranslation } from 'react-i18next'

import { Spinner } from '@/components/ui/spinner'

export function FullPageSpinner() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-svh items-center justify-center gap-2 text-muted-foreground">
      <Spinner className="size-5" />
      <span>{t('common.loading')}</span>
    </div>
  )
}
