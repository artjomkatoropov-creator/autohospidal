import { useTranslation } from 'react-i18next'

import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldLabel } from '@/components/ui/field'

/** Required data-processing consent + optional reminders consent (GDPR). */
export function ConsentBoxes(p: {
  company: string
  consent: boolean
  setConsent: (v: boolean) => void
  marketing: boolean
  setMarketing: (v: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <Field orientation="horizontal">
        <Checkbox id="consent" checked={p.consent} onCheckedChange={(v) => p.setConsent(v === true)} />
        <FieldLabel htmlFor="consent" className="font-normal">
          {t('portal.signup.consent', { company: p.company })}
        </FieldLabel>
      </Field>
      <Field orientation="horizontal">
        <Checkbox id="marketing" checked={p.marketing} onCheckedChange={(v) => p.setMarketing(v === true)} />
        <FieldLabel htmlFor="marketing" className="font-normal">
          {t('portal.signup.marketing')}
        </FieldLabel>
      </Field>
    </>
  )
}
