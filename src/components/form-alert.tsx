import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { TranslationKey } from '@/lib/i18n/types'

type FormAlertProps =
  | { variant: 'error'; messageKey: TranslationKey; title?: string }
  | { variant: 'success'; title: string; message: string }

/** Error or success message shown at the top of a form. */
export function FormAlert(props: FormAlertProps) {
  const { t } = useTranslation()

  if (props.variant === 'error') {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        {props.title && <AlertTitle>{props.title}</AlertTitle>}
        <AlertDescription>{t(props.messageKey)}</AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert>
      <CircleCheckIcon />
      <AlertTitle>{props.title}</AlertTitle>
      <AlertDescription>{props.message}</AlertDescription>
    </Alert>
  )
}
