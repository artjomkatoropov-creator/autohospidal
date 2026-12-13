import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeftIcon } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router'

import { CheckboxField } from '@/components/checkbox-field'
import { ErrorState } from '@/components/error-state'
import { FormAlert } from '@/components/form-alert'
import { FullPageSpinner } from '@/components/full-page-spinner'
import { SubmitButton } from '@/components/submit-button'
import { TextField } from '@/components/text-field'
import { TextareaField } from '@/components/textarea-field'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { CATEGORIES, DEFAULT_VAT_RATE, UNITS } from '@/features/catalog/constants'
import { netCents, type CatalogItem } from '@/features/catalog/pricing'
import {
  catalogItemSchema,
  parsePriceInput,
  toCatalogFormValues,
  type CatalogItemValues,
} from '@/features/catalog/schemas'
import { useCatalog, useSaveCatalogItem } from '@/features/catalog/use-catalog'
import { useIsManager } from '@/features/company/use-role'
import { errorToKey } from '@/lib/errors'
import { formatMoney } from '@/lib/format'

const EMPTY: CatalogItemValues = {
  name: '',
  nameRu: '',
  description: '',
  descriptionRu: '',
  category: 'repair',
  unit: 'piece',
  price: '',
  vatRate: String(DEFAULT_VAT_RATE),
  priceIsFrom: false,
  minCharge: '',
  durationMin: '',
  isActive: true,
}

/** /catalog/new and /catalog/:id — add or edit a service (owner/admin). */
export function CatalogItemPage() {
  const { id } = useParams()
  const isManager = useIsManager()
  const catalog = useCatalog()

  if (!isManager) return <Navigate to="/catalog" replace />
  if (!id) return <CatalogItemForm />
  if (catalog.isPending) return <FullPageSpinner />
  if (catalog.isError) return <ErrorState onRetry={() => void catalog.refetch()} />

  const item = catalog.data.find((i) => i.id === id)
  if (!item) return <ErrorState messageKey="errors.notFound" />
  return <CatalogItemForm key={item.id} item={item} />
}

function CatalogItemForm({ item }: { item?: CatalogItem }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const save = useSaveCatalogItem(item?.id)
  const { register, handleSubmit, control, formState } = useForm<CatalogItemValues>({
    resolver: zodResolver(catalogItemSchema),
    defaultValues: item ? toCatalogFormValues(item) : EMPTY,
  })
  const { errors } = formState
  const [price, vatRate] = useWatch({ control, name: ['price', 'vatRate'] })
  const parsed = parsePriceInput(price, vatRate)

  const onSubmit = handleSubmit((values) =>
    save.mutate(values, { onSuccess: () => void navigate('/catalog') }),
  )

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="self-start">
        <Link to="/catalog">
          <ArrowLeftIcon />
          {t('common.back')}
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            {item ? t('catalog.editTitle') : t('catalog.newTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={onSubmit}>
            <FieldGroup>
              {save.error && <FormAlert variant="error" messageKey={errorToKey(save.error)} />}

              <TextField
                id="name"
                label={t('catalog.fields.name')}
                errorKey={errors.name?.message}
                {...register('name')}
              />
              <TextareaField
                id="description"
                label={t('catalog.fields.description')}
                errorKey={errors.description?.message}
                {...register('description')}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.category}>
                  <FieldLabel htmlFor="category">{t('catalog.fields.category')}</FieldLabel>
                  <NativeSelect id="category" {...register('category')}>
                    {CATEGORIES.map((c) => (
                      <NativeSelectOption key={c} value={c}>
                        {t(`categories.${c}`)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field data-invalid={!!errors.unit}>
                  <FieldLabel htmlFor="unit">{t('catalog.fields.unit')}</FieldLabel>
                  <NativeSelect id="unit" {...register('unit')}>
                    {UNITS.map((u) => (
                      <NativeSelectOption key={u} value={u}>
                        {t(`unitNames.${u}`)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              </div>

              <FieldSet>
                <FieldLegend>{t('catalog.priceLegend')}</FieldLegend>
                <FieldGroup>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="price"
                      inputMode="decimal"
                      label={t('catalog.fields.price')}
                      placeholder="52,00"
                      errorKey={errors.price?.message}
                      hint={
                        parsed
                          ? t('catalog.netPreview', {
                              amount: formatMoney(netCents(parsed.cents, parsed.vat), i18n.language),
                            })
                          : undefined
                      }
                      {...register('price')}
                    />
                    <TextField
                      id="vatRate"
                      inputMode="decimal"
                      label={t('catalog.fields.vatRate')}
                      errorKey={errors.vatRate?.message}
                      {...register('vatRate')}
                    />
                    <TextField
                      id="minCharge"
                      inputMode="decimal"
                      optional
                      label={t('catalog.fields.minCharge')}
                      errorKey={errors.minCharge?.message}
                      {...register('minCharge')}
                    />
                    <TextField
                      id="durationMin"
                      inputMode="numeric"
                      optional
                      label={t('catalog.fields.duration')}
                      hint={t('catalog.fields.durationHint')}
                      errorKey={errors.durationMin?.message}
                      {...register('durationMin')}
                    />
                  </div>
                  <CheckboxField control={control} name="priceIsFrom" label={t('catalog.fields.priceIsFrom')} />
                </FieldGroup>
              </FieldSet>

              <FieldSet>
                <FieldLegend>{t('catalog.translationsLegend')}</FieldLegend>
                <FieldGroup>
                  <TextField
                    id="nameRu"
                    optional
                    label={t('catalog.fields.nameRu')}
                    errorKey={errors.nameRu?.message}
                    {...register('nameRu')}
                  />
                  <TextareaField
                    id="descriptionRu"
                    label={t('catalog.fields.descriptionRu')}
                    errorKey={errors.descriptionRu?.message}
                    {...register('descriptionRu')}
                  />
                </FieldGroup>
              </FieldSet>

              <CheckboxField control={control} name="isActive" label={t('catalog.fields.isActive')} />

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link to="/catalog">{t('common.cancel')}</Link>
                </Button>
                <SubmitButton isPending={save.isPending} className="sm:w-auto">
                  {t('common.save')}
                </SubmitButton>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
