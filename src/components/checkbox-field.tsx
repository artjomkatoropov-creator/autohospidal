import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form'

import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'

type CheckboxFieldProps<T extends FieldValues> = {
  control: Control<T>
  name: FieldPathByValue<T, boolean>
  label: string
  hint?: string
}

/** Checkbox bound to a boolean form field. */
export function CheckboxField<T extends FieldValues>({ control, name, label, hint }: CheckboxFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <Checkbox
            id={name}
            checked={field.value}
            onCheckedChange={(v) => field.onChange(v === true)}
            onBlur={field.onBlur}
            ref={field.ref}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor={name} className="font-normal">
              {label}
            </FieldLabel>
            {hint && <FieldDescription>{hint}</FieldDescription>}
          </div>
        </Field>
      )}
    />
  )
}
