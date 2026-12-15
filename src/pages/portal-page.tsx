import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/features/auth/auth-context'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { ConsentBoxes } from '@/features/portal/consent-boxes'
import { PortalCabinet } from '@/features/portal/portal-cabinet'
import { PortalLayout } from '@/features/portal/portal-layout'
import { PortalOrder } from '@/features/portal/portal-order'
import {
  portalLanguage,
  registerErrorKey,
  useMyCustomerAccount,
  usePortalInfo,
  useRegisterCustomer,
  type PortalInfo,
} from '@/features/portal/use-portal'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

/** /c/:slug/me — the customer cabinet (login required). */
export function PortalPage() {
  const { t } = useTranslation()
  const { slug = '', orderId } = useParams()
  const { session, isLoading } = useAuth()
  const info = usePortalInfo(slug)
  const profile = useCurrentProfile()
  const account = useMyCustomerAccount()

  if (isLoading || info.isPending) return <FullPageSpinner />
  if (!session) return <Navigate to={`/c/${slug}/login`} replace />
  if (info.isError) return <ErrorState onRetry={() => void info.refetch()} />
  if (!info.data) return <PortalLayout slug={slug}><ErrorState messageKey="portal.notFound" /></PortalLayout>
  if (profile.isPending || account.isPending) return <FullPageSpinner />
  if (profile.isError || account.isError) {
    return <ErrorState onRetry={() => { void profile.refetch(); void account.refetch() }} />
  }

  let content
  if (profile.data) {
    content = (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <p>{t('portal.staffHere')}</p>
          <Button asChild className="self-start">
            <Link to="/">{t('portal.openCrm')}</Link>
          </Button>
        </CardContent>
      </Card>
    )
  } else if (!account.data) {
    content = <CompleteRegistration slug={slug} info={info.data} />
  } else if (account.data.slug !== slug.toLowerCase()) {
    content = (
      <Card>
        <CardContent className="flex flex-col gap-3">
          <p>{t('portal.otherCompany', { company: account.data.company })}</p>
          {account.data.slug && (
            <Button asChild className="self-start">
              <Link to={`/c/${account.data.slug}/me`}>{t('portal.openMyCabinet')}</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    )
  } else {
    content = orderId ? (
      <PortalOrder slug={slug} orderId={orderId} />
    ) : (
      <PortalCabinet slug={slug} account={account.data} info={info.data} />
    )
  }
  return (
    <PortalLayout slug={slug} info={info.data}>
      {content}
    </PortalLayout>
  )
}

/** Logged in but not a customer yet (e.g. after confirming the email). */
function CompleteRegistration({ slug, info }: { slug: string; info: PortalInfo }) {
  const { t, i18n } = useTranslation()
  const register = useRegisterCustomer(slug)
  const saved = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(`portal-signup:${slug}`) ?? 'null') as { name: string; phone: string; marketing: boolean } | null
    } catch {
      return null
    }
  })()
  const [name, setName] = useState(saved?.name ?? '')
  const [phone, setPhone] = useState(saved?.phone ?? '')
  const [consent, setConsent] = useState(false)
  const [marketing, setMarketing] = useState(saved?.marketing ?? false)
  const [error, setError] = useState<TranslationKey | null>(null)

  if (!info.accounts_enabled) return <FormAlert variant="error" messageKey="portal.errors.closed" />

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2) return setError('portal.nameRequired')
    if (phone.trim() && !/^\+?[0-9 ()-]{5,20}$/.test(phone.trim())) return setError('validation.phone')
    if (!consent) return setError('portal.consentRequired')
    setError(null)
    register.mutate(
      { name: name.trim(), phone: phone.trim(), marketing, language: portalLanguage(i18n.language) },
      { onSuccess: () => sessionStorage.removeItem(`portal-signup:${slug}`) },
    )
  }
  return (
    <Card className="mx-auto w-full max-w-md border-t-4 border-t-primary">
      <CardHeader>
        <CardTitle className="text-2xl">{t('portal.complete.title')}</CardTitle>
        <CardDescription>{t('portal.complete.subtitle', { company: info.company.name })}</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit}>
          <FieldGroup>
            {(error || register.error) && (
              <FormAlert variant="error" messageKey={error ?? registerErrorKey(register.error) ?? errorToKey(register.error)} />
            )}
            <TextField id="name" autoComplete="name" label={t('booking.public.name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            <TextField id="phone" type="tel" optional autoComplete="tel" label={t('booking.public.phone')} placeholder="+372 5123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <ConsentBoxes company={info.company.name} consent={consent} setConsent={setConsent} marketing={marketing} setMarketing={setMarketing} />
            <SubmitButton isPending={register.isPending}>{t('portal.complete.submit')}</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
