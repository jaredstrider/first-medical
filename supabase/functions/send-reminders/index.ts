// Daily reminder sweep.
// - Tube changes: upcoming (14d before) / due (on the day) / overdue (7d past)
// - Steal targets: same stages but worded as a conversion window, since the
//   patient is on a competitor product and the point is getting in FIRST
// - Tasks: reminder to the assignee on the due date and again 2 days past
// Each (patient|task, due_date, stage) fires exactly once via reminders_sent.
// Emails go out via Resend when RESEND_API_KEY is configured; in-app
// notifications are always created.
//
// Caller check: only the pg_cron job may run this. It sends the Vault secret
// 'send_reminders_secret' as x-cron-secret; reminders_caller_ok() compares it
// inside the database, so the secret never lives in this function. verify_jwt
// is off because the cron job sends that secret, not a JWT.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const STAGES = [
  { key: 'upcoming', minDaysPast: -14 },
  { key: 'due', minDaysPast: 0 },
  { key: 'overdue', minDaysPast: 7 },
]

Deno.serve(async (req: Request) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const { data: callerOk } = await supabase.rpc('reminders_caller_ok', {
    p_secret: req.headers.get('x-cron-secret') ?? '',
  })
  if (callerOk !== true) return new Response('Forbidden', { status: 403 })

  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const daysPastOf = (d: string) =>
    Math.round((today.getTime() - new Date(d + 'T00:00:00Z').getTime()) / 86_400_000)

  const { data: patients, error } = await supabase
    .from('patients')
    .select('id, first_name, last_name, next_due_date, current_tube, region_id, assigned_cf, is_steal_target, competitor_product')
    .eq('status', 'active')
    .is('archived_at', null)
    .not('next_due_date', 'is', null)
  if (error) {
    console.error('patients query failed', error.message)
    return Response.json({ ok: false }, { status: 500 })
  }

  const { data: staff } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, region_id')
    .eq('active', true)

  const resendKey = Deno.env.get('RESEND_API_KEY')
  const emailErrors: string[] = []
  let notified = 0

  async function sendEmail(to: { email: string; full_name: string }, subject: string, text: string) {
    if (!resendKey || !to.email) return
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: Deno.env.get('REMINDER_FROM') ?? 'First Medical <onboarding@resend.dev>',
        to: to.email,
        subject,
        text: `Hi ${to.full_name},\n\n${text}\n\nOpen the tracking system to review.\n\nFirst Medical`,
      }),
    })
    if (!res.ok) emailErrors.push(`${to.email}: ${res.status}`)
  }

  // ---------- tube changes and steal windows ----------
  for (const p of patients ?? []) {
    const daysPast = daysPastOf(p.next_due_date)
    const stage = [...STAGES].reverse().find((s) => daysPast >= s.minDaysPast)
    if (!stage) continue

    const { error: dupErr } = await supabase
      .from('reminders_sent')
      .insert({ patient_id: p.id, due_date: p.next_due_date, stage: stage.key })
    if (dupErr) continue // already sent

    const recipients = (staff ?? []).filter(
      (s) =>
        s.role === 'admin' ||
        s.id === p.assigned_cf ||
        (s.role === 'rep' && s.region_id !== null && s.region_id === p.region_id),
    )

    const name = `${p.first_name} ${p.last_name}`
    let title: string
    let body: string
    if (p.is_steal_target) {
      const product = p.competitor_product ? ` (on ${p.competitor_product})` : ''
      if (stage.key === 'upcoming') {
        title = `Steal window opening: ${name}`
        body = `${name}${product} is due for a change around ${p.next_due_date}. Get in before the competitor does and convert them to a First Medical product.`
      } else if (stage.key === 'due') {
        title = `Steal window NOW: ${name}`
        body = `${name}${product} is due for their change now. This is the moment to convert them.`
      } else {
        title = `Steal window closing: ${name}`
        body = `${name}${product} was due ${p.next_due_date}. If the competitor has not changed them yet there may still be time.`
      }
    } else {
      const label = stage.key === 'upcoming' ? 'due in 2 weeks' : stage.key === 'due' ? 'due now' : 'overdue'
      title = `Tube change ${label}: ${name}`
      body = `${p.current_tube ?? 'Tube'} change for ${name} is ${label} (scheduled ${p.next_due_date}).`
    }

    await supabase.from('notifications').insert(
      recipients.map((r) => ({ user_id: r.id, patient_id: p.id, title, body })),
    )
    for (const r of recipients) await sendEmail(r, title, body)
    notified++
  }

  // ---------- tasks ----------
  const { data: tasks } = await supabase
    .from('tasks')
    .select('id, title, due_on, assigned_to, patient_id, patient:patients(first_name, last_name)')
    .eq('done', false)

  let taskReminders = 0
  for (const t of tasks ?? []) {
    const daysPast = daysPastOf(t.due_on)
    const stage = daysPast >= 2 ? 'overdue' : daysPast >= 0 ? 'due' : null
    if (!stage) continue

    const { error: dupErr } = await supabase
      .from('reminders_sent')
      .insert({ task_id: t.id, due_date: t.due_on, stage })
    if (dupErr) continue

    const assignee = (staff ?? []).find((s) => s.id === t.assigned_to)
    if (!assignee) continue

    const pat = t.patient as { first_name: string; last_name: string } | null
    const suffix = pat ? ` (${pat.first_name} ${pat.last_name})` : ''
    const title = stage === 'due' ? `Task due today: ${t.title}` : `Task overdue: ${t.title}`
    const body = `${t.title}${suffix} was due ${t.due_on}.`

    await supabase.from('notifications').insert({ user_id: assignee.id, patient_id: t.patient_id, title, body })
    await sendEmail(assignee, title, body)
    taskReminders++
  }

  // details go to the function log only, never back to the caller
  console.log(JSON.stringify({
    checked: patients?.length ?? 0,
    remindersSent: notified,
    taskReminders,
    emailEnabled: !!resendKey,
    emailErrors,
  }))
  return Response.json({ ok: true })
})
