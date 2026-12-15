import { CheckCircle2Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FormAlert } from '@/components/form-alert'
import { Stars, StarInput } from '@/components/star-rating'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'

import { useMyOrderReview, useSubmitReview } from './use-reviews'

/** Customer cabinet: rate a delivered order (workshop + mechanic), or see my review. */
export function ReviewCard({ orderId }: { orderId: string }) {
  const { t } = useTranslation()
  const state = useMyOrderReview(orderId)
  const submit = useSubmitReview(orderId)
  const [workshop, setWorkshop] = useState(0)
  const [mechanic, setMechanic] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<TranslationKey | null>(null)

  if (!state.data || (!state.data.can_review && !state.data.review)) return null
  const { review, mechanic_name: mechanicName } = state.data

  if (review) {
    return (
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2Icon className="size-5 text-emerald-600" />
            {t('reviews.thanks')}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <p className="flex items-center gap-2">
            {t('reviews.workshop')} <Stars value={review.workshop_rating} />
          </p>
          {review.mechanic_rating && mechanicName && (
            <p className="flex items-center gap-2">
              {t('reviews.mechanicNamed', { name: mechanicName })} <Stars value={review.mechanic_rating} />
            </p>
          )}
          {review.comment && <p className="whitespace-pre-line text-muted-foreground">«{review.comment}»</p>}
        </CardContent>
      </Card>
    )
  }

  function send(e: React.FormEvent) {
    e.preventDefault()
    if (!workshop || (mechanicName && !mechanic)) return setError('reviews.pickStars')
    setError(null)
    submit.mutate({ workshop, mechanic: mechanicName ? mechanic : null, comment })
  }

  return (
    <Card className="border-t-4 border-t-amber-400 print:hidden">
      <CardHeader>
        <CardTitle>{t('reviews.formTitle')}</CardTitle>
        <CardDescription>{t('reviews.formHint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={send} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p id="rate-workshop" className="text-sm font-medium">
              {t('reviews.rateWorkshop')}
            </p>
            <StarInput id="rate-workshop" value={workshop} onChange={setWorkshop} label={t('reviews.workshop')} />
          </div>
          {mechanicName && (
            <div className="flex flex-col gap-1">
              <p id="rate-mechanic" className="text-sm font-medium">
                {t('reviews.rateMechanic', { name: mechanicName })}
              </p>
              <StarInput id="rate-mechanic" value={mechanic} onChange={setMechanic} label={t('reviews.mechanicNamed', { name: mechanicName })} />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="review-comment">
              {t('reviews.comment')} <span className="font-normal text-muted-foreground">({t('common.optional')})</span>
            </Label>
            <Textarea id="review-comment" rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('reviews.commentPlaceholder')} />
          </div>
          <p className="text-xs text-muted-foreground">{t('reviews.privacy')}</p>
          {(error || submit.error) && <FormAlert variant="error" messageKey={error ?? errorToKey(submit.error, 'reviews.already')} />}
          <Button type="submit" className="self-start" disabled={submit.isPending}>
            {submit.isPending && <Spinner />}
            {t('reviews.send')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
