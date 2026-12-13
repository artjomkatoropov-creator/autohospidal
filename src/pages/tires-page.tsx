import { PlusIcon, SearchIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { normalizePlate } from '@/features/customers/plate'
import { SeasonBadge } from '@/features/tires/season-badge'
import { SeasonReminders } from '@/features/tires/season-reminders'
import { useTireSets, type TireSetWithDetails } from '@/features/tires/use-tires'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'

const TABS = ['stored', 'reminders', 'returned'] as const
type Tab = (typeof TABS)[number]

/** Tire hotel: what is stored where, seasonal reminders, history. */
export function TiresPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.includes(params.get('tab') as Tab) ? (params.get('tab') as Tab) : 'stored'
  const [search, setSearch] = useState('')
  const stored = useTireSets('stored')
  const returned = useTireSets('returned')
  const current = tab === 'returned' ? returned : stored

  const q = search.trim().toLowerCase()
  const plateQ = normalizePlate(search)
  const matches = (s: TireSetWithDetails) =>
    !q ||
    [s.location, s.customer?.name, s.size, s.brand].some((v) => v?.toLowerCase().includes(q)) ||
    (plateQ !== '' && !!s.vehicle?.plate.includes(plateQ))
  const list = (current.data ?? []).filter(matches)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('tires.title')}
        subtitle={t('tires.subtitle')}
        actions={
          <Button asChild>
            <Link to="/tires/new">
              <PlusIcon />
              {t('tires.add')}
            </Link>
          </Button>
        }
      />

      <div className="flex gap-1 overflow-x-auto border-b [scrollbar-width:none]">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setParams(k === 'stored' ? {} : { tab: k }, { replace: true })}
            className={cn(
              'shrink-0 border-b-2 px-3 py-2 text-sm font-medium',
              tab === k ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`tires.tabs.${k}`)}
            {k === 'stored' && stored.data && <span className="ml-1.5 text-xs">({stored.data.length})</span>}
          </button>
        ))}
      </div>

      {tab !== 'reminders' && (
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            className="pl-9"
            placeholder={t('tires.searchPlaceholder')}
            aria-label={t('tires.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {current.isError ? (
        <ErrorState onRetry={() => void current.refetch()} />
      ) : current.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : tab === 'reminders' ? (
        <SeasonReminders sets={stored.data ?? []} />
      ) : list.length === 0 ? (
        <p className="rounded-md border border-dashed p-8 text-center text-muted-foreground">
          {q ? t('tires.notFound') : t(tab === 'stored' ? 'tires.emptyStored' : 'tires.emptyReturned')}
        </p>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {list.map((s) => (
            <Link
              key={s.id}
              to={`/tires/${s.id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-muted/50"
            >
              {s.status === 'stored' && (
                <span className="w-16 shrink-0 rounded bg-sidebar px-2 py-1 text-center font-mono font-medium text-white">
                  {s.location}
                </span>
              )}
              <span className="min-w-32 font-medium">{s.customer?.name}</span>
              {s.vehicle && <LicensePlate plate={s.vehicle.plate} />}
              <SeasonBadge season={s.season} />
              <span className="text-muted-foreground">
                {[s.size, s.brand, `${s.quantity} ${t('tires.pcs')}`, s.with_rims && t('tires.withRims')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {s.status === 'returned' && s.returned_at && (
                <span className="ml-auto text-xs text-muted-foreground">
                  {t('tires.returnedOn', { date: formatDate(s.returned_at) })}
                </span>
              )}
            </Link>
          ))}
        </Card>
      )}
    </div>
  )
}
