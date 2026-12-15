import { useParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { useAuth } from '@/features/auth/auth-context'
import { PortalHeader } from '@/features/portal/portal-layout'
import { CabinetTeaser, Contacts, Hero, MobileActionBar, MoreServices, Services, WhyUs } from '@/features/site/site-sections'
import { SiteReviews } from '@/features/site/site-reviews'
import { useSiteInfo } from '@/features/site/use-site'

/** /c/:slug — public home page of the service (no login), like their website. */
export function PortalHomePage() {
  const { slug = '' } = useParams()
  const { session } = useAuth()
  const info = useSiteInfo(slug)

  if (info.isPending) return <FullPageSpinner />
  if (info.isError) return <ErrorState onRetry={() => void info.refetch()} />
  if (!info.data) {
    return (
      <div className="flex min-h-svh flex-col bg-muted">
        <PortalHeader slug={slug} />
        <main className="p-4">
          <ErrorState messageKey="portal.notFound" />
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-svh flex-col bg-muted pb-20 sm:pb-0">
      <PortalHeader slug={slug} accountsEnabled={info.data.accounts_enabled} />
      <main className="flex-1">
        <Hero slug={slug} info={info.data} />
        <Services slug={slug} info={info.data} />
        <WhyUs />
        <MoreServices slug={slug} info={info.data} />
        <SiteReviews info={info.data} />
        <CabinetTeaser slug={slug} info={info.data} loggedIn={!!session} />
        <Contacts info={info.data} />
      </main>
      <footer className="border-t bg-[#071c1f] px-4 py-6 text-sm text-white/70">
        <div className="mx-auto max-w-6xl">© {info.data.company.name}</div>
      </footer>
      <MobileActionBar slug={slug} info={info.data} />
    </div>
  )
}
