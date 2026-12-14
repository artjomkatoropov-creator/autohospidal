import { CopyIcon, KeyRoundIcon, MailIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { useBookingSettings } from '@/features/booking/use-booking'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { errorToKey } from '@/lib/errors'
import { formatDate } from '@/lib/format'

import { inviteErrorKey, useCustomerCabinet, useInviteCustomer, useRevokeCustomerInvitation } from './use-customer-cabinet'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Customer card: does this customer have a cabinet? Invite them (owner/admin). */
export function CustomerCabinetCard({ customerId, email: knownEmail }: { customerId: string; email: string | null }) {
  const { t } = useTranslation()
  const cabinet = useCustomerCabinet(customerId)
  const settings = useBookingSettings()
  const slug = settings.data?.accounts_enabled ? settings.data.slug : null

  let body: React.ReactNode
  if (cabinet.isError || settings.isError) body = <ErrorState onRetry={() => void cabinet.refetch()} />
  else if (cabinet.isPending || settings.isPending) body = <Spinner className="size-5" />
  else if (cabinet.data.account)
    body = <p className="text-emerald-700">{t('customers.cabinet.since', { date: formatDate(cabinet.data.account.created_at) })}</p>
  else if (!slug)
    body = (
      <p className="text-muted-foreground">
        {t('customers.cabinet.off')}{' '}
        <Link to="/online-booking" className="text-primary hover:underline">
          {t('customers.cabinet.settings')}
        </Link>
      </p>
    )
  else body = <InviteForm customerId={customerId} slug={slug} knownEmail={knownEmail} open={cabinet.data.invitation} />

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRoundIcon className="size-4 text-primary" />
          {t('customers.cabinet.title')}
        </CardTitle>
        <CardDescription>{t('customers.cabinet.hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">{body}</CardContent>
    </Card>
  )
}

function InviteForm(p: {
  customerId: string
  slug: string
  knownEmail: string | null
  open: { id: string; email: string; expires_at: string } | null
}) {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  const invite = useInviteCustomer(p.customerId, p.slug)
  const revoke = useRevokeCustomerInvitation(p.customerId)
  const [email, setEmail] = useState(p.knownEmail ?? '')
  const [error, setError] = useState(false)
  const [copied, setCopied] = useState(false)

  const link = invite.data
  if (link) {
    const message = t('customers.cabinet.message', { company: profile?.company?.name ?? '', link })
    return (
      <>
        <p className="text-emerald-700">{t('customers.cabinet.ready', { email: invite.variables })}</p>
        <code className="rounded-md bg-muted px-3 py-2 break-all">{link}</code>
        <p className="text-muted-foreground">{t('customers.cabinet.once')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true))}>
            <CopyIcon />
            {copied ? t('booking.copied') : t('staff.copyMessage')}
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`mailto:${invite.variables}?subject=${encodeURIComponent(t('customers.cabinet.subject'))}&body=${encodeURIComponent(message)}`}>
              <MailIcon />
              {t('staff.sendEmail')}
            </a>
          </Button>
        </div>
      </>
    )
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(email.trim())) return setError(true)
    setError(false)
    invite.mutate(email.trim())
  }

  return (
    <>
      {p.open && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
          <span>{t('customers.cabinet.pending', { email: p.open.email, date: formatDate(p.open.expires_at) })}</span>
          <Button size="sm" variant="ghost" disabled={revoke.isPending} onClick={() => revoke.mutate(p.open!.id)}>
            {t('customers.cabinet.revoke')}
          </Button>
        </div>
      )}
      <form noValidate onSubmit={submit} className="flex flex-col gap-3">
        {(error || invite.error) && (
          <FormAlert variant="error" messageKey={error ? 'validation.email' : (inviteErrorKey(invite.error) ?? errorToKey(invite.error))} />
        )}
        <TextField id="inviteEmail" type="email" label={t('fields.email')} hint={t('customers.cabinet.emailHint')} value={email} onChange={(e) => setEmail(e.target.value)} />
        <SubmitButton isPending={invite.isPending} className="sm:w-auto sm:self-start">
          {p.open ? t('customers.cabinet.newLink') : t('customers.cabinet.invite')}
        </SubmitButton>
      </form>
    </>
  )
}
