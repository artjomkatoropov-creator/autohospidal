import type { ComponentProps } from 'react'

import { Field, FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

type SelectFieldProps = ComponentProps<typeof NativeSelect> & {
  id: string
  label: string
  options: readonly { value: string; label: string }[]
}

/** Label + native select (best on phones). */
export function SelectField({ id, label, options, ...props }: SelectFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} {...props}>
        {options.map((o) => (
          <NativeSelectOption key={o.value} value={o.value}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}
