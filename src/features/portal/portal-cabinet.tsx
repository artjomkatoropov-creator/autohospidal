import { CalendarPlusIcon, CarFrontIcon, CircleDotIcon, HistoryIcon, HouseIcon, UserRoundIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { CabinetCars } from './cabinet-cars'
import { CabinetHistory } from './cabinet-history'
import { CabinetOverview } from './cabinet-overview'
import { CabinetProfile } from './cabinet-profile'
import { CabinetTires } from './cabinet-tires'
import type { CustomerAccount, PortalInfo } from './use-portal'

const TABS: { key: string; icon: LucideIcon }[] = [
  { key: 'overview', icon: HouseIcon },
  { key: 'cars', icon: CarFrontIcon },
  { key: 'history', icon: HistoryIcon },
  { key: 'tires', icon: CircleDotIcon },
  { key: 'profile', icon: UserRoundIcon },
]

/** The customer's cabinet: overview, cars, history, tyres, profile. */
export function PortalCabinet({ slug, account, info }: { slug: string; account: CustomerAccount; info: PortalInfo }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((x) => x.key === params.get('tab')) ? params.get('tab')! : 'overview'

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <div className="h-1 w-12 bg-primary" />
          <h1 className="text-2xl font-medium sm:text-3xl">{t('portal.hello', { name: account.name })}</h1>
          <p className="text-muted-foreground">{t('portal.cabinetOf', { company: account.company })}</p>
        </div>
        {info.booking_enabled && (
          <Button asChild>
            <Link to={`/book/${slug}`}>
              <CalendarPlusIcon />
              {t('portal.bookNow')}
            </Link>
          </Button>
        )}
      </div>
      <nav className="grid grid-cols-5 gap-1 rounded-lg border bg-background p-1" aria-label={t('portal.myCabinet')}>
        {TABS.map(({ key, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setParams(key === 'overview' ? {} : { tab: key }, { replace: true })}
            aria-current={tab === key ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center gap-1 rounded-md px-1 py-2 text-xs font-medium sm:flex-row sm:justify-center sm:text-sm',
              tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="size-4" />
            {t(`portal.tabs.${key as 'overview'}`)}
          </button>
        ))}
      </nav>
      {tab === 'overview' && <CabinetOverview slug={slug} info={info} />}
      {tab === 'cars' && <CabinetCars />}
      {tab === 'history' && <CabinetHistory slug={slug} />}
      {tab === 'tires' && <CabinetTires slug={slug} bookingEnabled={info.booking_enabled} />}
      {tab === 'profile' && <CabinetProfile account={account} />}
    </>
  )
}
