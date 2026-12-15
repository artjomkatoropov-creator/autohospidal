import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { useAuth } from '@/features/auth/auth-context'
import { errorToKey } from '@/lib/errors'
import type { TranslationKey } from '@/lib/i18n/types'
import { supabase } from '@/lib/supabase'
import { addDays, fromTallinn } from '@/lib/tallinn-time'

export type Shift = {
  id: string
  user_id: string
  started_at: string
  ended_at: string | null
  note: string | null
  edited_at: string | null
}

const COLUMNS = 'id, user_id, started_at, ended_at, note, edited_at'

/** A running timer older than this is probably forgotten. */
export const FORGOTTEN_MS = 12 * 3600_000

/** The caller's running shift (null when not at work). */
export function useMyOpenShift() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['shifts', 'open', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('work_shifts').select(COLUMNS).eq('user_id', user!.id).is('ended_at', null).maybeSingle()
      if (error) throw error
      return data as Shift | null
    },
  })
}

/** Shifts of one person that started in [from, to] (Tallinn dates), newest first. */
export function useShifts(userId: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ['shifts', 'list', userId, from, to],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_shifts')
        .select(COLUMNS)
        .eq('user_id', userId!)
        .gte('started_at', fromTallinn(from, '00:00').toISOString())
        .lt('started_at', fromTallinn(addDays(to, 1), '00:00').toISOString())
        .order('started_at', { ascending: false })
      if (error) throw error
      return data as Shift[]
    },
  })
}

/** Owner: who is at work right now. */
export function useOpenShifts(enabled: boolean) {
  return useQuery({
    queryKey: ['shifts', 'open-all'],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('work_shifts')
        .select(`${COLUMNS}, person:profiles!work_shifts_user_id_fkey(full_name)`)
        .is('ended_at', null)
        .order('started_at')
      if (error) throw error
      return data
    },
  })
}

function useShiftMutation<T>(fn: (input: T) => PromiseLike<{ error: unknown }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: T) => {
      const { error } = await fn(input)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shifts'] }),
  })
}

export function useStartShift() {
  return useShiftMutation(() => supabase.rpc('start_shift'))
}

export function useStopShift() {
  return useShiftMutation(() => supabase.rpc('stop_shift'))
}

export type SaveShiftInput = { id?: string; userId: string; startedAt: Date; endedAt: Date | null; note: string }

/** Owner: add or correct a shift. */
export function useSaveShift() {
  return useShiftMutation((v: SaveShiftInput) =>
    supabase.rpc('save_shift', {
      p_user: v.userId,
      p_started_at: v.startedAt.toISOString(),
      // the generated type says string, but the function accepts null for a running shift
      p_ended_at: v.endedAt ? v.endedAt.toISOString() : (null as unknown as string),
      p_note: v.note,
      p_id: v.id,
    }),
  )
}

export function useDeleteShift() {
  return useShiftMutation((id: string) => supabase.rpc('delete_shift', { p_id: id }))
}

/** Clear messages for the shift functions' own errors. */
export function shiftErrorKey(error: unknown): TranslationKey {
  const message = typeof error === 'object' && error && 'message' in error ? String(error.message) : ''
  if (message.includes('shift too long')) return 'shifts.errors.tooLong'
  if (message.includes('time in the future')) return 'shifts.errors.future'
  if (message.includes('end time required')) return 'shifts.errors.endRequired'
  if (message.includes('no running shift')) return 'shifts.errors.notRunning'
  if (typeof error === 'object' && error && 'code' in error && error.code === '23514') return 'shifts.errors.invalid'
  return errorToKey(error)
}

/** Milliseconds a shift lasted (or has lasted so far). */
export function shiftMs(shift: Pick<Shift, 'started_at' | 'ended_at'>, now = Date.now()): number {
  return Math.max(0, (shift.ended_at ? new Date(shift.ended_at).getTime() : now) - new Date(shift.started_at).getTime())
}

/** 3h 5min → "3:05". */
export function formatHours(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** Current time that re-renders every `everyMs`. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), everyMs)
    return () => window.clearInterval(id)
  }, [everyMs])
  return now
}
