import { z } from 'zod'

import type { Tables } from '@/lib/database.types'
import { fromTallinn, toTallinn } from '@/lib/tallinn-time'

export type Appointment = Tables<'appointments'>

const orNull = (v: string) => (v === '' ? null : v)
const text = (max: number) => z.string().trim().max(max, { error: 'validation.tooLong' })

export const appointmentSchema = z
  .object({
    customerId: z.string(),
    contactName: text(200),
    contactPhone: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\+?[0-9 ()-]{5,20}$/.test(v), { error: 'validation.phone' }),
    vehicleId: z.string(),
    assignedTo: z.string(),
    serviceId: z.string(),
    title: text(200),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'validation.required' }),
    time: z.string().regex(/^\d{2}:\d{2}$/, { error: 'validation.required' }),
    duration: z.string().regex(/^\d{1,3}$/),
    notes: text(2000),
  })
  .refine((v) => v.customerId !== '' || v.contactName !== '', {
    path: ['contactName'],
    error: 'calendar.needCustomer',
  })

export type AppointmentValues = z.infer<typeof appointmentSchema>

export function toAppointmentRow(v: AppointmentValues) {
  const start = fromTallinn(v.date, v.time)
  const end = new Date(start.getTime() + Number(v.duration) * 60_000)
  const known = v.customerId !== ''
  return {
    customer_id: orNull(v.customerId),
    vehicle_id: known ? orNull(v.vehicleId) : null,
    contact_name: known ? null : orNull(v.contactName),
    contact_phone: known ? null : orNull(v.contactPhone),
    assigned_to: orNull(v.assignedTo),
    service_id: orNull(v.serviceId),
    title: orNull(v.title),
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    notes: orNull(v.notes),
  }
}

export function toAppointmentValues(a: Appointment): AppointmentValues {
  const start = toTallinn(a.starts_at)
  const minutes = Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60_000)
  return {
    customerId: a.customer_id ?? '',
    contactName: a.contact_name ?? '',
    contactPhone: a.contact_phone ?? '',
    vehicleId: a.vehicle_id ?? '',
    assignedTo: a.assigned_to ?? '',
    serviceId: a.service_id ?? '',
    title: a.title ?? '',
    date: start.date,
    time: start.time,
    duration: String(minutes),
    notes: a.notes ?? '',
  }
}
