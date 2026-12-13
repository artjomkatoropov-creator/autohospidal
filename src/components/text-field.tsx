import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { TranslationKey } from '@/lib/i18n/types'

type TextFieldProps = ComponentProps<typeof Input> & {
  id: string
  label: string
  /** Translation key from the validation schema (e.g. "validation.required"). */
  errorKey?: string
  hint?: string
  optional?: boolean
}

/** Label + input + hint + translated validation error. */
export function TextField({ id, label, errorKey, hint, optional, ...inputProps }: TextFieldProps) {
  const { t } = useTranslation()
  const error = errorKey ? t(errorKey as TranslationKey) : undefined
  const hintId = `${id}-hint`

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>
        {label}
        {optional && (
          <span className="font-normal text-muted-foreground">({t('common.optional')})</span>
        )}
      </FieldLabel>
      <Input
        id={id}
        aria-invalid={!!error}
        aria-describedby={hint ? hintId : undefined}
        {...inputProps}
      />
      {hint && !error && <FieldDescription id={hintId}>{hint}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  )
}
