import logo from '@/assets/brand/logo.png'
import { cn } from '@/lib/utils'

/** Autohospidal logo (red/black, for light backgrounds). */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="Autohospidal"
      width={162}
      height={36}
      className={cn('h-8 w-auto select-none', className)}
      draggable={false}
    />
  )
}
