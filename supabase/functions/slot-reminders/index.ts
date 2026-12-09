// 🔔 Daily time-slot push notifications (Morning / Day / Evening / Night).
// Runs every 15 minutes (pg_cron, same x-job-secret pattern as check-reminders). For every athlete whose slot time
// (their own times from athlete_profiles.pdp_notes.__notify, else 07:30 / 12:30 / 17:30 / 21:00, UK time) has just
// passed, it works out what's still to do in that slot -- the same list as the Home card in the app -- and sends ONE
// push to the athlete's phones and to any linked parent's phones. slot_push_log stops a slot sending twice a day.
// Nothing sends if the slot has nothing left, the slot is switched off, or reminders / phone notifications are off.

import { createClient } from 'npm:@supabase/supabase-js@2'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const FUNCTIONS_URL = Deno.env.get('SUPABASE_URL')!.replace('.supabase.co', '.functions.supabase.co')
const JOB_SECRET = Deno.env.get('JOB_SECRET')
const jobAllowed = (req: Request) => !!JOB_SECRET && req.headers.get('x-job-secret') === JOB_SECRET

// keep in step with src/lib/slots.js
const SLOTS = [
  { key: 'morning', label: 'Morning', icon: '🌅', time: '07:30' },
  { key: 'day', label: 'Day', icon: '☀️', time: '12:30' },
  { key: 'evening', label: 'Evening', icon: '🌆', time: '17:30' },
  { key: 'night', label: 'Night', icon: '🌙', time: '21:00' },
]
const SLOT_OF: Record<string, string> = {
  physical: 'morning', running: 'morning', tests: 'morning',
  'wellbeing:sleep': 'morning', 'wellbeing:productivity': 'day', 'wellbeing:outdoors': 'evening', 'wellbeing:talk': 'evening',
  'wellbeing:creative': 'evening', 'wellbeing:nutrition': 'night', 'wellbeing:hydration': 'night', 'wellbeing:screenFree': 'night', 'wellbeing:journal': 'night',
  'mentality:meditation': 'morning', 'mentality:coldWater': 'morning', 'mentality:visualisation': 'morning',
  'mentality:eyeTracking': 'day', 'mentality:activeRecovery': 'day', 'mentality:coachability': 'day',
  'mentality:chess': 'evening', 'mentality:gaming': 'evening', 'mentality:reading': 'night', 'mentality:gratitude': 'night',
  technique: 'day', tactical: 'day', pdp: 'day', mtp: 'day', checkout: 'night', streak: 'night',
}
const WELLBEING = [['sleep', 'Sleep'], ['nutrition', 'Nutrition'], ['hydration', 'Hydration'], ['outdoors', 'Outdoors'], ['talk', 'Talk'],
  ['screenFree', 'Screen free'], ['journal', 'Journal'], ['creative', 'Creative task'], ['productivity', 'Productivity']]
const MENTALITY = [['meditation', 'Meditation'], ['visualisation', 'Visualisation'], ['chess', 'Play chess'], ['reading', 'Reading'],
  ['gaming', 'Gaming (combat)'], ['eyeTracking', 'Eye tracking drills'], ['coldWater', 'Cold water training'],
  ['activeRecovery', 'Active recovery day'], ['gratitude', 'Self gratitude'], ['coachability', 'Coachability']]
const RUN_CATS: Record<string, string> = { 'Running: Timed Sprints': 'Timed Sprints', 'Running: Timed Distance Run': 'Timed Distance Run', 'Running: Interval': 'Interval' }
const PHYS_FIELDS: Record<string, string> = { 'Running': 'running', 'Watt Bike': 'watt_bike', 'Bodyweight': 'bodyweight', 'Stretch flows': 'stretch_flows', 'SnC': 'snc', 'Other session': 'other_session' }

// keep in step with src/lib/slots.js
const MENTAL_DAILY_POOL = ['meditation', 'visualisation', 'chess', 'reading', 'gaming', 'eyeTracking', 'coldWater', 'activeRecovery', 'gratitude', 'coachability']
function dailyMentalPick(dateStr: string, studentId: string, skipKey?: string) {
  const pool = MENTAL_DAILY_POOL.filter(k => k !== skipKey)
  let h = 7; for (const c of `${dateStr}|${studentId || ''}`) h = (h * 31 + c.charCodeAt(0)) % 1000003
  return pool[h % pool.length]
}
const toMin = (t: string) => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const toEntries = (v: any) => Array.isArray(v) ? v : (v && typeof v === 'object' && Object.keys(v).length ? [v] : [])
const sameQ = (a: any, b: any) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
const hasData = (e: any) => e != null && e !== '' && e !== 'Quick logged' && (typeof e !== 'object' || Object.keys(e).length > 0)

function wbDone(key: string, w: any) {
  const q = w?.[key]; if (!q) return false
  if (key === 'sleep') return !!(q.hours || q.efficiency)
  if (key === 'nutrition') return !!(q.targetPreset || q.quality)
  if (key === 'hydration') return (q.total || 0) > 0
  if (key === 'outdoors') return (q.totalMinutes || 0) > 0
  if (key === 'screenFree') return !!(q.hours || q.custom)
  if (key === 'journal') return (q.count || 0) > 0 || !!q.privateJournal
  return (q.count || 0) > 0
}
function mDone(key: string, m: any) {
  const q = m?.[key]; if (!q) return false
  if (['meditation', 'visualisation', 'activeRecovery', 'videoAnalysis'].includes(key)) return (q.entries || []).length > 0
  if (key === 'coachability') return Object.values(q).filter(v => typeof v === 'boolean').length >= 10
  return (q.count || 0) > 0
}
function physCount(label: string, s: any) {
  if (RUN_CATS[label]) return toEntries(s.running).filter((e: any) => e.category === RUN_CATS[label] && hasData(e)).length
  const f = PHYS_FIELDS[label]; if (!f) return 0
  const v = s[f]
  if (Array.isArray(v)) return v.filter(hasData).length
  return (v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v) ? 1 : 0
}

// UK local date / time / weekday
function ukNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'long', hourCycle: 'h23' })
    .formatToParts(new Date()).map(p => [p.type, p.value]))
  const date = `${parts.year}-${parts.month}-${parts.day}`
  const d = new Date(`${date}T12:00:00Z`)
  const dow = (d.getUTCDay() + 6) % 7
  const weekStart = new Date(d.getTime() - dow * 86400000).toISOString().slice(0, 10)
  return { date, min: Number(parts.hour) * 60 + Number(parts.minute), weekday: parts.weekday, weekStart, monthStart: date.slice(0, 8) + '01', month: new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long' }) }
}

async function push(member_id: string, title: string, body: string, url: string) {
  await fetch(`${FUNCTIONS_URL}/send-push`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
    body: JSON.stringify({ member_id, title, body, url }),
  })
}

Deno.serve(async (req) => {
  if (!jobAllowed(req)) return new Response('Unauthorized', { status: 401 })
  try {
    const now = ukNow()
    const body = await req.json().catch(() => ({}))
    const testStudent: string | undefined = body?.test_student_id   // {"test_student_id": "..."} sends the current slot now, ignoring the log

    // who has a phone to send to (athletes and parents)
    const { data: subs } = await supabase.from('push_subscriptions').select('member_id')
    const subMembers = new Set((subs || []).map(s => s.member_id))
    const { data: guardians } = await supabase.from('guardians').select('parent_member_id, student_id')
    const parentsOf: Record<string, string[]> = {}
    for (const g of guardians || []) if (subMembers.has(g.parent_member_id)) (parentsOf[g.student_id] ||= []).push(g.parent_member_id)

    const { data: students } = await supabase.from('students').select('id, member_id, members(first_name)')
    const candidates = (students || []).filter(s => testStudent ? s.id === testStudent : (subMembers.has(s.member_id) || parentsOf[s.id]))
    if (!candidates.length) return new Response(JSON.stringify({ due: 0, sent: 0 }))

    const ids = candidates.map(s => s.id)
    const { data: profiles } = await supabase.from('athlete_profiles').select('student_id, pdp_notes').in('student_id', ids)
    const notesBy: Record<string, any> = Object.fromEntries((profiles || []).map(p => [p.student_id, p.pdp_notes || {}]))
    const { data: logged } = await supabase.from('slot_push_log').select('student_id, slot').eq('sent_date', now.date).in('student_id', ids)
    const sentAlready = new Set((logged || []).map(l => `${l.student_id}:${l.slot}`))

    // which slot (if any) is due for each athlete right now -- its time passed within the last 30 minutes
    const due: { s: any, slot: typeof SLOTS[0], prefs: any }[] = []
    for (const s of candidates) {
      const n = notesBy[s.id]?.__notify || {}
      if (n.on === false || n.push === false) continue
      const times = { ...Object.fromEntries(SLOTS.map(x => [x.key, x.time])), ...(n.times || {}) }
      const on = SLOTS.filter(x => !(n.off || {})[x.key])
      let slot = testStudent
        ? [...on].reverse().find(x => toMin(times[x.key]) <= now.min) || on[0]
        : on.find(x => { const t = toMin(times[x.key]); return now.min >= t && now.min < t + 30 && !sentAlready.has(`${s.id}:${x.key}`) })
      if (slot) due.push({ s, slot, prefs: { times, moved: n.moved || {} } })
    }
    if (!due.length) return new Response(JSON.stringify({ due: 0, sent: 0 }))

    const dueIds = due.map(d => d.s.id)
    const since = now.weekStart < now.monthStart ? now.weekStart : now.monthStart
    const { data: sessions } = await supabase.from('fit2fight_sessions').select('*').in('student_id', dueIds).gte('session_date', since)
    const { data: targets } = await supabase.from('team_targets').select('*').eq('section_key', 'physical')
    const { data: tptK } = await supabase.from('tpt_kickboxing').select('student_id').in('student_id', dueIds).gte('assessed_at', now.monthStart)
    const { data: tptB } = await supabase.from('tpt_boxing').select('student_id').in('student_id', dueIds).gte('assessed_at', now.monthStart)
    const mtpDone = new Set([...(tptK || []), ...(tptB || [])].map(r => r.student_id))
    const { data: checkins } = await supabase.from('attendance').select('student_id, attended_at, checked_out_at, self_checked_in').in('student_id', dueIds).eq('session_date', now.date)

    let sent = 0
    for (const { s, slot, prefs } of due) {
      const mine = (sessions || []).filter(x => x.student_id === s.id)
      const today = mine.find(x => x.session_date === now.date) || {}
      const notes = notesBy[s.id] || {}
      const focus = (notes.__focus || {})[now.date.slice(0, 7)] || {}
      const tasks: { id: string, key: string, text: string, prio: number }[] = []
      const add = (id: string, key: string, text: string, prio = 5) => tasks.push({ id, key, text, prio })

      // Physical targets left this week (athlete's own target beats the team one)
      const perLabel: Record<string, any> = {}
      for (const t of targets || []) {
        if (!t.question_label || (t.student_id && t.student_id !== s.id)) continue
        const m = /^(\d+)\s*per\s*1?\s*week/i.exec(t.target_value || ''); if (!m) continue
        if (perLabel[t.question_label]?.student_id === s.id) continue
        perLabel[t.question_label] = { ...t, num: Number(m[1]) }
      }
      for (const [label, t] of Object.entries(perLabel)) {
        const done = mine.filter(x => x.session_date >= now.weekStart).reduce((n, x) => n + physCount(label, x), 0)
        if (done < t.num && !physCount(label, today)) add(`phys:${label}`, 'physical', `${t.num - done} ${label} left this week -- do one today?`, 2)
      }
      if (focus.physical && !physCount(focus.physical, today)) add('focus:physical', 'physical', `🎯 ${focus.physical__sub || focus.physical}`, 1)
      // Foundation + Mentality
      const sleep = today.wellbeing?.sleep
      for (const [k, label] of WELLBEING) {
        if (k === 'sleep' && sleep?.unconfirmed) { add('wb:sleep', 'wellbeing:sleep', 'Confirm last night’s sleep', 1); continue }
        if (!wbDone(k, today.wellbeing)) add(`wb:${k}`, `wellbeing:${k}`, k === 'sleep' ? 'Log last night’s sleep' : label, 5)
      }
      // Mentality: the focus plus one question picked for the day (like the app's card -- at most a few, not all of them)
      const fKey = MENTALITY.find(([, l]) => focus.mentality && sameQ(focus.mentality, l))?.[0]
      const mPick = new Set([fKey, dailyMentalPick(now.date, s.id, fKey)].filter(Boolean))
      for (const [k, label] of MENTALITY) {
        if (!mPick.has(k) || mDone(k, today.mentality_log)) continue
        const f = focus.mentality && sameQ(focus.mentality, label)
        add(`m:${k}`, `mentality:${k}`, f ? `🎯 ${focus.mentality__sub || label}` : label, f ? 1 : 6)
      }
      // Technical / Tactical focus
      if (focus.technique && !toEntries(today.techniques).some((t: any) => sameQ(t.category, focus.technique)))
        add('focus:technique', 'technique', `🎯 3 mins: ${focus.technique__sub || focus.technique}`, 1)
      if (focus.tactical) {
        const va = /^video analysis$/i.test(focus.tactical)
        const done = va ? mDone('videoAnalysis', today.mentality_log) : toEntries(today.tactical).some((t: any) => t.category === focus.tactical)
        if (!done) add('focus:tactical', 'tactical', `🎯 3 mins on tactics: ${focus.tactical__sub || focus.tactical}`, 1)
      }
      // PDP set for today, MTP this month, check out
      for (const [k, v] of Object.entries(notes)) {
        if (!k.startsWith('__timetable_')) continue
        for (const [item, e] of Object.entries(v as any || {})) if ((e as any)?.days?.includes(now.weekday) && !(e as any)?.completed) add(`pdp:${item}`, 'pdp', `PDP: ${item}`, 2)
      }
      if (!mtpDone.has(s.id)) add('mtp', 'mtp', 'MTP form this month', 4)
      if ((checkins || []).some(c => c.student_id === s.id && c.attended_at && c.self_checked_in && !c.checked_out_at)) add('checkout', 'checkout', 'Check out of your class', 1)

      // this slot's tasks (moved ones follow the athlete's ⏰ choice)
      const list = tasks.filter(t => (prefs.moved[t.id] || SLOT_OF[t.key] || 'day') === slot.key).sort((a, b) => a.prio - b.prio)
      if (!testStudent) await supabase.from('slot_push_log').insert({ student_id: s.id, slot: slot.key, sent_date: now.date })
      if (!list.length) continue
      const shown = list.slice(0, 3).map(t => t.text).join(' · ') + (list.length > 3 ? ` +${list.length - 3} more` : '')
      const url = '/athlete-app?slot=' + slot.key
      if (subMembers.has(s.member_id)) { await push(s.member_id, `${slot.icon} ${slot.label} · ${list.length} to do`, shown, url); sent++ }
      const first = (s as any).members?.first_name || 'Your athlete'
      for (const p of parentsOf[s.id] || []) { await push(p, `${slot.icon} ${first}'s ${slot.label.toLowerCase()} · ${list.length} to do`, shown, '/parent'); sent++ }
    }
    return new Response(JSON.stringify({ due: due.length, sent }))
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 })
  }
})
