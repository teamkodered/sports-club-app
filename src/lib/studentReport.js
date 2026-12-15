// 📄 Student progress report: gathers one student's data for a period into a plain object
// (saved as a snapshot and shown by StudentReportView). Staff-side only (needs staff access).
import { supabase } from './supabase.js'
import { ownAttendanceRate, toLocalISO } from './attendanceDays.js'

export const REPORT_SECTIONS = [
  ['attendance', 'Attendance'], ['grades', 'Grades'], ['points', 'Points & reasons'], ['awards', 'Awards & events'], ['athlete', 'Athlete section'],
]
const reasonOf = t => String(t || 'Other').split(':')[0].replace(/\s*\(.*?\)\s*/g, ' ').trim() || 'Other'
export const isAthlete = s => !!(s?.is_kr || s?.in_comp || s?.discipline === 'KRBA' || s?.app_access)

// who it goes to: a parent / guardian with an email or phone, else the student's own details
export function recipientsOf(s) {
  const kids = (s.guardians || []).map(g => g.members).filter(Boolean)
  const p = kids.find(m => m.email) || kids.find(m => m.phone) || null
  const own = s.members || {}
  return { email: p?.email || own.email || null, phone: p?.phone || own.phone || null, name: p ? p.first_name : own.first_name, parent: !!p }
}

export async function buildReport(studentId, from, to, sections) {
  const today = toLocalISO(new Date())
  const end = to && to < today ? to : today
  const { data: s, error } = await supabase.from('students')
    .select('*, members(first_name, last_name, date_of_birth, joined_date, email, phone, houses(name))').eq('id', studentId).single()
  if (error || !s) throw new Error(error?.message || 'Student not found')
  const name = `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  const on = sections || {}
  const q = []
  q.push(supabase.from('attendance').select('session_date, attendance_type, class_id').eq('student_id', studentId).gte('session_date', from).lte('session_date', end).order('session_date'))
  q.push(supabase.from('attendance').select('session_date').eq('student_id', studentId).order('session_date').limit(1))
  q.push(supabase.from('student_class_assignments').select('*, classes(id, day_of_week, name, start_time)').eq('student_id', studentId))
  q.push(supabase.from('holidays').select('*'))
  q.push(supabase.from('points_log').select('point_type, points_awarded, awarded_at').eq('student_id', studentId).gte('awarded_at', from + 'T00:00:00').lte('awarded_at', end + 'T23:59:59'))
  q.push(supabase.from('grading_history').select('grading_date, from_belt, to_belt, result').eq('student_id', studentId).order('grading_date', { ascending: false }))
  q.push(supabase.from('settings').select('value').eq('key', 'grading_next_date').maybeSingle())
  q.push(supabase.rpc('kc_awards_won', { p_names: [name] }))
  q.push(supabase.from('show_signups').select('bout, pads, leader, show_events(name, event_date)').eq('student_id', studentId))
  q.push(supabase.from('fixture_athletes').select('fixtures(title, date)').eq('student_id', studentId))
  q.push(supabase.from('fit2fight_sessions').select('session_date, weight_before, weight_after').eq('student_id', studentId).gte('session_date', from).lte('session_date', end).order('session_date'))
  q.push(supabase.from('wearable_workouts').select('start_time, avg_heart_rate').eq('student_id', studentId).gte('start_time', from + 'T00:00:00').lte('start_time', end + 'T23:59:59'))
  const [att, first, asg, hol, pts, grd, nxt, aw, shows, fx, f2f, wear] = (await Promise.all(q.map(p => p.then(r => r, e => ({ data: null, error: e })))))

  // attendance
  const rows = att.data || []
  const attended = rows.filter(r => r.attendance_type !== 'absent' && r.attendance_type !== 'excused')
  const rateFrom = [from, first.data?.[0]?.session_date].filter(Boolean).sort().pop()   // not before their first session
  const rate = ownAttendanceRate({ rows, assignments: asg.data || [], holidays: hol.data || [], studentId, from: rateFrom, to: end, today })
  const byMonth = {}
  attended.forEach(r => { const k = r.session_date.slice(0, 7); byMonth[k] = (byMonth[k] || 0) + 1 })
  const months = []
  // the chart starts when they did (or the period start), at most 24 months
  const firstDay = [from, first.data?.[0]?.session_date].filter(Boolean).sort().pop()
  const startM = new Date(firstDay + 'T12:00:00'); startM.setDate(1)
  for (let d = startM; toLocalISO(d).slice(0, 7) <= end.slice(0, 7); d.setMonth(d.getMonth() + 1, 1)) months.push(toLocalISO(d).slice(0, 7))
  months.splice(0, Math.max(0, months.length - 24))
  // best weekly streak: consecutive ISO weeks with a session
  const weekKey = ds => { const d = new Date(ds + 'T12:00:00'); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return toLocalISO(d) }
  const weeks = [...new Set(attended.map(r => weekKey(r.session_date)))].sort()
  let best = 0, run = 0, prev = null
  weeks.forEach(w => { run = prev && (new Date(w) - new Date(prev)) / 864e5 === 7 ? run + 1 : 1; best = Math.max(best, run); prev = w })
  const classes = [...new Set((asg.data || []).filter(a => !a.end_date || a.end_date >= today).map(a => a.classes && `${a.classes.name}${a.classes.day_of_week ? `, ${a.classes.day_of_week}` : ''}`).filter(Boolean))]

  // points
  const plist = pts.data || []
  const byReason = {}
  plist.forEach(p => { const k = reasonOf(p.point_type); byReason[k] = (byReason[k] || 0) + (p.points_awarded || 0) })
  const reasons = Object.entries(byReason).filter(([, v]) => v).sort((a, b) => b[1] - a[1])
  const topReasons = reasons.slice(0, 6), rest = reasons.slice(6).reduce((n, [, v]) => n + v, 0)
  if (rest) topReasons.push(['Other', rest])

  // athlete bits
  const ws = (f2f.data || []).map(r => r.weight_after ?? r.weight_before).filter(w => w != null)
  const hr = (wear.data || []).map(w => w.avg_heart_rate).filter(Boolean)
  const comps = (fx.data || []).map(r => r.fixtures).filter(f => f && f.date >= from && f.date <= end).sort((a, b) => a.date.localeCompare(b.date))

  return {
    v: 1, sections: on,
    name, first_name: s.members?.first_name || '', dob: s.members?.date_of_birth || null,
    start_date: s.members?.joined_date || first.data?.[0]?.session_date || null,
    venue: /derby moor/i.test(s.class_schedule || '') ? 'Derby Moore' : /moorway/i.test(s.class_schedule || '') ? 'Moorways' : 'KR Centre',
    classes, house: s.members?.houses?.name || s.house_name || null,
    groups: [s.discipline, s.is_kr && 'KR squad', s.is_pts && 'PTs', s.is_leader && 'Leader', s.is_coach && 'Coach'].filter(Boolean),
    attendance: { sessions: attended.length, pct: rate.pct, missed: rate.missed, best_streak_weeks: best, last: attended[attended.length - 1]?.session_date || null,
      months: months.map(m => [m, byMonth[m] || 0]) },
    grade: s.discipline === 'KRBA' ? (s.krba_level || null) : (s.pka_belt || null),
    gradings: (grd.data || []).filter(g => g.grading_date).slice(0, 8),
    next_grading: nxt.data?.value || null,
    points: { total: plist.reduce((n, p) => n + (p.points_awarded || 0), 0), reasons: topReasons, house_points: s.house_points || 0, champion: s.class_champion_count || 0 },
    awards: (aw.data || []).map(a => `${a.category} ${a.year}`),
    events: [
      ...(shows.data || []).filter(x => x.show_events?.event_date && x.show_events.event_date >= from && x.show_events.event_date <= end)
        .map(x => `${x.show_events.name}${[x.bout && 'bout', x.pads && 'pad demo', x.leader && 'leader'].filter(Boolean).length ? ` · ${[x.bout && 'bout', x.pads && 'pad demo', x.leader && 'leader'].filter(Boolean).join(', ')}` : ''}`),
      ...comps.map(c => c.title),
    ],
    athlete: isAthlete(s) ? {
      record: { wins: s.wins || 0, losses: s.losses || 0, draws: s.draws || 0 },
      competitions: comps.length, f2f_sessions: (f2f.data || []).length,
      weight_from: ws[0] ?? null, weight_to: ws[ws.length - 1] ?? null,
      wearable_sessions: (wear.data || []).length, avg_hr: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : null,
    } : null,
  }
}
