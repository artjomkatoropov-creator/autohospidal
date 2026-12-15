import { GlobeIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { useBookingSettings } from '@/features/booking/use-booking'

/** Open the public home page of the service (what customers see): CRM header, and /me on phones. */
export function SiteLinkButton({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const { t } = useTranslation()
  const settings = useBookingSettings()
  const slug = settings.data?.slug
  if (!slug) return null
  return (
    <Button asChild variant="outline" size="sm" title={t('site.openSite')} className={className}>
      <Link to={`/c/${slug}`} aria-label={t('site.openSite')}>
        <GlobeIcon />
        <span className={withLabel ? undefined : 'hidden lg:inline'}>{t('site.openSite')}</span>
      </Link>
    </Button>
  )
}
