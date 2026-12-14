import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import type { CustomerAccount, PortalInfo } from './use-portal'

/** The cabinet itself. Sections are added in the next step. */
export function PortalCabinet({ account }: { slug: string; account: CustomerAccount; info: PortalInfo }) {
  const { t } = useTranslation()
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="h-1 w-12 bg-primary" />
        <h1 className="text-2xl font-medium sm:text-3xl">{t('portal.hello', { name: account.name })}</h1>
        <p className="text-muted-foreground">{t('portal.cabinetOf', { company: account.company })}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('portal.myData')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1 text-sm">
          <p>{account.name}</p>
          {account.email && <p className="text-muted-foreground">{account.email}</p>}
          {account.phone && <p className="text-muted-foreground">{account.phone}</p>}
        </CardContent>
      </Card>
    </>
  )
}
