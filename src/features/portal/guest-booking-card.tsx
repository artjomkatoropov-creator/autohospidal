import { CalendarPlusIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

/** Under login / sign-up: the cabinet is optional, booking works without it. */
export function GuestBookingCard({ slug }: { slug: string }) {
  const { t } = useTranslation()
  return (
    <Card className="mx-auto w-full max-w-md">
      <CardContent className="flex flex-col items-center gap-2 text-center">
        <p className="font-medium">{t('portal.guest.title')}</p>
        <p className="text-sm text-muted-foreground">{t('portal.guest.text')}</p>
        <Button asChild variant="outline">
          <Link to={`/book/${slug}`}>
            <CalendarPlusIcon />
            {t('portal.guest.button')}
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}
