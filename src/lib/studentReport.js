// 📄 Student progress report: gathers one student's data for a period into a plain object
// (saved as a snapshot and shown by StudentReportView). Staff-side only (needs staff access).
import { supabase } from './supabase.js'
import { ownAttendanceRate, toLocalISO } from './attendanceDays.js'
import { beltRank } from './belts.js'

const monthsBetween = (a, b) => (new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / (864e5 * 30.44)

// every grading we know of: results recorded in the app (grading_history), plus earlier gradings filed in
// the app whose belt the student now holds (a pass that was never ticked off). Deduped by date + belt.
function gradingsFrom(hist, exprs, currentBelt) {
  const out = [], seen = new Set()
  const add = g => { const k = `${g.grading_date}|${String(g.to_belt).toLowerCase()}`; if (!g.grading_date || !g.to_belt || seen.has(k)) return; seen.add(k); out.push(g) }
  ;(hist || []).filter(h => h.result === 'pass').forEach(h => add({ grading_date: h.grading_date, from_belt: h.from_belt, to_belt: h.to_belt, result: 'Pass' }))
  const today = toLocalISO(new Date())
  ;(exprs || []).filter(e => e.grading_date && e.grading_date < today && !e.result && e.grading_for && beltRank(currentBelt) >= 0 && beltRank(e.grading_for) >= 0 && beltRank(currentBelt) >= beltRank(e.grading_for))
    .forEach(e => add({ grading_date: e.grading_date, from_belt: e.current_belt, to_belt: e.grading_for, result: 'Pass' }))
  return out.sort((a, b) => a.grading_date.localeCompare(b.grading_date))
}
// how long each belt took: from the grading before it (or the start date for the first)
function withDurations(list, startDate) {
  // (the first one only counts from the start date if it was their first belt -- older gradings may not be in the app)
  return list.map((g, i) => { const prev = i ? list[i - 1].grading_date : (!g.from_belt || /ungraded|beginner|white/i.test(g.from_belt) ? startDate : null); return { ...g, months: prev && prev < g.grading_date ? +monthsBetween(prev, g.grading_date).toFixed(1) : null } })
}

export const REPORT_SECTIONS = [
  ['attendance', 'Attendance'], ['grades', 'Grades'], ['points', 'Points & reasons'], ['awards', 'Awards & events'], ['athlete', 'Athlete section'], ['notes', 'Notes'],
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
  q.push(supabase.from('points_log').select('point_type, points_awarded, awarded_at, point_scope').eq('student_id', studentId).gte('awarded_at', from + 'T00:00:00').lte('awarded_at', end + 'T23:59:59'))
  q.push(supabase.from('grading_history').select('student_id, grading_date, from_belt, to_belt, result'))   // everyone's -- for the club averages
  q.push(supabase.from('grading_expressions').select('student_id, grading_date, current_belt, grading_for, result, students(pka_belt, discipline, members(joined_date))'))
  q.push(supabase.from('settings').select('value').eq('key', 'grading_next_date').maybeSingle())
  q.push(supabase.rpc('kc_awards_won', { p_names: [name] }))
  q.push(supabase.from('show_signups').select('bout, pads, leader, show_events(name, event_date)').eq('student_id', studentId))
  q.push(supabase.from('fixture_athletes').select('fixtures(title, date)').eq('student_id', studentId))
  q.push(supabase.from('fit2fight_sessions').select('session_date, weight_before, weight_after').eq('student_id', studentId).gte('session_date', from).lte('session_date', end).order('session_date'))
  q.push(supabase.from('wearable_workouts').select('start_time, avg_heart_rate').eq('student_id', studentId).gte('start_time', from + 'T00:00:00').lte('start_time', end + 'T23:59:59'))
  // old paper/spreadsheet registers (Oct 2025 – Feb 2026): points + reasons kept as history only
  q.push(supabase.from('register_history').select('points, reasons').eq('student_id', studentId).gte('session_date', from).lte('session_date', end))
  // notes from the register / reports screen that are ticked "show in report"
  q.push(supabase.from('student_notes').select('note, note_date, author_name').eq('student_id', studentId).eq('in_report', true).gte('note_date', from).lte('note_date', end).order('note_date'))
  // months with no registers at all (between the old registers and the app's) don't count as missed
  q.push(supabase.from('register_history').select('session_date').order('session_date', { ascending: false }).limit(1))
  q.push(supabase.from('attendance').select('session_date').is('source', null).order('session_date').limit(1))
  const [att, first, asg, hol, pts, grd, gex, nxt, aw, shows, fx, f2f, wear, oldReg, notes, oldLast, appFirst] = (await Promise.all(q.map(p => p.then(r => r, e => ({ data: null, error: e })))))

  // attendance
  const rows = att.data || []
  const attended = rows.filter(r => r.attendance_type !== 'absent' && r.attendance_type !== 'excused')
  const rateFrom = [from, first.data?.[0]?.session_date].filter(Boolean).sort().pop()   // not before their first session
  const holidays = [...(hol.data || [])]
  const gapA = oldLast.data?.[0]?.session_date, gapB = appFirst.data?.[0]?.session_date
  if (gapA && gapB && (new Date(gapB) - new Date(gapA)) / 864e5 > 14) {
    const a = new Date(gapA + 'T12:00:00'); a.setDate(a.getDate() + 1)
    const b = new Date(gapB + 'T12:00:00'); b.setDate(b.getDate() - 1)
    holidays.push({ start_date: toLocalISO(a), end_date: toLocalISO(b), class_id: null, student_id: null })
  }
  const rate = ownAttendanceRate({ rows, assignments: asg.data || [], holidays, studentId, from: rateFrom, to: end, today })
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
  const classes = [...new Set((asg.data || []).filter(a => !a.end_date || a.end_date >= today).map(a => a.classes && `${a.classes.name}${a.classes.day_of_week ? ` ${a.classes.day_of_week}` : ''}${a.classes.start_time ? ` ${String(a.classes.start_time).slice(0, 5)}` : ''}`).filter(Boolean))]

  // points
  const plist = pts.data || []
  const byReason = {}
  plist.forEach(p => { const k = reasonOf(p.point_type); byReason[k] = (byReason[k] || 0) + (p.points_awarded || 0) })
  const olist = oldReg.data || []   // missing table (not imported yet) -> just nothing
  olist.forEach(r => (Array.isArray(r.reasons) ? r.reasons : []).forEach(([k, v]) => { const key = reasonOf(k); byReason[key] = (byReason[key] || 0) + (Number(v) || 0) }))
  const oldPts = olist.reduce((n, r) => n + (r.points || 0), 0)
  const reasons = Object.entries(byReason).filter(([, v]) => v).sort((a, b) => b[1] - a[1])
  const topReasons = reasons.slice(0, 6), rest = reasons.slice(6).reduce((n, [, v]) => n + v, 0)
  if (rest) topReasons.push(['Other', rest])

  // grades: this student's gradings with how long each belt took, and the club's average for each belt
  const startDate = s.members?.joined_date || first.data?.[0]?.session_date || null
  const allHist = grd.data || [], allEx = gex.data || []
  const mine = withDurations(gradingsFrom(allHist.filter(h => h.student_id === studentId), allEx.filter(e => e.student_id === studentId), s.pka_belt), startDate)
  const sums = {}
  const byStu = {}
  allHist.forEach(h => (byStu[h.student_id] ||= { h: [], e: [], belt: null, start: null }).h.push(h))
  allEx.forEach(e => { const b = (byStu[e.student_id] ||= { h: [], e: [], belt: null, start: null }); b.e.push(e); b.belt = e.students?.pka_belt || b.belt; b.start = e.students?.members?.joined_date || b.start })
  Object.values(byStu).forEach(b => withDurations(gradingsFrom(b.h, b.e, b.belt), b.start).forEach(g => {
    if (g.months == null || g.months > 60) return
    const k = String(g.to_belt).toLowerCase(); (sums[k] ||= []).push(g.months)
  }))
  const clubAvg = Object.fromEntries(Object.entries(sums).filter(([, v]) => v.length >= 2).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)]))
  const myTimes = mine.map(g => g.months).filter(m => m != null)
  const gradings = mine.map(g => ({ ...g, club_avg: clubAvg[String(g.to_belt).toLowerCase()] ?? null })).reverse()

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
    gradings: gradings.slice(0, 12),
    avg_months_per_belt: myTimes.length ? +(myTimes.reduce((a, b) => a + b, 0) / myTimes.length).toFixed(1) : null,
    next_grading: nxt.data?.value || null,
    points: { total: plist.reduce((n, p) => n + (p.points_awarded || 0), 0) + oldPts, house: plist.filter(p => p.point_scope !== 'individual').reduce((n, p) => n + (p.points_awarded || 0), 0) + oldPts,
      old_register: oldPts,
      reasons: topReasons, all_time: s.individual_points || 0, house_points: s.house_points || 0, champion: s.class_champion_count || 0 },
    notes: on.notes === false ? [] : (notes.data || []).map(n => ({ date: n.note_date, text: n.note, by: n.author_name || null })),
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
