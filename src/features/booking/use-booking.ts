import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { appointmentsQueryKey } from '@/features/appointments/use-appointments'
import { catalogQueryKey } from '@/features/catalog/use-catalog'
import { useCurrentProfile } from '@/features/company/use-current-profile'
import { supabase } from '@/lib/supabase'

// ---------------------------------------------------------------------------
// Public side (website visitors, not logged in)
// ---------------------------------------------------------------------------

const infoSchema = z.object({
  company: z.object({ name: z.string(), phone: z.string().nullable(), address: z.string().nullable() }),
  days_ahead: z.number(),
  accounts_enabled: z.boolean(),
  require_account: z.boolean(),
  services: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      name_ru: z.string().nullable(),
      description: z.string().nullable(),
      description_ru: z.string().nullable(),
      category: z.string(),
      duration_min: z.number(),
      price_cents: z.number(),
      price_is_from: z.boolean(),
      unit: z.string(),
    }),
  ),
})
export type PublicBookingInfo = z.infer<typeof infoSchema>
export type PublicService = PublicBookingInfo['services'][number]

export function usePublicBookingInfo(slug: string) {
  return useQuery({
    queryKey: ['public-booking', slug],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_booking_info', { p_slug: slug })
      if (error) throw error
      return data === null ? null : infoSchema.parse(data)
    },
  })
}

export function usePublicSlots(slug: string, serviceId: string | null, date: string | null) {
  return useQuery({
    queryKey: ['public-booking', slug, 'slots', serviceId, date],
    enabled: !!serviceId && !!date,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_booking_slots', {
        p_slug: slug,
        p_service_id: serviceId!,
        p_date: date!,
      })
      if (error) throw error
      return data
    },
  })
}

export type BookRequest = {
  serviceId: string
  date: string
  time: string
  name: string
  phone: string
  email: string
  car: string
  note: string
  consent: boolean
}

export const BOOKING_ERRORS = ['closed', 'invalid', 'consent', 'slot_taken', 'rate_limited', 'account_required', 'not_customer'] as const
export type BookingErrorCode = (typeof BOOKING_ERRORS)[number] | 'unknown'

export function bookingErrorCode(error: unknown): BookingErrorCode {
  const message = (error as { message?: string } | null)?.message ?? ''
  return (BOOKING_ERRORS as readonly string[]).includes(message) ? (message as BookingErrorCode) : 'unknown'
}

const bookedSchema = z.object({ ref: z.string(), date: z.string(), time: z.string(), service: z.string() })

export function usePublicBook(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (r: BookRequest) => {
      const { data, error } = await supabase.rpc('public_book', {
        p_slug: slug,
        p_service_id: r.serviceId,
        p_date: r.date,
        p_time: r.time,
        p_name: r.name,
        p_phone: r.phone,
        p_email: r.email,
        p_car: r.car,
        p_note: r.note,
        p_consent: r.consent,
      })
      if (error) throw error
      return bookedSchema.parse(data)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['public-booking', slug, 'slots'] }),
  })
}

export type CustomerBookRequest = { serviceId: string; date: string; time: string; vehicleId: string | null; car: string; note: string }

/** Logged-in customer books: name and phone come from their cabinet. */
export function useBookAsCustomer(slug: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (r: CustomerBookRequest) => {
      const { data, error } = await supabase.rpc('book_as_customer', {
        p_slug: slug,
        p_service_id: r.serviceId,
        p_date: r.date,
        p_time: r.time,
        ...(r.vehicleId ? { p_vehicle_id: r.vehicleId } : { p_car: r.car }),
        p_note: r.note,
      })
      if (error) throw error
      return bookedSchema.parse(data)
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['public-booking', slug, 'slots'] }),
        queryClient.invalidateQueries({ queryKey: ['cabinet'] }),
      ]),
  })
}

// ---------------------------------------------------------------------------
// Staff side (settings)
// ---------------------------------------------------------------------------

export const bookingSettingsQueryKey = ['booking-settings'] as const

export function useBookingSettings() {
  return useQuery({
    queryKey: bookingSettingsQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase.from('booking_settings').select('*').maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export type BookingSettingsInput = {
  enabled: boolean
  slug: string
  capacity: number
  days_ahead: number
  accounts_enabled: boolean
  require_account: boolean
}

export function useSaveBookingSettings() {
  const queryClient = useQueryClient()
  const { data: profile } = useCurrentProfile()
  return useMutation({
    mutationFn: async (values: BookingSettingsInput) => {
      if (!profile?.company) throw new Error('forbidden')
      // Update if the row exists, else insert (company_id itself is not updatable).
      const updated = await supabase.from('booking_settings').update(values).eq('company_id', profile.company.id).select('company_id')
      if (updated.error) throw updated.error
      if (updated.data.length > 0) return
      const { error } = await supabase.from('booking_settings').insert({ company_id: profile.company.id, ...values })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: bookingSettingsQueryKey }),
  })
}

export function useSetBookable() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, bookable }: { id: string; bookable: boolean }) => {
      const { data, error } = await supabase.from('service_catalog').update({ bookable }).eq('id', id).select('id')
      if (error) throw error
      if (data.length === 0) throw new Error('forbidden')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: catalogQueryKey }),
  })
}

/** Latest bookings made on the website. */
export function useOnlineBookings() {
  return useQuery({
    queryKey: [...appointmentsQueryKey, 'online'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select('id, title, starts_at, status, contact_name, contact_phone, car_text, created_at, customer:customers(name), vehicle:vehicles(plate)')
        .eq('source', 'online')
        .order('created_at', { ascending: false })
        .limit(20)
      if (error) throw error
      return data
    },
  })
}

/** "Autohospidal OÜ" → "autohospidal" */
export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(oü|ou|as|mtü|fie)\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return s.length >= 3 ? s : `${s}-booking`.replace(/^-/, '')
}
