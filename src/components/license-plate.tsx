import { formatPlate } from '@/features/customers/plate'
import { cn } from '@/lib/utils'

/** Plate drawn like an Estonian number plate (blue EST strip). */
export function LicensePlate({ plate, className }: { plate: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-stretch overflow-hidden rounded border-2 border-foreground/80 bg-white font-mono text-sm leading-none font-semibold tracking-wider text-foreground',
        className,
      )}
    >
      <span className="flex w-4 items-end justify-center bg-[#003399] pb-0.5 text-[6px] font-bold tracking-normal text-white">
        EST
      </span>
      <span className="flex items-center px-1.5">{formatPlate(plate)}</span>
    </span>
  )
}
