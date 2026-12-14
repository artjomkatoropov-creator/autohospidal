import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ConfirmButtonProps = {
  /** Button that opens the dialog. */
  children: ReactNode
  title: string
  description: string
  confirmLabel: string
  /** Text of the "no, keep it" button when "Cancel" would be ambiguous. */
  cancelLabel?: string
  onConfirm: () => void
  disabled?: boolean
  /** Non-destructive action (e.g. "return to customer"): primary button, no red. */
  primary?: boolean
  className?: string
}

/** Action with an "Are you sure?" dialog (destructive by default). */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  disabled,
  primary,
  className,
}: ConfirmButtonProps) {
  const { t } = useTranslation()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={primary ? 'default' : 'outline'}
          className={cn(!primary && 'text-destructive', className)}
          disabled={disabled}
        >
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel ?? t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            className={primary ? undefined : 'bg-destructive text-white hover:bg-destructive/90'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
