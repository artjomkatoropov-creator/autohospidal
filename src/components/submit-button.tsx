import type { ComponentProps } from 'react'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

type SubmitButtonProps = ComponentProps<typeof Button> & { isPending?: boolean }

/** Full-width submit button that shows a spinner and blocks double clicks. */
export function SubmitButton({ isPending, children, disabled, ...props }: SubmitButtonProps) {
  return (
    <Button type="submit" className="w-full" disabled={disabled || isPending} {...props}>
      {isPending && <Spinner />}
      {children}
    </Button>
  )
}
