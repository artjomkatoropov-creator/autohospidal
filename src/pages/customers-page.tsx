import { Building2Icon, ChevronRightIcon, PhoneIcon, PlusIcon, SearchIcon, UserIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { LicensePlate } from '@/components/license-plate'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useIsManager } from '@/features/company/use-role'
import { useCustomers } from '@/features/customers/use-customers'

const SEARCH_DELAY_MS = 300

export function CustomersPage() {
  const { t } = useTranslation()
  const isManager = useIsManager()
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const [input, setInput] = useState(urlQuery)

  // Write the search to the URL a moment after typing stops (back button keeps it).
  useEffect(() => {
    const timer = setTimeout(() => {
      if (input !== urlQuery) setParams(input ? { q: input } : {}, { replace: true })
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [input, urlQuery, setParams])

  const customers = useCustomers(urlQuery)

  if (customers.isError) return <ErrorState onRetry={() => void customers.refetch()} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('customers.title')}
        subtitle={t('customers.subtitle')}
        actions={
          isManager && (
            <Button asChild>
              <Link to="/customers/new">
                <PlusIcon />
                {t('customers.add')}
              </Link>
            </Button>
          )
        }
      />

      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label={t('common.search')}
          placeholder={t('customers.searchPlaceholder')}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="h-11 bg-background pl-9 text-base"
          autoComplete="off"
        />
      </div>

      {!isManager && <p className="text-sm text-muted-foreground">{t('customers.readOnly')}</p>}

      {customers.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : customers.data.length === 0 ? (
        <p className="p-8 text-center text-muted-foreground">
          {urlQuery ? t('customers.noResults') : t('customers.empty')}
        </p>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {customers.data.map((c) => (
            <Link
              key={c.id}
              to={`/customers/${c.id}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                {c.kind === 'company' ? <Building2Icon className="size-4" /> : <UserIcon className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.name}</p>
                {c.phone && (
                  <p className="flex items-center gap-1 text-sm text-muted-foreground">
                    <PhoneIcon className="size-3" />
                    {c.phone}
                  </p>
                )}
                {c.vehicles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.vehicles.map((v) => (
                      <span key={v.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <LicensePlate plate={v.plate} />
                        <span className="hidden sm:inline">{[v.make, v.model].filter(Boolean).join(' ')}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </Card>
      )}
    </div>
  )
}
