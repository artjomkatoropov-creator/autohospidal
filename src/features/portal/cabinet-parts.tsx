import type { ReactNode } from 'react'

import { ErrorState } from '@/components/error-state'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'

/** Card with loading / error / empty states for cabinet lists. */
export function CabinetCard<T>(p: {
  title: ReactNode
  query: { isPending: boolean; isError: boolean; data: T[] | undefined; refetch: () => unknown }
  empty: string
  action?: ReactNode
  children: (items: T[]) => ReactNode
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>{p.title}</CardTitle>
        {p.action}
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {p.query.isError ? (
          <ErrorState onRetry={() => void p.query.refetch()} />
        ) : p.query.isPending || !p.query.data ? (
          <div className="flex justify-center p-4 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : p.query.data.length === 0 ? (
          <p className="text-muted-foreground">{p.empty}</p>
        ) : (
          p.children(p.query.data)
        )}
      </CardContent>
    </Card>
  )
}
