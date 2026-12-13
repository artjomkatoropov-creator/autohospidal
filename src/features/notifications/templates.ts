import { formatPlate } from '@/features/customers/plate'
import { formatMoney } from '@/lib/format'

/**
 * Message templates in the CUSTOMER's language (not the staff UI language).
 * These are message content, so they live here and not in the UI locale files.
 */
export type MessageLanguage = 'et' | 'ru' | 'en'
export type Channel = 'email' | 'sms'

export type ReadyMessageData = {
  customerName: string
  plate: string | null
  vehicleLabel: string | null
  orderNumber: string
  totalCents: number
  companyName: string
  companyPhone: string | null
  companyAddress: string | null
}

const TEXT = {
  et: {
    subject: (d: ReadyMessageData) => `Teie auto on valmis – ${d.companyName}`,
    hello: (name: string) => `Tere, ${name}!`,
    ready: (car: string) => `Teie auto ${car} on valmis ja ootab Teid.`,
    order: (no: string, total: string) => `Töökäsk ${no}, summa ${total}.`,
    phone: 'Tel',
    smsReady: (car: string) => `Tere! Teie auto ${car} on valmis.`,
    smsOrder: (no: string, total: string) => `Töökäsk ${no}, ${total}.`,
  },
  ru: {
    subject: (d: ReadyMessageData) => `Ваш автомобиль готов – ${d.companyName}`,
    hello: (name: string) => `Здравствуйте, ${name}!`,
    ready: (car: string) => `Ваш автомобиль ${car} готов, можно забирать.`,
    order: (no: string, total: string) => `Заказ-наряд ${no}, сумма ${total}.`,
    phone: 'Тел.',
    smsReady: (car: string) => `Здравствуйте! Ваш автомобиль ${car} готов.`,
    smsOrder: (no: string, total: string) => `Заказ ${no}, ${total}.`,
  },
  en: {
    subject: (d: ReadyMessageData) => `Your car is ready – ${d.companyName}`,
    hello: (name: string) => `Hello ${name},`,
    ready: (car: string) => `your car ${car} is ready for pick-up.`,
    order: (no: string, total: string) => `Work order ${no}, total ${total}.`,
    phone: 'Tel',
    smsReady: (car: string) => `Hello! Your car ${car} is ready.`,
    smsOrder: (no: string, total: string) => `Order ${no}, ${total}.`,
  },
} as const

function carText(d: ReadyMessageData) {
  return [d.vehicleLabel, d.plate && `(${formatPlate(d.plate)})`].filter(Boolean).join(' ').trim() || '—'
}

export function readyMessage(lang: MessageLanguage, channel: Channel, d: ReadyMessageData) {
  const tx = TEXT[lang]
  const total = formatMoney(d.totalCents, lang)
  const car = carText(d)
  if (channel === 'sms') {
    const body = [tx.smsReady(car), tx.smsOrder(d.orderNumber, total), [d.companyName, d.companyPhone].filter(Boolean).join(', ')].join(' ')
    return { subject: null, body }
  }
  const body = [
    tx.hello(d.customerName),
    '',
    tx.ready(car),
    tx.order(d.orderNumber, total),
    '',
    d.companyName,
    d.companyAddress,
    d.companyPhone ? `${tx.phone} ${d.companyPhone}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
  return { subject: tx.subject(d), body }
}

export type TireSeasonData = {
  customerName: string
  plate: string | null
  kind: 'autumn' | 'spring'
  companyName: string
  companyPhone: string | null
}

const TIRE_TEXT = {
  et: {
    subject: (d: TireSeasonData) => `Rehvivahetuse aeg – ${d.companyName}`,
    autumn: 'Talverehvid ootavad Teid meie rehvihotellis.',
    spring: 'Suverehvid ootavad Teid meie rehvihotellis.',
    car: (car: string) => `Auto: ${car}.`,
    book: (phone: string | null) => (phone ? `Broneerige vahetusaeg: ${phone}.` : 'Broneerige vahetusaeg.'),
    hello: (name: string) => `Tere, ${name}!`,
  },
  ru: {
    subject: (d: TireSeasonData) => `Пора менять шины – ${d.companyName}`,
    autumn: 'Ваши зимние шины ждут вас в нашем шинном отеле.',
    spring: 'Ваши летние шины ждут вас в нашем шинном отеле.',
    car: (car: string) => `Автомобиль: ${car}.`,
    book: (phone: string | null) => (phone ? `Запишитесь на смену шин: ${phone}.` : 'Запишитесь на смену шин.'),
    hello: (name: string) => `Здравствуйте, ${name}!`,
  },
  en: {
    subject: (d: TireSeasonData) => `Time to change tyres – ${d.companyName}`,
    autumn: 'Your winter tyres are waiting in our tyre hotel.',
    spring: 'Your summer tyres are waiting in our tyre hotel.',
    car: (car: string) => `Car: ${car}.`,
    book: (phone: string | null) => (phone ? `Book a tyre change: ${phone}.` : 'Book a tyre change.'),
    hello: (name: string) => `Hello ${name},`,
  },
} as const

export function tireSeasonMessage(lang: MessageLanguage, channel: Channel, d: TireSeasonData) {
  const tx = TIRE_TEXT[lang]
  const car = d.plate ? tx.car(formatPlate(d.plate)) : null
  const lines = [tx.hello(d.customerName), tx[d.kind], car, tx.book(d.companyPhone), d.companyName].filter(
    (l): l is string => l !== null,
  )
  return channel === 'sms'
    ? { subject: null, body: lines.join(' ') }
    : { subject: tx.subject(d), body: [lines[0], '', ...lines.slice(1, -1), '', d.companyName].join('\n') }
}
