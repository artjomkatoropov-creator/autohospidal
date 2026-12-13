// Sends one queued notification by email (Resend API).
//
// The app inserts the row (status 'queued', RLS-checked: recipient is the
// customer's own email) and calls this function with its id. We re-read the
// row with the caller's token, so a user can only send what they can see.
//
// Secrets (Supabase → Edge Functions → Secrets), none in git:
//   RESEND_API_KEY      — API key of the email service
//   NOTIFY_FROM_EMAIL   — sender, e.g. "Autohospidal <info@autohospidal.ee>"
// Without them the row is marked failed / not_configured and the app offers
// to send from the staff's own mail program instead.
//
// No personal data is logged.

import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const authorization = req.headers.get('Authorization') ?? ''

  let id: unknown
  try {
    ;({ id } = await req.json())
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'bad_request' }, 400)

  // 1. As the caller: RLS decides whether they may see this notification.
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } })
  const { data: n, error } = await asUser
    .from('notifications')
    .select('id, channel, recipient, subject, body, status')
    .eq('id', id)
    .maybeSingle()
  if (error || !n) return json({ error: 'not_found' }, 404)
  if (n.status !== 'queued') return json({ status: n.status })

  const admin = createClient(url, serviceKey)
  const finish = async (status: 'sent' | 'failed', errorCode: string | null) => {
    const { error: updateError } = await admin
      .from('notifications')
      .update({ status, error: errorCode, sent_at: status === 'sent' ? new Date().toISOString() : null })
      .eq('id', n.id)
      .eq('status', 'queued')
    if (updateError) {
      console.error('send-notification: update failed', updateError.code)
      return json({ error: 'update_failed' }, 500)
    }
    return json({ status, error: errorCode })
  }

  if (n.channel !== 'email') return finish('failed', 'channel_not_supported')

  const apiKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('NOTIFY_FROM_EMAIL')
  if (!apiKey || !from) return finish('failed', 'not_configured')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [n.recipient], subject: n.subject ?? '', text: n.body }),
  })
  if (!res.ok) {
    console.error('send-notification: provider status', res.status)
    return finish('failed', `provider_${res.status}`)
  }
  return finish('sent', null)
})
