import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

import type { Channel, MessageLanguage } from './templates'

export const notificationsQueryKey = ['notifications'] as const

export function useOrderNotifications(orderId: string) {
  return useQuery({
    queryKey: [...notificationsQueryKey, 'order', orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, channel, recipient, status, error, sent_at, created_at')
        .eq('work_order_id', orderId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export type NewNotification = {
  companyId: string
  customerId: string
  orderId: string | null
  template?: 'order_ready' | 'tire_season'
  channel: Channel
  language: MessageLanguage
  recipient: string
  subject: string | null
  body: string
}

/** Result of a send: 'manual' (staff's own app), 'sent' or 'failed' + reason. */
export type SendResult = { status: 'manual' | 'sent' | 'failed'; error?: string | null }

export function useSendNotification() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ n, mode }: { n: NewNotification; mode: 'manual' | 'service' }): Promise<SendResult> => {
      const { data, error } = await supabase
        .from('notifications')
        .insert({
          company_id: n.companyId,
          customer_id: n.customerId,
          work_order_id: n.orderId,
          template: n.template ?? 'order_ready',
          channel: n.channel,
          language: n.language,
          recipient: n.recipient,
          subject: n.subject,
          body: n.body,
          status: mode === 'manual' ? 'manual' : 'queued',
        })
        .select('id')
        .single()
      if (error) throw error
      if (mode === 'manual') return { status: 'manual' }

      const res = await supabase.functions.invoke<SendResult>('send-notification', { body: { id: data.id } })
      if (res.error || !res.data) return { status: 'failed', error: 'unavailable' }
      return res.data
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationsQueryKey }),
  })
}
