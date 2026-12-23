import { scoreAttendance } from './sessionTarget.js'
import { isDateOnHoliday } from './attendanceDays.js'
// 📊 Reports (Dec 2026): one loader + one set of numbers for every report view --
// the team overview, the athlete list, compare, and each athlete's own report (coach + athlete app).
import { supabase } from './supabase.js'
import { TEST_CATEGORIES, lowerIsBetter, testInfo } from './testResults.js'

export const REPORT_SECTIONS = [
  ['attendance', 'Attendance', '#2F6BFF'],
  ['bouts', 'Bouts', '#E24B4A'],
  ['f2f', 'Fit II Fight logging', '#E24B4A'],
  ['points', 'Points', '#F5C542'],
  ['pdp', 'PDP', '#E6B800'],
  ['tests', 'Tests & PBs', '#EF9F27'],
  ['heart', 'Heart rate & recovery', '#FF4D6D'],
  ['lab', 'Lab testing', '#3DC8FF'],
  ['wear', 'Wearables (sleep, HRV)', '#C93BFF'],
  ['weight', 'Weight', '#C0C4CC'],
  ['mtp', 'MTP', '#22B14C'],
  ['detail', 'Every entry (all the numbers)', '#9AA4AE'],
]

const iso = d => d.toISOString().split('T')[0]
export const todayIso = () => iso(new Date())
export function presetRange(key) {
  const t = new Date(), y = t.getFullYear(), m = t.getMonth()
  if (key === 'month') return { from: iso(new Date(y, m, 1)), to: iso(t) }
  if (key === 'last') return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) }
  if (key === '3m') return { from: iso(new Date(y, m - 2, 1)), to: iso(t) }
  if (key === 'year') return { from: `${y}-01-01`, to: iso(t) }
  if (key === '12m') return { from: iso(new Date(y - 1, m, t.getDate() + 1)), to: iso(t) }
  return { from: iso(new Date(y, m, 1)), to: iso(t) }
}

const chunk = (arr, n = 150) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out }
async function many(table, select, ids, extra = q => q) {
  const rows = []
  for (const part of chunk(ids)) {
    let from = 0
    for (;;) {
      const { data, error } = await extra(supabase.from(table).select(select).in('student_id', part)).range(from, from + 999)
      if (error || !data) break
      rows.push(...data)
      if (data.length < 1000) break
      from += 1000
    }
  }
  return rows
}

// everything for these athletes in these dates (lab results + MTP: all-time, the latest is what matters)
export async function loadReportData(ids, { from, to }) {
  if (!ids.length) return null
  const toEnd = to + 'T23:59:59'
  const [att, assign, f2f, pts, hr, lab, prof, wear, tptB, tptK, uploads, hols, studs, fx, cls] = await Promise.all([
    many('attendance', 'student_id, session_date, class_id, present, attendance_type, weight_before, weight_after', ids, q => q.gte('session_date', from).lte('session_date', to)),
    many('student_class_assignments', 'student_id, class_id, start_date, end_date, classes(day_of_week, active)', ids),
    many('fit2fight_sessions', '*', ids, q => q.gte('session_date', from).lte('session_date', to)),
    many('points_log', 'student_id, point_type, points_awarded, awarded_at', ids, q => q.gte('awarded_at', from).lte('awarded_at', toEnd)),
    many('hr_sessions', 'student_id, session_date, minutes, avg_hr, max_hr, avg_pct, max_pct', ids, q => q.gte('session_date', from).lte('session_date', to)),
    many('lab_results', 'student_id, test_date, provider, test, metric, value, unit, side', ids),
    many('athlete_profiles', 'student_id, pdp_notes, pdp_done, report_share, session_pairs', ids),
    many('wearable_daily', 'student_id, day, sleep_seconds, hrv, resting_heart_rate, recovery_score, steps', ids, q => q.gte('day', from).lte('day', to)),
    many('tpt_boxing', '*', ids),
    many('tpt_kickboxing', '*', ids),
    many('lab_uploads', 'student_id, status', ids),
    supabase.from('holidays').select('start_date, end_date, class_id, student_id').then(r => r.data || []),
    Promise.all(chunk(ids).map(part => supabase.from('students').select('id, wins, losses, draws, in_comp, weight_kg, weight_division').in('id', part).then(r => r.data || []))).then(a => a.flat()),
    many('fixture_athletes', 'student_id, fixtures(id, date, title, status, venue)', ids),
    supabase.from('classes').select('id, name, day_of_week, start_time').then(r => r.data || []),
  ])
  // all-time tests too, for PBs
  const allTests = await many('fit2fight_sessions', 'student_id, session_date, test', ids, q => q.not('test', 'is', null))
  // physical logs from before these dates -- for 🏅 new PBs (runs, watt bike, lifts, circuits)
  const prePhys = await many('fit2fight_sessions', 'student_id, session_date, running, watt_bike, bodyweight', ids, q => q.lt('session_date', from))
  const by = (rows) => { const m = {}; rows.forEach(r => { (m[r.student_id] ||= []).push(r) }); return m }
  const studById = Object.fromEntries((studs || []).map(x => [x.id, x]))
  return { from, to, holidays: hols, stud: studById, cls: Object.fromEntries((cls || []).map(c => [c.id, c])), fx: by(fx || []), att: by(att), assign: by(assign), f2f: by(f2f), pts: by(pts), hr: by(hr), lab: by(lab), prof: Object.fromEntries(prof.map(p => [p.student_id, p])), wear: by(wear), tptB: by(tptB), tptK: by(tptK), allTests: by(allTests), uploads: by(uploads), prePhys: by(prePhys) }
}

const has = v => Array.isArray(v) ? v.length > 0 : (v && typeof v === 'object' ? Object.values(v).some(x => x !== '' && x != null && x !== false && !(Array.isArray(x) && !x.length)) : !!v)
const F2F_SECS = {
  physical: s => ['running', 'watt_bike', 'bodyweight', 'stretch_flows', 'snc', 'other_session'].some(f => has(s[f])),
  technique: s => has(s.techniques),
  tactical: s => has(s.tactical) || has(s.mentality_log?.videoAnalysis?.entries),
  mentality: s => Object.entries(s.mentality_log || {}).some(([k, v]) => k !== 'videoAnalysis' && has(v)),
  wellbeing: s => Object.entries(s.wellbeing || {}).some(([k, v]) => !(k === 'sleep' && v?.unconfirmed) && has(v)),
}
const SEC_LABEL = { physical: 'Physical', technique: 'Technical', tactical: 'Tactical', mentality: 'Mentality', wellbeing: 'Foundation' }
const DOW = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 }
const daysOfClass = dw => String(dw || '').toLowerCase().split(/[/,&+ ]+/).map(x => DOW[x.slice(0, 3)]).filter(x => x != null)
const numv = v => (v === '' || v == null || isNaN(Number(v))) ? null : Number(v)
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null
const r1 = v => v == null ? null : Math.round(v * 10) / 10

// the numbers for one athlete
export function athleteMetrics(id, D) {
  if (!D) return null
  const last = D.to < todayIso() ? D.to : todayIso()
  const days = []; for (let d = new Date(D.from + 'T12:00:00'); iso(d) <= last; d.setDate(d.getDate() + 1)) days.push(iso(d))
  const out = { id }

  // attendance: sessions on their timetable vs sessions attended
  const att = (D.att[id] || []).filter(r => r.present !== false && !['absent', 'excused'].includes(r.attendance_type))
  // timetable, or weekly target + either/or pairs (lib/sessionTarget.js)
  // 🔗 linked sessions count once, 🏖 holidays not due (bonus if they came) unless D.includeHolidays ('true number')
  const sc = scoreAttendance(days, D.assign[id] || [], att, D.prof?.[id], { holidays: D.holidays || [], studentId: id, includeHolidays: !!D.includeHolidays })
  const due = Math.round(sc.due * 10) / 10
  const sessions = new Set(att.map(r => `${r.session_date}|${r.class_id || ''}`)).size
  const attDays = new Set(att.map(r => r.session_date)).size
  out.attendance = { sessions, days: attDays, due, done: sc.done, holidayAttended: sc.holidayAttended, holidaySessions: sc.holidaySessions, linked: sc.linked, pct: sc.due ? Math.min(100, Math.round(sc.done / sc.due * 100)) : null, weeks: Math.max(1, days.length / 7) }
  out.attendance.perWeek = r1(sessions / out.attendance.weeks)
  // lists behind the numbers -- tap a number in Reports
  const cName = cid => { const c = D.cls?.[cid]; return c ? `${c.name}${c.start_time ? ' ' + c.start_time.slice(0, 5) : ''}` : 'Session' }
  out.attendance.list = [...att].sort((a, b) => b.session_date.localeCompare(a.session_date)).map(r => ({ d: r.session_date, text: r.class_id ? cName(r.class_id) : 'Checked in', tag: r.attendance_type === 'full_kit' ? 'full kit' : r.attendance_type === 'weight' ? 'weigh-in' : '' }))
  out.attendance.possible = (sc.units || []).map(u => ({ d: u.d, text: u.cids.map(cName).join(' or '), tag: u.hit ? '✓ attended' : u.hol ? '🏖 holiday' : u.d > todayIso() ? '' : '✗ missed', ok: !!u.hit, hol: u.hol, counted: u.counted })).reverse()
  out.attendance.extras = (sc.extras || []).map(x => ({ d: x.d, text: x.cid ? cName(x.cid) : 'Checked in', tag: '+ extra' }))
  // timetabled a week: an average over the dates -- holiday days left out of the weeks too (unless 'holidays counted')
  const normalDays = D.includeHolidays ? days.length : days.filter(d => !isDateOnHoliday(d, D.holidays || [], [], id)).length
  out.attendance.normalWeeks = r1(normalDays / 7)
  out.attendance.duePerWeek = normalDays ? r1(due / (normalDays / 7)) : null
  // TIMETABLED a week = fixed: the sessions in their attached schedule (linked count once) -- holidays don't change it.
  // POSSIBLE sessions = 'due' above: what they could have attended in the dates (holidays left out unless counted).
  const asOf = last
  const liveNow = (D.assign[id] || []).filter(x => x.classes && x.classes.active !== false && daysOfClass(x.classes.day_of_week).length && !((x.start_date && asOf < String(x.start_date).slice(0, 10)) || (x.end_date && asOf > String(x.end_date).slice(0, 10))))
  const groups = (D.prof?.[id]?.session_pairs || []).filter(g => Array.isArray(g) && g.length >= 2)
  const cidOf = x => x.class_id || x.classes?.id
  const solo = liveNow.filter(x => !groups.some(g => g.includes(cidOf(x)))).reduce((a, x) => a + daysOfClass(x.classes.day_of_week).length, 0)
  const grp = groups.filter(g => liveNow.some(x => g.includes(cidOf(x)))).length
  out.attendance.onTimetable = liveNow.length ? solo + grp : null

  // Fit II Fight logging
  const f2f = D.f2f[id] || []
  const secDays = {}; Object.entries(F2F_SECS).forEach(([k, fn]) => { secDays[k] = new Set(f2f.filter(s => { try { return fn(s) } catch { return false } }).map(s => s.session_date)).size })
  const loggedDays = new Set(f2f.filter(s => Object.values(F2F_SECS).some(fn => { try { return fn(s) } catch { return false } })).map(s => s.session_date)).size
  const f2fByDay = {}; f2f.forEach(s => Object.entries(F2F_SECS).forEach(([k, fn]) => { let ok = false; try { ok = fn(s) } catch { /* */ } if (ok) (f2fByDay[s.session_date] ||= new Set()).add(SEC_LABEL[k] || k) }))
  out.f2f = { days: loggedDays, pct: days.length ? Math.round(loggedDays / days.length * 100) : 0, secDays, secLabel: SEC_LABEL,
    list: Object.entries(f2fByDay).sort((a, b) => b[0].localeCompare(a[0])).map(([d, set]) => ({ d, text: [...set].join(' · '), tag: `${set.size}` })) }

  // points
  const pts = D.pts[id] || []
  const byReason = {}; pts.forEach(p => { const k = String(p.point_type || 'Other').split(': ')[0]; byReason[k] = (byReason[k] || 0) + (p.points_awarded || 0) })
  out.points = { total: pts.reduce((a, p) => a + (p.points_awarded || 0), 0), byReason: Object.entries(byReason).sort((a, b) => b[1] - a[1]),
    list: [...pts].sort((a, b) => String(b.awarded_at).localeCompare(String(a.awarded_at))).map(p => ({ d: String(p.awarded_at).slice(0, 10), text: String(p.point_type || 'Points').replace(/_/g, ' '), tag: `${p.points_awarded > 0 ? '+' : ''}${p.points_awarded}` })) }

  // PDP: focus days logged
  const prof = D.prof[id] || {}
  const notes = prof.pdp_notes || {}, done = prof.pdp_done || {}
  const lines = Object.entries(notes).filter(([k, v]) => !k.startsWith('__') && Array.isArray(v)).reduce((a, [, v]) => a + v.length, 0)
  const foc = done.__focus__ && !done.__focus__.date ? done.__focus__ : {}
  let focusDays = 0; days.forEach(d => { if (Object.values(foc[d.slice(0, 7)] || {}).some(k => (done[k] || []).includes(d))) focusDays++ })
  let ticks = 0; Object.entries(done).forEach(([k, v]) => { if (!k.startsWith('__') && Array.isArray(v)) ticks += v.filter(d => d >= D.from && d <= D.to).length })
  const focusNow = Object.values(foc[todayIso().slice(0, 7)] || {}).map(k => k.split('::').slice(1).join('::'))
  const pdpList = []; Object.entries(done).forEach(([k, v]) => { if (k.startsWith('__') || !Array.isArray(v)) return; v.filter(d => d >= D.from && d <= D.to).forEach(d => pdpList.push({ d, text: k.split('::').slice(1).join(' · ') || k, tag: Object.values(foc[d.slice(0, 7)] || {}).includes(k) ? '🎯 focus' : '✓' })) })
  pdpList.sort((a, b) => b.d.localeCompare(a.d))
  out.pdp = { lines, focusDays, days: days.length, pct: lines ? Math.round(focusDays / Math.max(1, days.length) * 100) : null, ticks, focusNow, list: pdpList }

  // tests: in the dates (latest + best) and all-time PB
  const tests = {}
  ;[...(D.allTests[id] || [])].sort((a, b) => String(a.session_date).localeCompare(String(b.session_date))).forEach(s => {
    Object.entries(s.test || {}).forEach(([k, v]) => {
      const n = numv(v); if (n == null || !testInfo(k)) return
      const T = (tests[k] ||= { name: k, unit: testInfo(k)?.unit, cat: testInfo(k)?.category?.label, pb: null, inRange: [] })
      if (T.pb == null || (lowerIsBetter(k) ? n < T.pb : n > T.pb)) T.pb = n
      if (s.session_date >= D.from && s.session_date <= D.to) T.inRange.push({ d: s.session_date, v: n })
    })
  })
  ;(D.allTests[id] || []).forEach(s => { if (s.session_date >= D.from) return; Object.entries(s.test || {}).forEach(([k, v]) => { const n = numv(v), T = tests[k]; if (n == null || !T) return; if (T.before == null || (lowerIsBetter(k) ? n < T.before : n > T.before)) T.before = n }) })
  Object.values(tests).forEach(T => { T.latest = T.inRange.length ? T.inRange[T.inRange.length - 1] : null; T.best = T.inRange.length ? T.inRange.reduce((b, x) => (lowerIsBetter(T.name) ? x.v < b : x.v > b) ? x.v : b, T.inRange[0].v) : null })
  out.tests = tests
  out.testsDone = Object.values(tests).reduce((a, T) => a + T.inRange.length, 0)
  out.testList = Object.values(tests).flatMap(T => T.inRange.map(x => ({ d: x.d, text: T.name, tag: String(x.v) }))).sort((a, b) => b.d.localeCompare(a.d))
  const pick = re => { const t = Object.values(tests).filter(T => re.test(T.name) && T.pb != null); return t.length ? Math.max(...t.map(T => T.pb)) : null }
  out.key = {
    grip: pick(/Grip Test/i), bleep: pick(/^Bleep test$/i), vjump: pick(/Vertical Jump/i),
    hrr: (() => { const t = Object.values(tests).filter(T => /^HRR %/.test(T.name) && T.best != null); return t.length ? Math.max(...t.map(T => T.best)) : null })(),
    vo2: pick(/VO2/i), at: (() => { const T = Object.values(tests).find(T => /Anaerobic Threshold/i.test(T.name)); return T ? (T.latest?.v ?? T.pb ?? null) : null })(),
  }

  // heart rate sessions
  const hr = D.hr[id] || []
  out.heart = { sessions: hr.length, minutes: Math.round(hr.reduce((a, h) => a + (h.minutes || 0), 0)), avgHr: Math.round(avg(hr.map(h => h.avg_hr).filter(Boolean)) || 0) || null, maxHr: hr.length ? Math.max(...hr.map(h => h.max_hr || 0)) || null : null,
    hrr: Object.values(tests).filter(T => /HRR|Heart Rate Recovery|Anaerobic/i.test(T.name)) }
  out.heart.list = [...hr].sort((a, b) => b.session_date.localeCompare(a.session_date)).map(h => ({ d: h.session_date, text: `${h.minutes ? Math.round(h.minutes) + ' min' : 'Session'}${h.avg_hr ? ` · avg ${h.avg_hr} bpm` : ''}`, tag: h.max_hr ? `max ${h.max_hr}` : '' }))

  // lab: latest value per test / metric / side
  const lab = D.lab[id] || []
  const labLatest = {}
  lab.forEach(r => { const k = `${r.test}|${r.metric}|${r.side || ''}`; if (!labLatest[k] || r.test_date > labLatest[k].test_date) labLatest[k] = r })
  const labTests = {}
  Object.values(labLatest).forEach(r => { (labTests[r.test] ||= { test: r.test, provider: r.provider, date: r.test_date, rows: [] }).rows.push(r); if (r.test_date > labTests[r.test].date) labTests[r.test].date = r.test_date })
  out.lab = { tests: Object.values(labTests).sort((a, b) => b.date.localeCompare(a.date)), count: Object.keys(labTests).length,
    list: [...lab].sort((a, b) => String(b.test_date).localeCompare(String(a.test_date))).map(r => ({ d: String(r.test_date).slice(0, 10), text: `${r.test} · ${r.metric}${r.side ? ` (${r.side})` : ''}`, tag: `${r.value ?? ''}${r.unit ? ' ' + r.unit : ''}` })), uploadsNew: (D.uploads[id] || []).filter(u => u.status === 'new').length }

  // wearables
  const w = D.wear[id] || []
  out.wear = { days: w.length, sleepH: r1(avg(w.map(x => x.sleep_seconds).filter(Boolean)) / 3600 || null), hrv: r1(avg(w.map(x => x.hrv).filter(Boolean))), rhr: r1(avg(w.map(x => x.resting_heart_rate).filter(Boolean))), recovery: r1(avg(w.map(x => x.recovery_score).filter(Boolean))), steps: Math.round(avg(w.map(x => x.steps).filter(Boolean)) || 0) || null }
  out.wear.list = [...w].sort((a, b) => String(b.day).localeCompare(String(a.day))).map(x => ({ d: String(x.day).slice(0, 10), text: [x.sleep_seconds ? `😴 ${r1(x.sleep_seconds / 3600)}h` : null, x.hrv ? `HRV ${Math.round(x.hrv)}` : null, x.resting_heart_rate ? `RHR ${Math.round(x.resting_heart_rate)}` : null, x.steps ? `${Math.round(x.steps).toLocaleString('en-GB')} steps` : null].filter(Boolean).join(' · ') || 'Synced', tag: x.recovery_score != null ? `${Math.round(x.recovery_score)}%` : '' }))

  // weight (weigh-ins on the register)
  const wts = (D.att[id] || []).filter(r => numv(r.weight_before) != null).sort((a, b) => a.session_date.localeCompare(b.session_date))
  const wf = wts[0] ? numv(wts[0].weight_before) : null, wl = wts.length ? numv(wts[wts.length - 1].weight_before) : null
  const outs = (D.att[id] || []).filter(r => numv(r.weight_before) != null && numv(r.weight_after) != null).map(r => numv(r.weight_before) - numv(r.weight_after))
  out.weight = { weighIns: wts.length, first: wf, latest: wl, change: wf != null && wl != null ? r1(wl - wf) : null, avgLoss: r1(avg(outs)),
    list: [...wts].reverse().map(r => ({ d: r.session_date, text: `${numv(r.weight_before)}kg${numv(r.weight_after) != null ? ` → ${numv(r.weight_after)}kg after` : ''}`, tag: numv(r.weight_after) != null ? `-${r1(numv(r.weight_before) - numv(r.weight_after))}kg` : '' })) }

  // MTP: latest boxing / kickboxing assessment, average score
  const mtpOf = rows => { const l = [...(rows || [])].sort((a, b) => String(b.assessed_at).localeCompare(String(a.assessed_at)))[0]; if (!l) return null
    const vals = Object.entries(l).filter(([k, v]) => typeof v === 'number' && !/id$/.test(k)).map(([, v]) => v); return { date: String(l.assessed_at).slice(0, 10), avg: r1(avg(vals)), n: vals.length } }
  out.mtp = { boxing: mtpOf(D.tptB[id]), kickboxing: mtpOf(D.tptK[id]) }

  // 🥊 bouts: fight record (profile) + bouts on the calendar in these dates / coming up
  const st = (D.stud || {})[id] || {}
  const fxs = (D.fx?.[id] || []).map(r => r.fixtures).filter(f => f && f.date && f.status !== 'cancelled')
  const today = todayIso()
  const inR = fxs.filter(f => f.date >= D.from && f.date <= D.to), up = fxs.filter(f => f.date > today).sort((a, b) => a.date.localeCompare(b.date))
  out.bouts = { inRange: inR.length, upcoming: up.length, next: up[0] ? `${up[0].title || 'Bout'} (${up[0].date})` : null,
    list: [...fxs].sort((a, b) => b.date.localeCompare(a.date)).map(f => ({ d: f.date, text: `${f.title || 'Bout'}${f.venue ? ' · ' + f.venue : ''}`, tag: f.date > today ? 'coming up' : '' })),
    w: st.wins ?? null, l: st.losses ?? null, d: st.draws ?? null, record: st.wins != null || st.losses != null ? `${st.wins || 0}-${st.losses || 0}-${st.draws || 0}` : null }
  out.inComp = !!st.in_comp

  out.detail = athleteDetail(f2f)
  // 🏅 new PBs in these dates: better than anything before them
  const pbs = []
  Object.values(tests).forEach(T => { if (T.best != null && T.before != null && (lowerIsBetter(T.name) ? T.best < T.before : T.best > T.before)) pbs.push({ area: 'Test', label: T.name, val: T.best, prev: T.before, unit: T.unit === 'sec' ? 's' : T.unit }) })
  const pre = athleteDetail(D.prePhys?.[id] || [])
  ;['running', 'watt', 'lifts', 'bodyweight'].forEach(a => {
    const bestOf = list => { const m = {}; list.forEach(e => { if (e.val == null) return; const c = m[e.label]; if (!c || (e.hi ? e.val > c.val : e.val < c.val)) m[e.label] = e }); return m }
    const now = bestOf(out.detail.areas[a]), was = bestOf(pre.areas[a])
    Object.values(now).forEach(e => { const w = was[e.label]; if (w && (e.hi ? e.val > w.val : e.val < w.val)) pbs.push({ area: { running: 'Run', watt: 'Watt bike', lifts: 'Lift', bodyweight: 'Body weight' }[a], label: e.label, val: e.val, prev: w.val, unit: e.unit, date: e.date }) })
  })
  out.pbs = pbs
  out.share = prof.report_share || {}
  return out
}

// team totals for the overview
export function teamTotals(list) {
  const L = list.filter(Boolean)
  const sum = f => L.reduce((a, m) => a + (f(m) || 0), 0)
  const attDue = sum(m => m.attendance.due), attDone = sum(m => m.attendance.done ?? Math.min(m.attendance.sessions, m.attendance.due || 0))
  const pdpL = L.filter(m => m.pdp.lines)
  const avgOf = arr => { const a = arr.filter(v => v != null); return a.length ? r1(avg(a)) : null }
  return {
    athletes: L.length,
    attendancePct: attDue ? Math.round(attDone / attDue * 100) : null, sessions: sum(m => m.attendance.sessions), due: attDue,
    f2fPct: L.length ? Math.round(avg(L.map(m => m.f2f.pct))) : null, f2fDays: sum(m => m.f2f.days),
    points: sum(m => m.points.total),
    pdpPct: pdpL.length ? Math.round(pdpL.reduce((a, m) => a + m.pdp.focusDays, 0) / Math.max(1, pdpL.reduce((a, m) => a + m.pdp.days, 0)) * 100) : null,
    tests: sum(m => m.testsDone), hrSessions: sum(m => m.heart.sessions), labTests: sum(m => m.lab.count),
    sleepH: avgOf(L.map(m => m.wear.sleepH)), hrv: avgOf(L.map(m => m.wear.hrv)), hrr: avgOf(L.map(m => m.key.hrr)),
    rhr: avgOf(L.map(m => m.wear.rhr)), recovery: avgOf(L.map(m => m.wear.recovery)), steps: (() => { const a = L.map(m => m.wear.steps).filter(v => v != null); return a.length ? Math.round(avg(a)) : null })(),
    wearables: L.filter(m => m.wear.days > 0).length,
    vo2: avgOf(L.map(m => m.key.vo2)), at: avgOf(L.map(m => m.key.at)),
    perWeek: avgOf(L.map(m => m.attendance.perWeek)), duePerWeek: avgOf(L.filter(m => m.attendance.due).map(m => m.attendance.duePerWeek)), onTimetable: avgOf(L.map(m => m.attendance.onTimetable)),
    weighIns: sum(m => m.weight.weighIns), avgLoss: avgOf(L.map(m => m.weight.avgLoss)),
    mtpB: avgOf(L.map(m => m.mtp.boxing?.avg)), mtpK: avgOf(L.map(m => m.mtp.kickboxing?.avg)),
    bouts: sum(m => m.bouts?.inRange), upcoming: sum(m => m.bouts?.upcoming),
    wins: sum(m => m.bouts?.w), losses: sum(m => m.bouts?.l), draws: sum(m => m.bouts?.d), inComp: L.filter(m => m.inComp).length,
  }
}

export { TEST_CATEGORIES }

// ---- 📒 every entry, by area (Dec 2026): the raw numbers behind the summary --------------------------------
const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? [v] : [])
const setVals = sets => arr(sets).map(x => typeof x === 'object' && x ? x : { value: x })
const n0 = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n }
const realSet = x => Object.entries(x).some(([k, v]) => !/^(isRest|rest|id)$/.test(k) && v !== '' && v != null)
export const DETAIL_AREAS = [
  ['running', 'Running', '#E6B800'], ['watt', 'Watt bike', '#E6B800'], ['lifts', 'Compound lifts', '#E6B800'], ['bodyweight', 'Body weight & circuits', '#E6B800'],
  ['snc', 'SnC', '#E6B800'], ['stretch', 'Stretch flows', '#E6B800'], ['other', 'Other sessions', '#E6B800'],
  ['technique', 'Technique', '#2F6BFF'], ['tactical', 'Tactical', '#FF2A2A'], ['mentality', 'Mentality', '#22B14C'], ['foundation', 'Foundation', '#C93BFF'],
]
const toSecsR = v => { if (v == null || v === '') return null; const t = String(v).trim(); if (t.includes(':')) { const p = t.split(':').map(parseFloat); return p.some(isNaN) ? null : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1] } const n = parseFloat(t); return isNaN(n) ? null : n }
const fmtSecsR = sec => { const m = Math.floor(sec / 60), x = Math.round((sec - m * 60) * 10) / 10; return `${m}:${x < 10 ? '0' : ''}${x}` }
export function athleteDetail(sessions) {
  const d = Object.fromEntries(DETAIL_AREAS.map(([k]) => [k, []]))
  const S = { liftBest: {}, liftVolume: 0, wattMax: null, wattDist: 0, bwReps: 0, runBest: {}, runBestN: {}, hydration: [], sleep: [], found: {}, ment: {}, techCats: {}, tacCats: {} }
  ;[...(sessions || [])].sort((a, b) => String(b.session_date).localeCompare(String(a.session_date))).forEach(s => {
    const date = s.session_date
    arr(s.running).forEach(e => {
      const sets = setVals(e.sets).filter(realSet); if (!sets.length && !e.source) return
      const label = [e.category || (e.source ? `${e.type || 'run'} (${e.source})` : 'Run'), e.test].filter(Boolean).join(' · ')
      const vals = sets.map(x => x.value ?? Object.values(x).find(v => v !== '' && typeof v !== 'boolean')).filter(v => v !== '' && v != null)
      const rn = vals.map(toSecsR).filter(v => v != null), hiR = e.category === 'Interval'
      d.running.push({ date, label, detail: vals.join(' / '), val: rn.length ? (hiR ? Math.max(...rn) : Math.min(...rn)) : null, unit: hiR ? 'km' : (e.category === 'Timed Sprints' ? 's' : 'time'), hi: hiR })
      // times are m:ss (seconds for sprints); intervals are distance (km, higher is better)
      const nums = vals.map(toSecsR).filter(v => v != null)
      if (e.category && nums.length) {
        const k = label, hi = e.category === 'Interval', best = hi ? Math.max(...nums) : Math.min(...nums)
        const cur = S.runBestN[k]; if (cur == null || (hi ? best > cur : best < cur)) { S.runBestN[k] = best; S.runBest[k] = hi ? `${best} km` : (e.category === 'Timed Sprints' ? `${best}s` : fmtSecsR(best)) }
      }
    })
    arr(s.watt_bike).forEach(e => {
      const sets = setVals(e.sets).filter(realSet); if (!sets.length && !e.source) return
      const w = sets.map(x => n0(x.wattage)).filter(v => v != null), dist = sets.reduce((a, x) => a + (n0(x.distance) || 0), 0)
      if (w.length) S.wattMax = Math.max(S.wattMax ?? 0, ...w); S.wattDist += dist
      d.watt.push({ date, label: e.interval_mode || e.group || 'Watt bike', val: w.length ? Math.max(...w) : null, unit: 'W', hi: true, detail: sets.length ? `${sets.length} sets · max ${w.length ? Math.max(...w) : '—'} W · avg ${w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length) : '—'} W · ${Math.round(dist * 100) / 100} km` : (e.sets || []).join(' ') })
    })
    arr(s.bodyweight).forEach(e => {
      const sets = setVals(e.sets).filter(realSet); if (!sets.length) return
      if (e.category === 'compound_lifts') {
        const best = Math.max(...sets.map(x => n0(x.weight) || 0)); const vol = sets.reduce((a, x) => a + (n0(x.weight) || 0) * (n0(x.reps) || 0), 0)
        S.liftVolume += vol; if (!S.liftBest[e.type] || best > S.liftBest[e.type]) S.liftBest[e.type] = best
        d.lifts.push({ date, label: e.type, detail: sets.map(x => `${x.reps || '?'}×${x.weight || '?'}kg`).join(', '), best, val: best || null, unit: 'kg', hi: true })
      } else {
        const reps = sets.reduce((a, x) => a + (n0(x.value ?? x.reps) || 0), 0); S.bwReps += reps
        const isT = sets.some(x => String(x.value ?? '').includes(':')) || e.category === 'circuit' || e.category === 'isometrics'
        const tv = sets.map(x => toSecsR(x.value ?? x.reps)).filter(v => v != null)
        d.bodyweight.push({ date, val: tv.length ? (isT ? (e.category === 'circuit' ? Math.min(...tv) : Math.max(...tv)) : tv.reduce((a, b) => a + b, 0)) : null, unit: isT ? 'time' : 'reps', hi: !(isT && e.category === 'circuit'), label: [e.category === 'circuit' ? 'Circuit' : e.category === 'abs' ? 'Abs' : null, e.type].filter(Boolean).join(' · ') || 'Body weight', detail: sets.map(x => x.value ?? x.reps ?? '').filter(Boolean).join(' / ') + (e.duration ? ` · ${e.duration}` : '') })
      }
    })
    arr(s.snc).forEach(e => { if (!e || (!e.routine && !arr(e.sets).length)) return; d.snc.push({ date, label: e.routine || 'SnC', detail: [e.description, setVals(e.sets).filter(realSet).length ? `${setVals(e.sets).filter(realSet).length} sets` : ''].filter(Boolean).join(' · ') }) })
    { const names = arr(s.stretch_flows).filter(x => typeof x === 'string' ? x.trim() : x); if (names.length) d.stretch.push({ date, label: names.map(x => typeof x === 'string' ? x : (x.name || 'Stretch flow')).join(', '), detail: '' }) }
    arr(s.other_session).forEach(e => { const sets = arr(e.sets).filter(Boolean); if (!sets.length && !e.type) return; d.other.push({ date, label: `${e.type || 'Session'}${e.source ? ` (${e.source}${e.unconfirmed ? ', not confirmed' : ''})` : ''}`, detail: sets.map(x => typeof x === 'object' ? Object.values(x).join(' ') : x).join(' · ') }) })
    arr(s.techniques).forEach(t => { const k = `${t.style || ''} · ${t.category || ''}`; S.techCats[k] = (S.techCats[k] || 0) + 1; d.technique.push({ date, label: [t.style, t.category].filter(Boolean).join(' · '), detail: [t.technique, t.note].filter(Boolean).join(' — ') }) })
    arr(s.tactical).forEach(t => { S.tacCats[t.category] = (S.tacCats[t.category] || 0) + 1; d.tactical.push({ date, label: t.category || 'Tactical', detail: [t.item, t.note].filter(Boolean).join(' — ') }) })
    Object.entries(s.mentality_log || {}).forEach(([k, v]) => {
      if (!v) return
      const n = Array.isArray(v.entries) ? v.entries.length : (n0(v.count) || (typeof v === 'object' && Object.keys(v).length ? 1 : 0)); if (!n) return
      S.ment[k] = (S.ment[k] || 0) + n
      const det = Array.isArray(v.entries) ? v.entries.map(x => x.type || x.note || x.text || '').filter(Boolean).join(', ') : (v.count != null ? `× ${v.count}` : (v.note || v.text || ''))
      d.mentality.push({ date, label: k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()), detail: String(det).slice(0, 140) })
    })
    Object.entries(s.wellbeing || {}).forEach(([k, v]) => {
      if (!v || (k === 'sleep' && v.unconfirmed)) return
      S.found[k] = (S.found[k] || 0) + 1
      let det = ''
      if (k === 'sleep') { const h = n0(v.hours); if (h != null) S.sleep.push(h); det = [h != null ? `${h} h` : '', v.quality ? `quality ${v.quality}` : ''].filter(Boolean).join(' · ') }
      else if (k === 'hydration') { const l = n0(v.total ?? v.litres); if (l != null) S.hydration.push(l); det = l != null ? `${l} L` : '' }
      else if (typeof v === 'object') det = n0(v.total) != null ? `${v.total}` : (v.note || v.text || (Array.isArray(v.entries) ? `${v.entries.length} entries` : ''))
      d.foundation.push({ date, label: k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()), detail: String(det).slice(0, 140) })
    })
  })
  const av = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null
  return { areas: d, S: { ...S, sleepAvg: av(S.sleep), hydrationAvg: av(S.hydration), wattDist: Math.round(S.wattDist * 100) / 100, liftVolume: Math.round(S.liftVolume) } }
}

// ▲▼ the period just before, to compare with: month-to-date -> the same days of last month, otherwise the same length right before
export function previousRange({ from, to }) {
  const f = new Date(from + 'T12:00:00'), t = new Date(to + 'T12:00:00')
  if (f.getDate() === 1) {
    const pf = new Date(f.getFullYear(), f.getMonth() - 1, 1, 12), last = new Date(f.getFullYear(), f.getMonth(), 0, 12)
    const sameMonth = t.getMonth() === f.getMonth() && t.getFullYear() === f.getFullYear()
    const pt = sameMonth ? new Date(pf.getFullYear(), pf.getMonth(), Math.min(t.getDate(), last.getDate()), 12) : new Date(f.getTime() - 864e5)
    if (sameMonth) return { from: iso(pf), to: iso(pt) }
  }
  const len = Math.round((t - f) / 864e5) + 1
  const pt = new Date(f.getTime() - 864e5), pf = new Date(pt.getTime() - (len - 1) * 864e5)
  return { from: iso(pf), to: iso(pt) }
}

// ⬇ spreadsheet download (CSV opens in Excel / Numbers / Google Sheets)
export function downloadCsv(filename, header, rows) {
  const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const csv = [header, ...rows].map(r => r.map(esc).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = filename.replace(/[^\w .-]+/g, '') + '.csv'; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
