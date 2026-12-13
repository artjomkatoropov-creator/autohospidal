import { ArrowLeftIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation()
  return (
    <Button asChild variant="ghost" size="sm" className="self-start">
      <Link to={to}>
        <ArrowLeftIcon />
        {t('common.back')}
      </Link>
    </Button>
  )
}
