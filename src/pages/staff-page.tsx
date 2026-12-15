import { CopyIcon, MailIcon, UserPlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ConfirmButton } from '@/components/confirm-button'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { PageHeader } from '@/components/page-header'
import { SelectField } from '@/components/select-field'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/features/auth/auth-context'
import { PayrollCard } from '@/features/pay/payroll-card'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import {
  useCompanyStaff,
  useInvitations,
  useInviteStaff,
  useRevokeInvitation,
  useUpdateStaffMember,
  type StaffMember,
} from '@/features/staff/use-staff'
import { errorToKey } from '@/lib/errors'
import { formatDate, formatDateTime } from '@/lib/format'
import type { TranslationKey } from '@/lib/i18n/types'
import { cn } from '@/lib/utils'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Owner: staff, roles, invitations, access. */
export function StaffPage() {
  const { t } = useTranslation()
  const { data: profile } = useCurrentProfile()
  if (profile?.role !== 'owner') return <ErrorState messageKey="errors.forbidden" />
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('staff.title')} subtitle={t('staff.subtitle')} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <StaffList />
        <div className="flex flex-col gap-4">
          <PayrollCard />
          <InviteCard />
          <OpenInvitations />
        </div>
      </div>
    </div>
  )
}

function StaffList() {
  const { t } = useTranslation()
  const staff = useCompanyStaff()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('staff.listTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {staff.isError ? (
          <ErrorState onRetry={() => void staff.refetch()} />
        ) : staff.isPending ? (
          <div className="flex justify-center p-6 text-muted-foreground">
            <Spinner className="size-5" />
          </div>
        ) : (
          staff.data.map((m) => <StaffRow key={m.id} member={m} />)
        )}
      </CardContent>
    </Card>
  )
}

function StaffRow({ member: m }: { member: StaffMember }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const update = useUpdateStaffMember()
  const isSelf = user?.id === m.id
  return (
    <div className={cn('flex flex-col gap-2 rounded-md border p-3 text-sm xl:flex-row xl:items-center', !m.is_active && 'bg-muted/50')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          <Link to={`/staff/${m.id}`} className="hover:underline" title={t('staff.results')}>
            {m.full_name}
          </Link>
          {isSelf && <Badge variant="outline">{t('staff.you')}</Badge>}
          {!m.is_active && <Badge variant="secondary">{t('staff.inactive')}</Badge>}
        </span>
        <span className="truncate text-muted-foreground">{m.email}</span>
        <span className="text-xs text-muted-foreground">
          {m.last_sign_in_at ? t('staff.lastLogin', { date: formatDateTime(m.last_sign_in_at) }) : t('staff.neverLoggedIn')}
        </span>
        {update.error && <span className="text-destructive">{t(errorToKey(update.error))}</span>}
      </div>
      <div className="flex items-center gap-2">
        <select
          aria-label={t('staff.role')}
          className="h-9 rounded-md border bg-background px-2"
          value={m.role}
          disabled={isSelf || update.isPending || !m.is_active}
          onChange={(e) => update.mutate({ id: m.id, role: e.target.value, active: m.is_active })}
        >
          {(['owner', 'admin', 'mechanic'] as const).map((r) => (
            <option key={r} value={r}>
              {t(`roles.${r}`)}
            </option>
          ))}
        </select>
        {!isSelf &&
          (m.is_active ? (
            <ConfirmButton
              title={t('staff.deactivateTitle', { name: m.full_name })}
              description={t('staff.deactivateText')}
              confirmLabel={t('staff.deactivate')}
              disabled={update.isPending}
              onConfirm={() => update.mutate({ id: m.id, role: m.role, active: false })}
            >
              {t('staff.deactivate')}
            </ConfirmButton>
          ) : (
            <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: m.id, role: m.role, active: true })}>
              {t('staff.activate')}
            </Button>
          ))}
      </div>
    </div>
  )
}

function InviteCard() {
  const { t } = useTranslation()
  const invite = useInviteStaff()
  const { data: profile } = useCurrentProfile()
  const [f, setF] = useState({ fullName: '', email: '', role: 'mechanic' as 'admin' | 'mechanic' })
  const [error, setError] = useState<TranslationKey | null>(null)
  const [copied, setCopied] = useState(false)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.fullName.trim()) return setError('staff.nameRequired')
    if (!EMAIL_RE.test(f.email.trim())) return setError('validation.email')
    setError(null)
    setCopied(false)
    invite.mutate({ ...f, email: f.email.trim(), fullName: f.fullName.trim() })
  }

  const link = invite.data
  const message = link ? t('staff.inviteMessage', { company: profile?.company?.name ?? '', link }) : ''

  return (
    <Card className="border-t-4 border-t-primary">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserPlusIcon className="size-5 text-primary" />
          {t('staff.inviteTitle')}
        </CardTitle>
        <CardDescription>{t('staff.inviteHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        {link ? (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-emerald-700">{t('staff.inviteReady', { name: f.fullName })}</p>
            <code className="rounded-md bg-muted px-3 py-2 break-all">{link}</code>
            <p className="text-muted-foreground">{t('staff.inviteOnce')}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void navigator.clipboard.writeText(message).then(() => setCopied(true))}
              >
                <CopyIcon />
                {copied ? t('booking.copied') : t('staff.copyMessage')}
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`mailto:${f.email}?subject=${encodeURIComponent(t('staff.inviteSubject'))}&body=${encodeURIComponent(message)}`}>
                  <MailIcon />
                  {t('staff.sendEmail')}
                </a>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  invite.reset()
                  setF({ fullName: '', email: '', role: 'mechanic' })
                }}
              >
                {t('staff.inviteAnother')}
              </Button>
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={submit}>
            <FieldGroup>
              {(error || invite.error) && (
                <FormAlert variant="error" messageKey={error ?? errorToKey(invite.error, 'staff.alreadyStaff')} />
              )}
              <TextField id="fullName" label={t('staff.fullName')} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} maxLength={200} />
              <TextField id="email" type="email" label={t('fields.email')} hint={t('staff.emailHint')} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              <SelectField
                id="role"
                label={t('staff.role')}
                value={f.role}
                onChange={(e) => setF({ ...f, role: e.target.value as 'admin' | 'mechanic' })}
                options={[
                  { value: 'mechanic', label: `${t('roles.mechanic')} — ${t('staff.roleHints.mechanic')}` },
                  { value: 'admin', label: `${t('roles.admin')} — ${t('staff.roleHints.admin')}` },
                ]}
              />
              <SubmitButton isPending={invite.isPending}>{t('staff.createInvite')}</SubmitButton>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

function OpenInvitations() {
  const { t } = useTranslation()
  const invitations = useInvitations()
  const revoke = useRevokeInvitation()
  if (!invitations.data || invitations.data.length === 0) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('staff.openInvitations')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {revoke.error && <FormAlert variant="error" messageKey={errorToKey(revoke.error)} />}
        {invitations.data.map((i) => {
          const expired = new Date(i.expires_at) < new Date()
          return (
            <div key={i.id} className="flex items-center gap-2 rounded-md border px-3 py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">
                  {i.full_name} · {t(`roles.${i.role as 'mechanic'}`)}
                </span>
                <span className="truncate text-muted-foreground">{i.email}</span>
                <span className={cn('text-xs', expired ? 'text-destructive' : 'text-muted-foreground')}>
                  {expired ? t('staff.expired') : t('staff.validUntil', { date: formatDate(i.expires_at) })}
                </span>
              </div>
              <Button variant="ghost" size="icon" aria-label={t('staff.revoke')} title={t('staff.revoke')} disabled={revoke.isPending} onClick={() => revoke.mutate(i.id)}>
                <XIcon />
              </Button>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
