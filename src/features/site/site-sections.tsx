import {
  CalendarPlusIcon,
  CarIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  RulerIcon,
  ShieldCheckIcon,
  TruckIcon,
  UsersIcon,
  WarehouseIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import building from '@/assets/brand/building.jpg'
import roadsideCar from '@/assets/brand/roadside-car.jpg'
import { Button } from '@/components/ui/button'
import type { Unit } from '@/features/catalog/constants'
import { ServiceIcon } from '@/features/booking/service-icon'
import { formatMoney } from '@/lib/format'

import { telHref, type SiteInfo, type SiteService } from './use-site'

/** Section title in the brand style: short red bar, uppercase label. */
function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-2">
      <div className="h-1 w-12 bg-primary" />
      <h2 className="text-2xl font-medium sm:text-3xl">{title}</h2>
      {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
    </div>
  )
}

function Section({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={className ?? 'px-4 py-12 sm:py-16'}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  )
}

function usePrice() {
  const { t, i18n } = useTranslation()
  return (s: SiteService) => {
    const price = `${s.price_is_from ? `${t('booking.public.from')} ` : ''}${formatMoney(s.price_cents, i18n.language)} / ${t(`units.${s.unit as Unit}`)}`
    return s.min_charge_cents ? `${price} · ${t('site.services.minCharge', { amount: formatMoney(s.min_charge_cents, i18n.language) })}` : price
  }
}

function useNames() {
  const { i18n } = useTranslation()
  const ru = i18n.language === 'ru'
  return {
    name: (s: SiteService) => (ru && s.name_ru) || s.name,
    description: (s: SiteService) => (ru && s.description_ru) || s.description,
  }
}

export function Hero({ slug, info }: { slug: string; info: SiteInfo }) {
  const { t } = useTranslation()
  const phone = info.company.phone
  return (
    <section className="relative isolate overflow-hidden bg-[#071c1f] text-white">
      <img src={building} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#071c1f] via-[#071c1f]/85 to-[#071c1f]/30" />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-16 sm:py-24">
        <div className="h-1 w-16 bg-primary" />
        <h1 className="max-w-2xl text-3xl leading-tight font-medium sm:text-5xl">{t('brand.tagline')}</h1>
        <p className="max-w-xl text-lg text-white/80">{t('site.hero.text')}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          {info.booking_enabled && (
            <Button asChild size="lg" className="h-12 text-base">
              <Link to={`/book/${slug}`}>
                <CalendarPlusIcon />
                {t('site.hero.book')}
              </Link>
            </Button>
          )}
          {phone && (
            <Button asChild size="lg" variant="outline" className="h-12 border-white/40 bg-transparent text-base text-white hover:bg-white/10 hover:text-white">
              <a href={telHref(phone)}>
                <PhoneIcon />
                {t('site.hero.call', { phone })}
              </a>
            </Button>
          )}
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
          {info.company.address && (
            <li className="flex items-center gap-1.5">
              <MapPinIcon className="size-4 text-primary" />
              {info.company.address}
            </li>
          )}
          <li className="flex items-center gap-1.5">
            <ClockIcon className="size-4 text-primary" />
            {t('brand.hours')}
          </li>
        </ul>
      </div>
    </section>
  )
}

const SERVICE_GROUPS = ['repair', 'diagnostics', 'tires'] as const

export function Services({ slug, info }: { slug: string; info: SiteInfo }) {
  const { t } = useTranslation()
  const price = usePrice()
  const names = useNames()
  return (
    <Section id="services">
      <div id="services-title">
        <SectionTitle title={t('site.services.title')} subtitle={t('site.services.subtitle')} />
      </div>
      <div className="flex flex-col gap-10">
        {SERVICE_GROUPS.map((category) => {
          const items = info.services.filter((s) => s.category === category)
          if (items.length === 0) return null
          return (
            <div key={category}>
              <h3 className="mb-3 text-sm font-medium tracking-wide text-primary uppercase">{t(`categories.${category}`)}</h3>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((s) => {
                  const body = (
                    <>
                      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        <ServiceIcon name={s.name} className="size-6" strokeWidth={1.75} />
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-medium">{names.name(s)}</span>
                        <span className="text-sm font-medium text-primary">{price(s)}</span>
                        {names.description(s) && <span className="text-sm text-muted-foreground">{names.description(s)}</span>}
                      </span>
                    </>
                  )
                  const box = 'group flex h-full items-start gap-3 rounded-md border bg-background p-4 text-left'
                  return (
                    <li key={s.id}>
                      {s.bookable ? (
                        <Link
                          to={`/book/${slug}?service=${s.id}`}
                          className={`${box} transition-colors hover:border-primary`}
                          aria-label={`${names.name(s)}, ${price(s)}. ${t('site.services.book')}`}
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className={box}>{body}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

export function WhyUs() {
  const { t } = useTranslation()
  const facts = [
    { icon: ShieldCheckIcon, title: t('site.why.since.title'), text: t('site.why.since.text') },
    { icon: RulerIcon, title: t('site.why.space.title'), text: t('site.why.space.text') },
    { icon: UsersIcon, title: t('site.why.team.title'), text: t('site.why.team.text') },
    { icon: CreditCardIcon, title: t('site.why.pay.title'), text: t('site.why.pay.text') },
  ]
  return (
    <Section id="why" className="bg-[#071c1f] px-4 py-12 text-white sm:py-16">
      <div id="why-title" className="mb-8 flex flex-col gap-2">
        <div className="h-1 w-12 bg-primary" />
        <h2 className="text-2xl font-medium sm:text-3xl">{t('site.why.title')}</h2>
      </div>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map((f) => (
          <li key={f.title} className="flex flex-col gap-2">
            <f.icon aria-hidden className="size-8 text-primary" strokeWidth={1.75} />
            <span className="text-xl font-medium">{f.title}</span>
            <span className="text-sm text-white/70">{f.text}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** Rental + replacement car, roadside help and tire hotel side by side. */
export function MoreServices({ info }: { info: SiteInfo }) {
  const { t, i18n } = useTranslation()
  const price = usePrice()
  const names = useNames()
  const money = (c: number | null) => (c === null ? null : formatMoney(c, i18n.language))
  const phone = info.company.phone
  const roadside = info.services.filter((s) => s.category === 'roadside')
  const storage = info.services.filter((s) => s.category === 'storage')
  const rentalServices = info.services.filter((s) => s.category === 'rental')
  const r = info.rental

  const callButton = (label: string) =>
    phone && (
      <Button asChild className="mt-auto self-start">
        <a href={telHref(phone)}>
          <PhoneIcon />
          {label}
        </a>
      </Button>
    )

  return (
    <Section id="more">
      <div id="more-title">
        <SectionTitle title={t('site.more.title')} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <article className="flex flex-col overflow-hidden rounded-md border bg-background">
          <img src={roadsideCar} alt="" className="h-40 w-full object-cover" />
          <div className="flex flex-1 flex-col gap-3 p-5">
            <h3 className="flex items-center gap-2 text-lg font-medium">
              <TruckIcon aria-hidden className="size-5 text-primary" />
              {t('site.roadside.title')}
            </h3>
            <p className="text-sm text-muted-foreground">{t('site.roadside.text')}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {roadside.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-x-3">
                  <span>{names.name(s)}</span>
                  <span className="font-medium text-primary">{price(s)}</span>
                </li>
              ))}
            </ul>
            {callButton(t('site.roadside.call'))}
          </div>
        </article>

        <article className="flex flex-col gap-3 rounded-md border bg-background p-5">
          <h3 className="flex items-center gap-2 text-lg font-medium">
            <CarIcon aria-hidden className="size-5 text-primary" />
            {t('site.rental.title')}
          </h3>
          <p className="text-sm text-muted-foreground">{t('site.rental.text')}</p>
          {r.cars === 0 && rentalServices.length > 0 && (
            // no cars entered yet: prices from the price list
            <ul className="flex flex-col gap-1 text-sm">
              {rentalServices.map((s) => (
                <li key={s.id} className="flex flex-wrap justify-between gap-x-3">
                  <span>{names.name(s)}</span>
                  <span className="font-medium text-primary">{price(s)}</span>
                </li>
              ))}
            </ul>
          )}
          {r.cars > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {money(r.daily_price_cents) && (
                <li className="flex justify-between gap-3">
                  <span>{t('site.rental.daily')}</span>
                  <span className="font-medium text-primary">{t('site.rental.perDay', { price: money(r.daily_price_cents) })}</span>
                </li>
              )}
              {money(r.replacement_price_cents) && (
                <li className="flex justify-between gap-3">
                  <span>{t('site.rental.replacement')}</span>
                  <span className="font-medium text-primary">{t('site.rental.perDay', { price: money(r.replacement_price_cents) })}</span>
                </li>
              )}
              {money(r.deposit_cents) && (
                <li className="flex justify-between gap-3">
                  <span>{t('site.rental.deposit')}</span>
                  <span className="font-medium">{money(r.deposit_cents)}</span>
                </li>
              )}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">{t('site.rental.conditions')}</p>
          {callButton(t('site.rental.call'))}
        </article>

        <article className="flex flex-col gap-3 rounded-md border bg-background p-5">
          <h3 className="flex items-center gap-2 text-lg font-medium">
            <WarehouseIcon aria-hidden className="size-5 text-primary" />
            {t('site.tires.title')}
          </h3>
          <p className="text-sm text-muted-foreground">{t('site.tires.text')}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {storage.map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-x-3">
                <span>{names.name(s)}</span>
                <span className="font-medium text-primary">{price(s)}</span>
              </li>
            ))}
          </ul>
          {callButton(t('site.tires.call'))}
        </article>
      </div>
    </Section>
  )
}

export function CabinetTeaser({ slug, info, loggedIn }: { slug: string; info: SiteInfo; loggedIn: boolean }) {
  const { t } = useTranslation()
  if (!info.accounts_enabled) return null
  return (
    <Section id="cabinet" className="px-4 pb-12 sm:pb-16">
      <div className="flex flex-col gap-4 rounded-md border-l-4 border-l-primary bg-background p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="cabinet-title" className="text-xl font-medium">
            {t('site.cabinet.title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('site.cabinet.text')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {loggedIn ? (
            <Button asChild>
              <Link to={`/c/${slug}/me`}>{t('portal.myCabinet')}</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link to={`/c/${slug}/signup`}>{t('site.cabinet.signup')}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={`/c/${slug}/login`}>{t('site.login')}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </Section>
  )
}

export function Contacts({ info }: { info: SiteInfo }) {
  const { t } = useTranslation()
  const c = info.company
  const terms = t('orders.print.terms', { returnObjects: true }) as string[]
  return (
    <Section id="contact" className="border-t bg-background px-4 py-12 sm:py-16">
      <div className="grid gap-10 lg:grid-cols-2">
        <div>
          <div id="contact-title">
            <SectionTitle title={t('site.contact.title')} />
          </div>
          <ul className="flex flex-col gap-4">
            {c.address && (
              <li className="flex items-start gap-3">
                <MapPinIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span className="flex flex-col">
                  <span>{c.address}</span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    {t('site.contact.map')}
                    <ExternalLinkIcon className="size-3.5" />
                  </a>
                </span>
              </li>
            )}
            {c.phone && (
              <li className="flex items-center gap-3">
                <PhoneIcon aria-hidden className="size-5 text-primary" />
                <a href={telHref(c.phone)} className="text-lg font-medium hover:underline">
                  {c.phone}
                </a>
              </li>
            )}
            {c.email && (
              <li className="flex items-center gap-3">
                <MailIcon aria-hidden className="size-5 text-primary" />
                <a href={`mailto:${c.email}`} className="hover:underline">
                  {c.email}
                </a>
              </li>
            )}
            <li className="flex items-center gap-3">
              <ClockIcon aria-hidden className="size-5 text-primary" />
              <span>
                {t('brand.hours')} <span className="text-muted-foreground">· {t('site.contact.weekend')}</span>
              </span>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="mb-4 text-lg font-medium">{t('site.terms.title')}</h2>
          <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
            {terms.map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                {line}
              </li>
            ))}
            <li className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {t('site.terms.oldParts')}
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {t('orders.print.pricesNote')}
            </li>
          </ul>
        </div>
      </div>
    </Section>
  )
}

/** Phone: booking and call always at hand at the bottom of the screen. */
export function MobileActionBar({ slug, info }: { slug: string; info: SiteInfo }) {
  const { t } = useTranslation()
  const phone = info.company.phone
  if (!info.booking_enabled && !phone) return null
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
      {info.booking_enabled && (
        <Button asChild className="h-11 flex-1">
          <Link to={`/book/${slug}`}>
            <CalendarPlusIcon />
            {t('site.bar.book')}
          </Link>
        </Button>
      )}
      {phone && (
        <Button asChild variant="outline" className="h-11 flex-1">
          <a href={telHref(phone)}>
            <PhoneIcon />
            {t('site.bar.call')}
          </a>
        </Button>
      )}
    </div>
  )
}
