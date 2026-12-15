import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { supabase } from '@/lib/supabase'

const myReviewSchema = z
  .object({
    can_review: z.boolean(),
    mechanic_name: z.string().nullable(),
    review: z
      .object({ workshop_rating: z.number(), mechanic_rating: z.number().nullable(), comment: z.string().nullable(), created_at: z.string() })
      .nullable(),
  })
  .nullable()

const unreviewedSchema = z.array(
  z.object({ id: z.string(), number_year: z.number(), number: z.number(), vehicle_label: z.string().nullable(), delivered_at: z.string() }),
)

const ratingsSchema = z.object({
  workshop: z.object({ avg: z.number().nullable(), count: z.number() }).nullable(),
  mechanics: z.array(z.object({ user_id: z.string(), full_name: z.string(), avg: z.number(), count: z.number() })),
})
export type Ratings = z.infer<typeof ratingsSchema>

/** Customer: can I rate this order, and my review if I did. */
export function useMyOrderReview(orderId: string) {
  return useQuery({
    queryKey: ['my-review', orderId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_order_review', { p_order: orderId })
      if (error) throw error
      return myReviewSchema.parse(data)
    },
  })
}

/** Customer: delivered orders of the last 60 days without a review. */
export function useMyUnreviewedOrders() {
  return useQuery({
    queryKey: ['my-unreviewed'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_unreviewed_orders')
      if (error) throw error
      return unreviewedSchema.parse(data)
    },
  })
}

export function useSubmitReview(orderId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { workshop: number; mechanic: number | null; comment: string }) => {
      const { error } = await supabase.rpc('submit_review', {
        p_order: orderId,
        p_workshop: v.workshop,
        // the function ignores the mechanic stars when the order had no mechanic
        p_mechanic: v.mechanic ?? (null as unknown as number),
        p_comment: v.comment,
      })
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-review', orderId] })
      void qc.invalidateQueries({ queryKey: ['my-unreviewed'] })
    },
  })
}

/** Staff: reviews visible to me (owner: all, mechanic: of my work), newest first. */
export function useReviews(enabled = true) {
  return useQuery({
    queryKey: ['reviews'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reviews')
        .select(
          'id, workshop_rating, mechanic_rating, comment, is_public, created_at, mechanic_id, work_order:work_orders(id, number_year, number, vehicle_label), customer:customers(name), mechanic:profiles!reviews_mechanic_id_fkey(full_name)',
        )
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data
    },
  })
}

/** Averages: workshop + every mechanic (owner) or only mine (mechanic). */
export function useReviewRatings(enabled = true) {
  return useQuery({
    queryKey: ['reviews', 'ratings'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('review_ratings')
      if (error) throw error
      return ratingsSchema.parse(data)
    },
  })
}

export function useSetReviewPublic() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; isPublic: boolean }) => {
      const { error } = await supabase.rpc('set_review_public', { p_id: v.id, p_public: v.isPublic })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews'] }),
  })
}
