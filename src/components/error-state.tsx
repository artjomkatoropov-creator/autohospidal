import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import type { TranslationKey } from '@/lib/i18n/types'

type ErrorStateProps = { messageKey?: TranslationKey; onRetry?: () => void }

/** Full-page "something failed" message with an optional retry button. */
export function ErrorState({ messageKey = 'errors.loadFailed', onRetry }: ErrorStateProps) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
      <p className="text-destructive">{t(messageKey)}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}
