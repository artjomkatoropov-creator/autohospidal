import type { ComponentProps } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/utils'

/** In-app link styled as text. */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn('font-medium text-foreground underline-offset-4 hover:underline', className)}
      {...props}
    />
  )
}
