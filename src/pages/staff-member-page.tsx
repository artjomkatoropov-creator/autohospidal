import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { BackLink } from '@/components/back-link'
import { ErrorState } from '@/components/error-state'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { PageHeader } from '@/components/page-header'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { ShiftsEditor } from '@/features/shifts/shifts-editor'
import { ResultsCard } from '@/features/staff/results-card'
import { useCompanyStaff } from '@/features/staff/use-staff'

/** /staff/:id — owner looks at one staff member's work results. */
export function StaffMemberPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { data: profile } = useCurrentProfile()
  const staff = useCompanyStaff()
  if (profile?.role !== 'owner') return <ErrorState messageKey="errors.forbidden" />
  if (staff.isPending) return <FullPageSpinner />
  if (staff.isError) return <ErrorState onRetry={() => void staff.refetch()} />
  const member = staff.data.find((m) => m.id === id)
  if (!member) return <ErrorState messageKey="errors.notFound" />
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <BackLink to="/staff" />
      <PageHeader title={member.full_name} subtitle={`${t(`roles.${member.role as 'owner'}`)} · ${member.email}`} />
      <ShiftsEditor userId={member.id} />
      <ResultsCard userId={member.id} title={t('staff.results')} />
    </div>
  )
}
