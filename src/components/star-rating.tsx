import { StarIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/** Read-only stars, e.g. 4.3 → four full, one empty (rounded). */
export function Stars({ value, className, label }: { value: number; className?: string; label?: string }) {
  const full = Math.round(value)
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} role="img" aria-label={label ?? `${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} className={cn('size-4', n <= full ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
      ))}
    </span>
  )
}

/** 1–5 star picker with big touch targets. */
export function StarInput({ value, onChange, label, id }: { value: number; onChange: (v: number) => void; label: string; id: string }) {
  return (
    <div role="radiogroup" aria-labelledby={id} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${label}: ${n} / 5`}
          onClick={() => onChange(n)}
          className="rounded-md p-1 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-primary"
        >
          <StarIcon className={cn('size-8', n <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
        </button>
      ))}
    </div>
  )
}
