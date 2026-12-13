import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import type { TranslationKey } from '@/lib/i18n/types'

type TextareaFieldProps = ComponentProps<typeof Textarea> & {
  id: string
  label: string
  errorKey?: string
}

/** Label + optional multi-line text + translated validation error. */
export function TextareaField({ id, label, errorKey, ...props }: TextareaFieldProps) {
  const { t } = useTranslation()
  const error = errorKey ? t(errorKey as TranslationKey) : undefined
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>
        {label}
        <span className="font-normal text-muted-foreground">({t('common.optional')})</span>
      </FieldLabel>
      <Textarea id={id} rows={2} aria-invalid={!!error} {...props} />
      <FieldError>{error}</FieldError>
    </Field>
  )
}
