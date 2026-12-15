import { PlusIcon, SearchIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { ServiceIcon } from '@/features/booking/service-icon'
import { CATEGORIES, type Category, type Unit } from '@/features/catalog/constants'
import { localized, netCents, type CatalogItem } from '@/features/catalog/pricing'
import { useCatalog } from '@/features/catalog/use-catalog'
import { useIsManager } from '@/features/company/use-role'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/utils'

export function CatalogPage() {
  const { t, i18n } = useTranslation()
  const catalog = useCatalog()
  const isManager = useIsManager()
  const [query, setQuery] = useState('')
  const [showHidden, setShowHidden] = useState(false)

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const visible = (catalog.data ?? []).filter((item) => {
      if (!item.is_active && !(isManager && showHidden)) return false
      if (!q) return true
      return [item.name, item.name_ru, item.description, item.description_ru]
        .some((v) => v?.toLowerCase().includes(q))
    })
    return CATEGORIES.map((category) => ({
      category,
      items: visible.filter((item) => item.category === category),
    })).filter((g) => g.items.length > 0)
  }, [catalog.data, query, showHidden, isManager])

  if (catalog.isError) return <ErrorState onRetry={() => void catalog.refetch()} />

  const total = (catalog.data ?? []).filter((i) => i.is_active).length

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('catalog.title')}
        subtitle={
          <>
            {t('catalog.subtitle')}
            {catalog.data && <> · {t('catalog.count', { count: total })}</>}
          </>
        }
        actions={
          isManager && (
            <Button asChild>
              <Link to="/catalog/new">
                <PlusIcon />
                {t('catalog.add')}
              </Link>
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label={t('common.search')}
            placeholder={t('catalog.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        {isManager && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="showHidden"
              checked={showHidden}
              onCheckedChange={(v) => setShowHidden(v === true)}
            />
            <Label htmlFor="showHidden">{t('catalog.showHidden')}</Label>
          </div>
        )}
      </div>

      {!isManager && <p className="text-sm text-muted-foreground">{t('catalog.readOnly')}</p>}

      {catalog.isPending ? (
        <div className="flex justify-center p-8 text-muted-foreground">
          <Spinner className="size-5" />
        </div>
      ) : groups.length === 0 ? (
        <p className="p-8 text-center text-muted-foreground">
          {query ? t('catalog.noResults') : t('catalog.empty')}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.category} aria-labelledby={`cat-${group.category}`}>
            <h2
              id={`cat-${group.category}`}
              className="mb-2 flex items-center gap-2 text-sm font-medium tracking-wide text-primary uppercase"
            >
              {t(`categories.${group.category as Category}`)}
            </h2>
            <Card className="gap-0 divide-y py-0">
              {group.items.map((item) => (
                <CatalogRow key={item.id} item={item} language={i18n.language} editable={isManager} />
              ))}
            </Card>
          </section>
        ))
      )}
    </div>
  )
}

function CatalogRow({
  item,
  language,
  editable,
}: {
  item: CatalogItem
  language: string
  editable: boolean
}) {
  const { t } = useTranslation()
  const { name, description } = localized(item, language)
  const unit = t(`units.${item.unit as Unit}`)

  const content = (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <span
        aria-hidden
        className={cn('grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary', !item.is_active && 'opacity-50')}
      >
        <ServiceIcon name={item.name} className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {name}
          {!item.is_active && (
            <Badge variant="secondary" className="ml-2 align-middle">
              {t('catalog.hidden')}
            </Badge>
          )}
        </p>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="font-semibold whitespace-nowrap">
          {item.price_is_from && (
            <span className="font-normal text-muted-foreground">{t('catalog.from')} </span>
          )}
          {formatMoney(item.price_cents, language)}
          <span className="font-normal text-muted-foreground"> / {unit}</span>
        </p>
        <p className="text-xs whitespace-nowrap text-muted-foreground">
          {t('catalog.net', {
            amount: formatMoney(netCents(item.price_cents, item.vat_rate), language),
          })}
        </p>
        {item.min_charge_cents !== null && (
          <p className="text-xs whitespace-nowrap text-muted-foreground">
            {t('catalog.minCharge', { amount: formatMoney(item.min_charge_cents, language) })}
          </p>
        )}
      </div>
    </div>
  )

  if (!editable) return <div className={item.is_active ? '' : 'opacity-60'}>{content}</div>
  return (
    <Link
      to={`/catalog/${item.id}`}
      className={`block hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none ${item.is_active ? '' : 'opacity-60'}`}
    >
      {content}
    </Link>
  )
}
