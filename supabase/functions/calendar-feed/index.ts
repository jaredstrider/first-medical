// Personal iCalendar feed: each user subscribes once in Google Calendar (or
// iPhone settings) and their due tube changes, steal-target conversion windows
// and open tasks appear in their own calendar automatically.
//
// Auth: the per-user secret token in calendar_tokens.token (unguessable UUID,
// readable only by its owner) passed as ?token=. Calendar apps cannot send JWT
// headers, so verify_jwt is off and the token IS the credential, same model as
// Google's own secret calendar URLs.
import { createClient } from 'jsr:@supabase/supabase-js@2'

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

function dateStamp(d: string): string {
  return d.slice(0, 10).replaceAll('-', '')
}

function nextDay(d: string): string {
  const dt = new Date(d.slice(0, 10) + 'T00:00:00Z')
  dt.setUTCDate(dt.getUTCDate() + 1)
  return dt.toISOString().slice(0, 10).replaceAll('-', '')
}

Deno.serve(async (req: Request) => {
  const token = new URL(req.url).searchParams.get('token')
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
    return new Response('Not found', { status: 404 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )

  const { data: tok } = await supabase
    .from('calendar_tokens')
    .select('user_id')
    .eq('token', token)
    .maybeSingle()
  if (!tok) return new Response('Not found', { status: 404 })

  const { data: user } = await supabase
    .from('profiles')
    .select('id, full_name, role, region_id, active')
    .eq('id', tok.user_id)
    .single()
  if (!user || !user.active) return new Response('Not found', { status: 404 })

  // same visibility as the app: CFs their caseload, reps their region, admins all
  let pq = supabase
    .from('patients')
    .select('id, first_name, last_name, next_due_date, current_tube, is_steal_target, competitor_product, hospital, status, archived_at, assigned_cf, region_id')
    .eq('status', 'active')
    .is('archived_at', null)
    .not('next_due_date', 'is', null)
  if (user.role === 'cf') pq = pq.eq('assigned_cf', user.id)
  else if (user.role === 'rep') pq = pq.eq('region_id', user.region_id)
  const { data: patients } = await pq

  const { data: tasks } = await supabase
    .from('tasks')
    .select('id, title, detail, due_on, done, patient:patients(first_name, last_name)')
    .eq('assigned_to', user.id)
    .eq('done', false)

  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//First Medical//Tube Change Tracking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:First Medical - Tube Changes',
    'X-WR-TIMEZONE:Africa/Johannesburg',
  ]

  for (const p of patients ?? []) {
    const name = `${p.first_name} ${p.last_name}`
    const summary = p.is_steal_target
      ? `STEAL WINDOW: ${name}${p.competitor_product ? ` (on ${p.competitor_product})` : ''}`
      : `Tube change due: ${name}${p.current_tube ? ` (${p.current_tube})` : ''}`
    const desc = p.is_steal_target
      ? `Conversion window: get in before their next change and convert to a First Medical product.${p.hospital ? ` Hospital: ${p.hospital}.` : ''}`
      : `Scheduled tube change.${p.hospital ? ` Hospital: ${p.hospital}.` : ''}`
    lines.push(
      'BEGIN:VEVENT',
      `UID:patient-${p.id}@firstmedical`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dateStamp(p.next_due_date)}`,
      `DTEND;VALUE=DATE:${nextDay(p.next_due_date)}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder',
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
    )
  }

  for (const t of tasks ?? []) {
    const patient = t.patient ? ` (${(t.patient as { first_name: string; last_name: string }).first_name} ${(t.patient as { first_name: string; last_name: string }).last_name})` : ''
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${t.id}@firstmedical`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dateStamp(t.due_on)}`,
      `DTEND;VALUE=DATE:${nextDay(t.due_on)}`,
      `SUMMARY:${icsEscape(`Task: ${t.title}${patient}`)}`,
      ...(t.detail ? [`DESCRIPTION:${icsEscape(t.detail)}`] : []),
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')

  return new Response(lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="first-medical.ics"',
      'Cache-Control': 'no-store',
    },
  })
})
