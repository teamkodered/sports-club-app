import TimetableEditor from '../components/shared/TimetableEditor.jsx'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { loadReportData, athleteMetrics, teamTotals, presetRange, REPORT_SECTIONS, DETAIL_AREAS, previousRange, downloadCsv } from '../lib/reportData.js'
import AthleteReport, { RANGES, Stat, ReportBody, Delta } from '../components/shared/AthleteReport.jsx'
import { LineChart, BarChart, weeklyBars, fmtVal } from '../components/shared/MiniCharts.jsx'

// 📊 Reports (Dec 2026): everything collected -- attendance, Fit II Fight, points, PDP, tests (grip, bleep, HRR…),
// heart rate, lab results, wearables, weight, MTP. Team overview -> athlete list (sort, tick to compare) -> each report.
const GROUPS = [['incomp_app', 'In comp · using the app'], ['incomp', 'In comp'], ['app', 'Using the app'], ['kr', 'KR'], ['krba', 'KRBA'], ['all', 'All athletes']]
const COLS = [
  ['name', 'Athlete', m => m.name],
  ['att', 'Attend.', m => m.attendance.pct, v => v == null ? '—' : `${v}%`],
  ['sess', 'Sessions', m => m.attendance.sessions],
  ['f2f', 'F2F days', m => m.f2f.days],
  ['pts', 'Points', m => m.points.total],
  ['pdp', 'PDP', m => m.pdp.pct, v => v == null ? '—' : `${v}%`],
  ['tests', 'Tests', m => m.testsDone],
  ['grip', 'Grip', m => m.key.grip, v => v == null ? '—' : `${v}kg`],
  ['bleep', 'Bleep', m => m.key.bleep],
  ['hrr', 'HRR', m => m.key.hrr, v => v == null ? '—' : `${v}%`],
  ['hr', 'HR sess.', m => m.heart.sessions],
  ['lab', 'Lab', m => m.lab.count],
  ['sleep', 'Sleep', m => m.wear.sleepH, v => v == null ? '—' : `${v}h`],
  ['wt', 'Weight', m => m.weight.latest, v => v == null ? '—' : `${v}kg`],
  ['runs', 'Runs', m => m.detail.areas.running.length],
  ['wattmax', 'Watt max', m => m.detail.S.wattMax, v => v == null ? '—' : `${v}W`],
  ['liftvol', 'Lift vol.', m => m.detail.S.liftVolume || null, v => v == null ? '—' : `${v.toLocaleString('en-GB')}kg`],
  ['bwreps', 'BW reps', m => m.detail.S.bwReps || null],
  ['pbs', '🏅 PBs', m => m.pbs?.length || null],
]
// compare rows (label, value, higher is better?)
const CMP = [
  ['Attendance', m => m.attendance.pct, '%'], ['Sessions', m => m.attendance.sessions], ['Sessions a week', m => m.attendance.perWeek], ['On timetable', m => m.attendance.onTimetable], ['Possible sessions', m => m.attendance.due],
  ['F2F days logged', m => m.f2f.days], ['Physical days', m => m.f2f.secDays.physical], ['Technical days', m => m.f2f.secDays.technique], ['Tactical days', m => m.f2f.secDays.tactical], ['Mentality days', m => m.f2f.secDays.mentality], ['Foundation days', m => m.f2f.secDays.wellbeing],
  ['Points', m => m.points.total], ['PDP focus days', m => m.pdp.pct, '%'], ['Test results', m => m.testsDone],
  ['Grip PB', m => m.key.grip, 'kg'], ['Bleep PB', m => m.key.bleep], ['Vertical jump PB', m => m.key.vjump, 'cm'], ['Best HRR', m => m.key.hrr, '%'],
  ['HR sessions', m => m.heart.sessions], ['Avg HR', m => m.heart.avgHr, 'bpm', false], ['Lab tests', m => m.lab.count],
  ['Sleep', m => m.wear.sleepH, 'h'], ['HRV', m => m.wear.hrv, 'ms'], ['Resting HR', m => m.wear.rhr, 'bpm', false], ['Recovery', m => m.wear.recovery, '%'], ['Steps', m => m.wear.steps], ['VO2 max', m => m.key.vo2], ['Anaerobic threshold', m => m.key.at, 'bpm', null], ['Bouts', m => m.bouts?.inRange], ['Wins', m => m.bouts?.w], ['Losses', m => m.bouts?.l, '', false],
  ['Weight', m => m.weight.latest, 'kg', null], ['Weight change', m => m.weight.change, 'kg', null], ['Boxing MTP', m => m.mtp.boxing?.avg, '/10'], ['Kickboxing MTP', m => m.mtp.kickboxing?.avg, '/10'],
  ['Runs logged', m => m.detail.areas.running.length], ['Watt bike sessions', m => m.detail.areas.watt.length], ['Watt bike max', m => m.detail.S.wattMax, 'W'], ['Watt bike distance', m => m.detail.S.wattDist || null, 'km'],
  ['Lifts logged', m => m.detail.areas.lifts.length], ['Lift volume', m => m.detail.S.liftVolume || null, 'kg'], ['Body weight reps', m => m.detail.S.bwReps || null],
  ['SnC sessions', m => m.detail.areas.snc.length], ['Stretch flows', m => m.detail.areas.stretch.length], ['Other sessions', m => m.detail.areas.other.length],
  ['Technique entries', m => m.detail.areas.technique.length], ['Tactical entries', m => m.detail.areas.tactical.length], ['Mentality entries', m => m.detail.areas.mentality.length], ['Foundation entries', m => m.detail.areas.foundation.length],
  ['Sleep logged', m => m.detail.S.sleepAvg, 'h'], ['Water', m => m.detail.S.hydrationAvg, 'L'], ['New PBs', m => m.pbs?.length || null],
]
// 🔍 deeper tables: one per overview tile / training area -- every athlete, the numbers behind it
const top = (o, n = 3) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ×${v}`).join(', ')
const DEEP = {
  pbs: ['New PBs', [['PBs', m => m.pbs?.length || null], ['Which', m => (m.pbs || []).map(p => `${p.label} ${fmtVal(p.val, p.unit)} (was ${fmtVal(p.prev, p.unit)})`).join(' · ') || null]]],
  attendance: ['Attendance', [['Attend.', m => m.attendance.pct, '%'], ['Sessions', m => m.attendance.sessions], ['Possible', m => m.attendance.due], ['Counted', m => m.attendance.done], ['🏖 On holiday', m => m.attendance.holidayAttended || null], ['A week', m => m.attendance.perWeek], ['On timetable', m => m.attendance.onTimetable], ['Possible sessions', m => m.attendance.due], ['Days in', m => m.attendance.days]]],
  f2f: ['Fit II Fight', [['Days', m => m.f2f.days], ['% of days', m => m.f2f.pct, '%'], ['Physical', m => m.f2f.secDays.physical], ['Technical', m => m.f2f.secDays.technique], ['Tactical', m => m.f2f.secDays.tactical], ['Mentality', m => m.f2f.secDays.mentality], ['Foundation', m => m.f2f.secDays.wellbeing]]],
  pdp: ['PDP', [['Focus', m => m.pdp.pct, '%'], ['Focus days', m => m.pdp.focusDays], ['Ticked', m => m.pdp.ticks], ['Lines', m => m.pdp.lines], ['Focus now', m => m.pdp.focusNow.join(' · ') || null]]],
  points: ['Points', [['Points', m => m.points.total], ['Biggest', m => m.points.byReason.slice(0, 3).map(([r, n]) => `${r} ${n}`).join(', ') || null]]],
  tests: ['Tests', [['Results', m => m.testsDone], ['Grip PB', m => m.key.grip, 'kg'], ['Bleep PB', m => m.key.bleep], ['VJ PB', m => m.key.vjump, 'cm'], ['Best HRR', m => m.key.hrr, '%'], ['VO2 max', m => m.key.vo2], ['Threshold', m => m.key.at, 'bpm']]],
  heart: ['Heart rate', [['Best HRR', m => m.key.hrr, '%'], ['HR sessions', m => m.heart.sessions], ['Minutes', m => m.heart.minutes || null], ['Avg HR', m => m.heart.avgHr], ['Max HR', m => m.heart.maxHr]]],
  lab: ['Lab testing', [['Tests', m => m.lab.count], ['Latest', m => m.lab.tests[0] ? `${m.lab.tests[0].test} (${m.lab.tests[0].date})` : null], ['New uploads', m => m.lab.uploadsNew || null]]],
  bouts: ['Bouts', [['Record', m => m.bouts?.record], ['Bouts in dates', m => m.bouts?.inRange || null], ['Coming up', m => m.bouts?.upcoming || null], ['Next', m => m.bouts?.next], ['In comp', m => m.inComp ? 'Yes' : null]]],
  weight: ['Weight', [['Latest', m => m.weight.latest, 'kg'], ['Change', m => m.weight.change, 'kg'], ['Weigh-ins', m => m.weight.weighIns || null], ['Avg lost / session', m => m.weight.avgLoss, 'kg']]],
  mtp: ['MTP', [['Boxing', m => m.mtp.boxing?.avg, '/10'], ['Kickboxing', m => m.mtp.kickboxing?.avg, '/10']]],
  wear: ['Wearables', [['Sleep', m => m.wear.sleepH, 'h'], ['HRV', m => m.wear.hrv, 'ms'], ['Resting HR', m => m.wear.rhr], ['Recovery', m => m.wear.recovery, '%'], ['Steps', m => m.wear.steps]]],
  running: ['Running', [['Runs', m => m.detail.areas.running.length], ['Best times', m => Object.entries(m.detail.S.runBest).map(([k, v]) => `${k} ${v}`).join(', ') || null], ['Latest', m => m.detail.areas.running[0] ? `${m.detail.areas.running[0].label} ${m.detail.areas.running[0].detail}` : null]]],
  watt: ['Watt bike', [['Sessions', m => m.detail.areas.watt.length], ['Max', m => m.detail.S.wattMax, 'W'], ['Distance', m => m.detail.S.wattDist || null, 'km'], ['Latest', m => m.detail.areas.watt[0]?.detail || null]]],
  lifts: ['Compound lifts', [['Logged', m => m.detail.areas.lifts.length], ['Volume', m => m.detail.S.liftVolume || null, 'kg'], ['Bests', m => Object.entries(m.detail.S.liftBest).map(([t, w]) => `${t} ${w}kg`).join(', ') || null]]],
  bodyweight: ['Body weight & circuits', [['Logged', m => m.detail.areas.bodyweight.length], ['Reps', m => m.detail.S.bwReps || null], ['Latest', m => m.detail.areas.bodyweight[0] ? `${m.detail.areas.bodyweight[0].label} ${m.detail.areas.bodyweight[0].detail}` : null]]],
  snc: ['SnC', [['Sessions', m => m.detail.areas.snc.length], ['Latest', m => m.detail.areas.snc[0]?.label || null]]],
  stretch: ['Stretch flows', [['Logged', m => m.detail.areas.stretch.length], ['Latest', m => m.detail.areas.stretch[0]?.label || null]]],
  other: ['Other sessions', [['Logged', m => m.detail.areas.other.length], ['Latest', m => m.detail.areas.other[0] ? `${m.detail.areas.other[0].label} ${m.detail.areas.other[0].detail}` : null]]],
  technique: ['Technique', [['Entries', m => m.detail.areas.technique.length], ['Most', m => top(m.detail.S.techCats) || null]]],
  tactical: ['Tactical', [['Entries', m => m.detail.areas.tactical.length], ['Most', m => top(m.detail.S.tacCats) || null]]],
  mentality: ['Mentality', [['Entries', m => m.detail.areas.mentality.length], ['Most', m => top(m.detail.S.ment) || null]]],
  foundation: ['Foundation', [['Entries', m => m.detail.areas.foundation.length], ['Sleep', m => m.detail.S.sleepAvg, 'h'], ['Water', m => m.detail.S.hydrationAvg, 'L'], ['Most', m => top(m.detail.S.found) || null]]],
}
const H1 = ({ children }) => <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 30, letterSpacing: 0.5, lineHeight: 1 }}>{children}</div>
const chipS = on => ({ padding: '6px 12px', borderRadius: 16, border: `1px solid ${on ? '#F5C542' : '#3A4148'}`, background: on ? '#F5C54222' : 'transparent', color: on ? '#F5C542' : '#D8D8D8', fontWeight: 700, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' })

// embedded: shown inside the Athlete Dashboard -- teamIds (the dashboard's Team filters) decide who's in it
// and appOnly keeps only athletes using the app (last 30 days); the page's own group pill is hidden then.
const TT_COLS = ['On timetable']
// 🔍 tap a number -> the list behind it (deep tables use the column label, the athletes table its key)
const DRILL = {
  Sessions: m => ['Sessions attended', m.attendance.list],
  sess: m => ['Sessions attended', m.attendance.list],
  Possible: m => ['Possible sessions', m.attendance.possible, m.attendance.extras],
  'Possible sessions': m => ['Possible sessions', m.attendance.possible, m.attendance.extras],
  Counted: m => ['Possible sessions', m.attendance.possible, m.attendance.extras],
  att: m => ['Possible sessions', m.attendance.possible, m.attendance.extras],
  'Attend.': m => ['Possible sessions', m.attendance.possible, m.attendance.extras],
  '🏖 On holiday': m => ['Holiday sessions', m.attendance.possible.filter(x => x.hol)],
  Points: m => ['Points', m.points.list],
  pts: m => ['Points', m.points.list],
  'Weigh-ins': m => ['Weigh-ins', m.weight.list],
  'Bouts in dates': m => ['Bouts', m.bouts?.list || []],
  'Coming up': m => ['Bouts', m.bouts?.list || []],
  Bouts: m => ['Bouts', m.bouts?.list || []],
  Results: m => ['Test results', m.testList],
  tests: m => ['Test results', m.testList],
  'F2F days': m => ['Fit II Fight days', m.f2f.list], f2f: m => ['Fit II Fight days', m.f2f.list], Days: m => ['Fit II Fight days', m.f2f.list],
  'Focus days': m => ['PDP ticks', m.pdp.list], Ticked: m => ['PDP ticks', m.pdp.list], pdp: m => ['PDP ticks', m.pdp.list], Focus: m => ['PDP ticks', m.pdp.list],
  'HR sessions': m => ['HR sessions', m.heart.list], hr: m => ['HR sessions', m.heart.list],
  Tests: m => ['Lab results', m.lab.list], lab: m => ['Lab results', m.lab.list],
  Sleep: m => ['Wearable days', m.wear.list], HRV: m => ['Wearable days', m.wear.list], 'Resting HR': m => ['Wearable days', m.wear.list], Recovery: m => ['Wearable days', m.wear.list], Steps: m => ['Wearable days', m.wear.list], sleep: m => ['Wearable days', m.wear.list],
  PBs: m => ['New PBs', (m.pbs || []).map(p => ({ d: p.date || '', text: `${p.area}: ${p.label}`, tag: `${p.val}${p.unit || ''}${p.prev != null ? ` (was ${p.prev})` : ''}` }))],
  pbs: m => ['New PBs', (m.pbs || []).map(p => ({ d: p.date || '', text: `${p.area}: ${p.label}`, tag: `${p.val}${p.unit || ''}${p.prev != null ? ` (was ${p.prev})` : ''}` }))],
}
// overview tile / deeper table -> which list to join up for '📋 Every entry' (the whole team, newest first)
const DEEP_DRILL = { attendance: 'Possible', f2f: 'Days', pdp: 'Focus days', points: 'Points', tests: 'Results', heart: 'HR sessions', lab: 'Tests', wear: 'Sleep', bouts: 'Bouts', weight: 'Weigh-ins', pbs: 'PBs' }
const fmtDay = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : ''   // tap -> 🗓 their timetable pop-up
export default function Reports({ embedded = false, teamIds = null, appOnly = false }) {
  const [ttEdit, setTtEdit] = useState(null), [reload, setReload] = useState(0), [drill, setDrill] = useState(null)
  const Tap = ({ k, children }) => <button type="button" onClick={() => { setDeep(d => d === k ? null : k); setDeepView('table'); setGraphType(null); setTimeout(() => document.getElementById('kc-deep')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }} style={{ all: 'unset', cursor: 'pointer', display: 'block', outline: deep === k ? '2px solid #F5C542' : 'none', borderRadius: 10 }}>{children}</button>
  const [students, setStudents] = useState([])
  const [active, setActive] = useState(null)
  const [group, setGroup] = useState('incomp_app')
  const [range, setRange] = useState('month')
  const [inclHol, setInclHol] = useState(false)   // 🏖 count holiday sessions as due too ('true number')
  const [D, setD] = useState(null), [loading, setLoading] = useState(true), [P, setP] = useState(null)   // P = the period before (▲▼)
  const [sort, setSort] = useState(['att', -1])
  const [sel, setSel] = useState([])
  const [view, setView] = useState('list')   // list | compare
  const [open, setOpen] = useState(null)      // athlete report open
  const [deep, setDeep] = useState(null)      // 🔍 a deeper table (overview tile / training area)
  const [deepView, setDeepView] = useState('table')   // table | types | graph
  const [hideNone, setHideNone] = useState(true)
  const [graphType, setGraphType] = useState(null)
  useEffect(() => {
    supabase.from('students').select('id, is_kr, is_pts, discipline, discipline_codes, in_comp, app_access, archived_at, league_hidden, not_athlete, members(first_name, last_name, status)').is('archived_at', null)
      .then(({ data }) => setStudents((data || []).filter(s => s.members?.status !== 'stopped' && !s.not_athlete && (s.is_kr || s.is_pts || s.discipline === 'KRBA' || /KRBA/.test(s.discipline_codes || '') || s.app_access))))
    const since = new Date(Date.now() - 30 * 864e5).toISOString().split('T')[0]
    supabase.from('fit2fight_sessions').select('student_id').gte('session_date', since).then(({ data }) => setActive(new Set((data || []).map(r => r.student_id))))
  }, [])
  const idSet = useMemo(() => teamIds ? new Set(teamIds) : null, [teamIds && teamIds.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const team = useMemo(() => students.filter(s => {
    const app = !active || active.has(s.id), krba = s.discipline === 'KRBA' || /KRBA/.test(s.discipline_codes || '')
    if (idSet) return idSet.has(s.id) && (!appOnly || app)
    return group === 'all' ? true : group === 'incomp' ? s.in_comp : group === 'app' ? app : group === 'kr' ? s.is_kr : group === 'krba' ? krba : (s.in_comp && app)
  }), [students, active, group, idSet, appOnly])
  const ids = useMemo(() => team.map(s => s.id), [team])
  useEffect(() => {
    if (!ids.length) { setD(null); setLoading(false); return }
    let live = true; setLoading(true); setP(null)
    loadReportData(ids, presetRange(range)).then(d => { if (live) { setD(d); setLoading(false) } })
    loadReportData(ids, previousRange(presetRange(range))).then(d => { if (live) setP(d) })
    return () => { live = false }
  }, [ids.join(','), range, reload]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  const rows = useMemo(() => D ? team.map(s => ({ ...athleteMetrics(s.id, { ...D, includeHolidays: inclHol }), name: name(s) })) : [], [D, team, inclHol])
  const totals = useMemo(() => teamTotals(rows), [rows])
  const prevById = useMemo(() => P ? Object.fromEntries(team.map(s => [s.id, athleteMetrics(s.id, { ...P, includeHolidays: inclHol })])) : {}, [P, team, inclHol])
  const prevTotals = useMemo(() => P ? teamTotals(Object.values(prevById)) : null, [prevById, P])
  const [showDelta, setShowDelta] = useState(true)
  const td = (get, unit = '', hi = true) => prevTotals && showDelta ? <Delta now={get(totals)} prev={get(prevTotals)} unit={unit} hi={hi} /> : null
  const prevLabel = (() => { const p = previousRange(presetRange(range)), f = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); return `${f(p.from)} – ${f(p.to)}` })()
  const pbTotal = rows.reduce((a, m) => a + (m.pbs?.length || 0), 0)
  const sorted = useMemo(() => {
    const col = COLS.find(c => c[0] === sort[0]) || COLS[0]
    return [...rows].sort((a, b) => { const x = col[2](a), y = col[2](b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort[1] })
  }, [rows, sort])
  const toggle = id => setSel(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id])
  const picked = rows.filter(r => sel.includes(r.id))

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: embedded ? 0 : '8px 4px 60px', color: '#F2F2F2' }}>
      {ttEdit && <TimetableEditor studentId={ttEdit.id} name={ttEdit.name} onClose={() => setTtEdit(null)} onChanged={() => setReload(x => x + 1)} />}
      {drill && (
        <div role="dialog" aria-modal="true" aria-label={drill.title} onClick={() => setDrill(null)} style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, maxHeight: '85vh', overflowY: 'auto', overscrollBehavior: 'contain', background: '#14181C', border: '1px solid #2A3138', borderRadius: 14, padding: 14, color: '#F2F2F2' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <b style={{ flex: 1, fontSize: 17 }}>{drill.name} · {drill.title} <span style={{ color: '#9A9A9A', fontWeight: 400, fontSize: 14 }}>({drill.items.length})</span></b>
              <button type="button" className="btn btn-sm" onClick={() => setDrill(null)}>Close</button>
            </div>
            {drill.title === 'Possible sessions' && <button type="button" className="btn btn-sm" style={{ marginBottom: 10 }} onClick={() => { setTtEdit({ id: drill.id, name: drill.name }); setDrill(null) }}>🗓 Edit their timetable</button>}
            {!drill.items.length && <div style={{ color: '#9A9A9A' }}>Nothing in these dates.</div>}
            {drill.items.map((x, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 4px', borderTop: i ? '1px solid #232A31' : 'none', fontSize: 15, opacity: x.counted === false ? 0.6 : 1 }}>
                <span style={{ width: 96, flexShrink: 0, color: '#9A9A9A', fontSize: 13 }}>{fmtDay(x.d)}</span>
                <span style={{ flex: 1 }}>{x.text}</span>
                {x.tag && <span style={{ fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', color: /✗/.test(x.tag) ? '#E24B4A' : /✓|^\+/.test(x.tag) ? '#1D9E75' : /🏖/.test(x.tag) ? '#EF9F27' : '#C8C8C8' }}>{x.tag}</span>}
              </div>
            ))}
            {drill.extras?.length > 0 && <>
              <div style={{ fontSize: 12, color: '#9A9A9A', margin: '12px 0 4px', textTransform: 'uppercase', letterSpacing: 1 }}>Extra sessions (not on their timetable -- count as a bonus)</div>
              {drill.extras.map((x, i) => (
                <div key={'e' + i} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 4px', borderTop: '1px solid #232A31', fontSize: 15 }}>
                  <span style={{ width: 96, flexShrink: 0, color: '#9A9A9A', fontSize: 13 }}>{fmtDay(x.d)}</span><span style={{ flex: 1 }}>{x.text}</span><span style={{ fontWeight: 700, fontSize: 13, color: '#1D9E75' }}>{x.tag}</span>
                </div>
              ))}
            </>}
          </div>
        </div>
      )}
      {!embedded && <div style={{ textAlign: 'center', margin: '10px 0 14px' }}><H1>📊 REPORTS</H1><div style={{ fontSize: 13, color: '#9A9A9A', marginTop: 4 }}>Everything collected, for the team and each athlete</div></div>}

      <div className="card" style={{ padding: 12, marginBottom: 12 }}>
        {/* one pill each -- tap to step to the next choice */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {!idSet ? (
          <button type="button" style={{ ...chipS(true), fontSize: 14, padding: '8px 14px' }} title="Tap for the next group"
            onClick={() => { const i = GROUPS.findIndex(g => g[0] === group); setGroup(GROUPS[(i + 1) % GROUPS.length][0]); setSel([]) }}>
            👥 {GROUPS.find(g => g[0] === group)?.[1]} ⇄
          </button>
          ) : <span style={{ fontSize: 12, color: '#9A9A9A' }}>👥 {team.length} athletes -- set by the Team filters above</span>}
          <button type="button" style={{ ...chipS(true), fontSize: 14, padding: '8px 14px' }} title="Tap for the next dates"
            onClick={() => { const i = RANGES.findIndex(r => r[0] === range); setRange(RANGES[(i + 1) % RANGES.length][0]) }}>
            📅 {RANGES.find(r => r[0] === range)?.[1]} ⇄
          </button>
          <button type="button" aria-pressed={inclHol} style={{ ...chipS(inclHol), fontSize: 14, padding: '8px 14px' }}
            title="Holidays: left out of attendance (bonus if they came), or counted like any other day for the true number"
            onClick={() => setInclHol(v => !v)}>
            🏖 {inclHol ? 'Holidays counted (true number)' : 'Holidays left out'} ⇄
          </button>
        </div>
      </div>

      {/* team overview */}
      <div className="card" style={{ padding: 12, marginBottom: 12, borderTop: '3px solid #F5C542' }}>
        <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: '#F5C542', marginBottom: 2 }}>TEAM OVERVIEW <span style={{ fontSize: 14, color: '#9A9A9A', fontStyle: 'normal', fontWeight: 600 }}>· {totals.athletes} athletes</span></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: '#9A9A9A' }}>▲▼ compared with {prevLabel}{!P ? ' (loading…)' : ''}</span>
          <button type="button" className="btn btn-sm" onClick={() => setShowDelta(v => !v)}>{showDelta ? 'Hide ▲▼' : 'Show ▲▼'}</button>
        </div>
        {loading ? <p style={{ color: '#9A9A9A' }}>Loading…</p> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
            <Tap k="attendance"><Stat label="Attendance" value={totals.attendancePct != null ? `${totals.attendancePct}%` : '—'} sub={`${totals.sessions} of ${totals.due} possible sessions`} colour="#2F6BFF" delta={td(x => x.attendancePct, '%')} /></Tap>
            <Tap k="f2f"><Stat label="Fit II Fight" value={totals.f2fPct != null ? `${totals.f2fPct}%` : '—'} sub={`${totals.f2fDays} days logged`} colour="#E24B4A" delta={td(x => x.f2fPct, '%')} /></Tap>
            <Tap k="pdp"><Stat label="PDP focus" value={totals.pdpPct != null ? `${totals.pdpPct}%` : '—'} sub="of days" colour="#E6B800" delta={td(x => x.pdpPct, '%')} /></Tap>
            <Tap k="points"><Stat label="Points" value={totals.points.toLocaleString('en-GB')} colour="#F5C542" delta={td(x => x.points, '')} /></Tap>
            <Tap k="tests"><Stat label="Test results" value={totals.tests} colour="#EF9F27" delta={td(x => x.tests, '')} /></Tap>
            <Tap k="heart"><Stat label="Avg best HRR" value={totals.hrr != null ? `${totals.hrr}%` : '—'} colour="#FF4D6D" /></Tap>
            <Tap k="heart"><Stat label="HR sessions" value={totals.hrSessions} colour="#FF4D6D" delta={td(x => x.hrSessions, '')} /></Tap>
            <Tap k="pbs"><Stat label="🏅 New PBs" value={pbTotal} sub="beat their old best" colour="#F5C542" /></Tap>
            <Tap k="lab"><Stat label="Lab tests" value={totals.labTests} colour="#3DC8FF" /></Tap>
            <Tap k="wear"><Stat label="Avg sleep" value={totals.sleepH != null ? `${totals.sleepH} h` : '—'} colour="#C93BFF" delta={td(x => x.sleepH, 'h')} /></Tap>
            <Tap k="wear"><Stat label="Avg HRV" value={totals.hrv ?? '—'} sub="ms" colour="#C93BFF" delta={td(x => x.hrv, '')} /></Tap>
            <Tap k="wear"><Stat label="Avg resting HR" value={totals.rhr ?? '—'} sub="bpm" colour="#C93BFF" delta={td(x => x.rhr, '', false)} /></Tap>
            <Tap k="wear"><Stat label="Avg recovery" value={totals.recovery != null ? `${totals.recovery}%` : '—'} colour="#C93BFF" delta={td(x => x.recovery, '%')} /></Tap>
            <Tap k="wear"><Stat label="Avg steps" value={totals.steps != null ? totals.steps.toLocaleString('en-GB') : '—'} sub="a day" colour="#C93BFF" delta={td(x => x.steps, '')} /></Tap>
            <Tap k="wear"><Stat label="Wearables" value={totals.wearables} sub={`of ${totals.athletes} sending data`} colour="#C93BFF" /></Tap>
            <Tap k="tests"><Stat label="Avg VO2 max" value={totals.vo2 ?? '—'} colour="#EF9F27" delta={td(x => x.vo2, '')} /></Tap>
            <Tap k="tests"><Stat label="Avg threshold" value={totals.at ?? '—'} sub="bpm (anaerobic)" colour="#EF9F27" /></Tap>
            <Tap k="attendance"><Stat label="Sessions a week" value={totals.perWeek ?? '—'} sub={totals.onTimetable != null ? `of ${totals.onTimetable} on timetable (avg)` : 'per athlete'} colour="#2F6BFF" delta={td(x => x.perWeek, '')} /></Tap>
            <Tap k="weight"><Stat label="Weigh-ins" value={totals.weighIns} sub={totals.avgLoss != null ? `avg ${totals.avgLoss}kg lost a session` : ''} colour="#1D9E75" delta={td(x => x.weighIns, '')} /></Tap>
            <Tap k="bouts"><Stat label="🥊 Bouts" value={totals.bouts} sub={`${totals.upcoming} coming up`} colour="#E24B4A" delta={td(x => x.bouts, '')} /></Tap>
            <Tap k="bouts"><Stat label="Team record" value={`${totals.wins}-${totals.losses}-${totals.draws}`} sub={`W-L-D · ${totals.inComp} in comp`} colour="#E24B4A" /></Tap>
            <Tap k="mtp"><Stat label="MTP avg" value={[totals.mtpB != null ? `🥊${totals.mtpB}` : null, totals.mtpK != null ? `🥋${totals.mtpK}` : null].filter(Boolean).join(' ') || '—'} sub="out of 10" colour="#3DC8FF" /></Tap>
          </div>
        )}
      </div>

      {/* 🏋 training numbers -- every area, tap for each athlete's numbers */}
      {!loading && rows.length > 0 && (
        <div className="card" style={{ padding: 12, marginBottom: 12, borderTop: '3px solid #E6B800' }}>
          <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: '#E6B800', marginBottom: 4 }}>TRAINING NUMBERS</div>
          <p style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 8px' }}>Entries logged by the team. Tap any box for every athlete's numbers.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
            {DETAIL_AREAS.map(([k, l, c]) => <Tap key={k} k={k}><Stat label={l} value={rows.reduce((a, m) => a + (m.detail?.areas[k]?.length || 0), 0)} colour={c} sub={k === 'lifts' ? (() => { const v = rows.reduce((a, m) => a + (m.detail?.S.liftVolume || 0), 0); return v ? `${v.toLocaleString('en-GB')} kg moved` : null })() : k === 'watt' ? (() => { const v = Math.max(0, ...rows.map(m => m.detail?.S.wattMax || 0)); return v ? `top ${v} W` : null })() : null} /></Tap>)}
          </div>
        </div>
      )}
      {deep && DEEP[deep] && (() => {
        const [title, cols] = DEEP[deep]
        const isArea = DETAIL_AREAS.some(a => a[0] === deep)
        const entriesOf = r => isArea ? (r.detail?.areas[deep] || []) : []
        const hasAny = r => { const v = cols[0][1](r); return isArea ? entriesOf(r).length > 0 : (v != null && v !== 0) }
        const list = [...rows].filter(r => !hideNone || hasAny(r)).sort((a, b) => { const x = cols[0][1](a), y = cols[0][1](b); return (typeof y === 'number' ? y : -1) - (typeof x === 'number' ? x : -1) })
        const latest = r => { const e = entriesOf(r)[0]; return e ? e.date : null }
        const fmtD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'
        // types (interval, lift, circuit colour, run distance …) across everyone
        const typeMap = {}
        if (isArea) rows.forEach(r => entriesOf(r).forEach(e => { (typeMap[e.label] ||= { label: e.label, n: 0, unit: e.unit, hi: e.hi, by: {} }); const T = typeMap[e.label]; T.n++; const A = (T.by[r.id] ||= { r, n: 0, best: null, last: null, pts: [] }); A.n++; if (e.val != null) { A.pts.push({ x: e.date, y: e.val }); if (A.best == null || (e.hi ? e.val > A.best : e.val < A.best)) A.best = e.val } if (!A.last || e.date > A.last) A.last = e.date }))
        const types = Object.values(typeMap).sort((a, b) => b.n - a.n)
        const gType = types.find(t => t.label === graphType) || types.find(t => Object.values(t.by).some(a => a.pts.length)) || null
        const stickyTd = { position: 'sticky', left: 0, background: '#14181C', zIndex: 1 }
        const nameBtn = r => <button type="button" onClick={() => setOpen(r)} style={{ background: 'none', border: 'none', color: '#F2F2F2', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline dotted', whiteSpace: 'nowrap' }}>{r.name}</button>
        // weekly team chart for the dates
        const weekly = !D ? [] : deep === 'attendance' ? weeklyBars(rows.flatMap(r => (D.att[r.id] || []).filter(a => a.present !== false && !['absent', 'excused'].includes(a.attendance_type)).map(a => a.session_date)), D.from, D.to)
          : deep === 'points' ? weeklyBars(rows.flatMap(r => (D.pts[r.id] || []).map(x => ({ date: String(x.awarded_at).slice(0, 10), v: x.points_awarded || 0 }))), D.from, D.to, x => x.v)
          : deep === 'f2f' ? weeklyBars(rows.flatMap(r => [...new Set((D.f2f[r.id] || []).map(x => x.session_date))]), D.from, D.to)
          : isArea ? weeklyBars(rows.flatMap(r => entriesOf(r).map(e => e.date)), D.from, D.to) : []
        const chip = on => ({ padding: '5px 11px', borderRadius: 14, border: `1px solid ${on ? '#F5C542' : '#3A4148'}`, background: on ? '#F5C54222' : 'transparent', color: on ? '#F5C542' : '#D8D8D8', fontWeight: 700, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' })
        return (
          <div id="kc-deep" className="card" style={{ padding: 12, marginBottom: 12, border: '1px solid #F5C54266' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: '#F5C542', flex: 1 }}>🔍 {title.toUpperCase()}</div>
              <button type="button" className="btn btn-sm" onClick={() => setDeep(null)}>Close</button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              <button type="button" style={chip(deepView === 'table')} onClick={() => setDeepView('table')}>📋 Table</button>
              {isArea && types.length > 0 && <button type="button" style={chip(deepView === 'types')} onClick={() => setDeepView('types')}>🗂 By type ({types.length})</button>}
              {weekly.length > 0 && <button type="button" style={chip(deepView === 'graph')} onClick={() => setDeepView('graph')}>📈 Graph</button>}
              <button type="button" style={chip(hideNone)} onClick={() => setHideNone(v => !v)}>{hideNone ? '✓ ' : ''}Hide athletes with none</button>
              <button type="button" style={chip(false)} onClick={() => {
                const r = presetRange(range)
                if (deepView === 'types' && isArea) downloadCsv(`${title} by type ${r.from} to ${r.to}`, ['Type', 'Athlete', 'Times', 'Best', 'Last'], types.flatMap(t => Object.values(t.by).map(a => [t.label, a.r.name, a.n, a.best != null ? fmtVal(a.best, t.unit) : '', a.last || ''])))
                else if (isArea) downloadCsv(`${title} every entry ${r.from} to ${r.to}`, ['Athlete', 'Date', 'Type', 'Detail', 'Value'], rows.flatMap(x => entriesOf(x).map(e => [x.name, e.date, e.label, e.detail, e.val != null ? fmtVal(e.val, e.unit) : ''])))
                else downloadCsv(`${title} ${r.from} to ${r.to}`, ['Athlete', ...cols.map(c => c[0])], list.map(x => [x.name, ...cols.map(([, get]) => get(x) ?? '')]))
              }}>⬇ Spreadsheet</button>
              {DEEP_DRILL[deep] && <button type="button" style={chip(false)} onClick={() => {
                const items = list.flatMap(x => { const [, its] = DRILL[DEEP_DRILL[deep]](x); return (its || []).map(it => ({ ...it, text: `${x.name} -- ${it.text}` })) }).sort((a, b) => String(b.d).localeCompare(String(a.d)))
                setDrill({ id: null, name: 'Team', title: `${title} -- every entry`, items })
              }}>📋 Every entry</button>}
            </div>

            {deepView === 'graph' && weekly.length > 0 && <>
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A', marginBottom: 4 }}>TEAM · EACH WEEK</div>
              <BarChart bars={weekly} colour="#F5C542" />
              {isArea && gType && <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '12px 0 6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A' }}>EACH ATHLETE ·</span>
                  <select value={gType.label} onChange={e => setGraphType(e.target.value)} style={{ fontSize: 13, maxWidth: '100%' }}>
                    {types.filter(t => Object.values(t.by).some(a => a.pts.length)).map(t => <option key={t.label} value={t.label}>{t.label}</option>)}
                  </select>
                </div>
                <LineChart unit={gType.unit} lowerIsBetter={gType.hi === false && (gType.unit === 'time' || gType.unit === 's')}
                  series={Object.values(gType.by).filter(a => a.pts.length && (!sel.length || sel.includes(a.r.id))).sort((a, b) => b.n - a.n).slice(0, 8).map(a => ({ name: a.r.name.split(' ')[0], points: a.pts }))} />
                <p style={{ fontSize: 11, color: '#9A9A9A', margin: '4px 0 0' }}>Shows up to 8 athletes (the ones ticked in the list, if any).</p>
              </>}
            </>}

            {deepView === 'types' && isArea && types.map(t => {
              const people = Object.values(t.by).sort((a, b) => (a.best == null) - (b.best == null) || (t.hi ? (b.best ?? 0) - (a.best ?? 0) : (a.best ?? 0) - (b.best ?? 0)) || b.n - a.n)
              const teamBest = people.find(a => a.best != null)
              return (
                <div key={t.label} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, borderBottom: '1px solid #2A3138', paddingBottom: 4 }}>
                    <b style={{ color: '#F5C542', flex: 1 }}>{t.label}</b>
                    <span style={{ fontSize: 12, color: '#9A9A9A' }}>{t.n} logged{teamBest ? ` · best ${fmtVal(teamBest.best, t.unit)} (${teamBest.r.name.split(' ')[0]})` : ''}</span>
                  </div>
                  {people.map(a => (
                    <div key={a.r.id} style={{ display: 'grid', gridTemplateColumns: '1fr 50px 90px 70px', gap: 6, fontSize: 13, padding: '4px 0', borderBottom: '1px solid #1F252B', alignItems: 'center' }}>
                      <span>{nameBtn(a.r)}</span>
                      <span style={{ textAlign: 'right' }}>{a.n}×</span>
                      <b style={{ textAlign: 'right', color: a === teamBest ? '#22B14C' : '#F2F2F2' }}>{a.best != null ? fmtVal(a.best, t.unit) : ''}</b>
                      <span style={{ textAlign: 'right', color: '#9A9A9A' }}>{fmtD(a.last)}</span>
                    </div>
                  ))}
                </div>
              )
            })}

            {deepView === 'table' && <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15 }}>
                <thead><tr><th style={{ ...stickyTd, textAlign: 'left', padding: 6, color: '#9A9A9A', fontSize: 13 }}>Athlete</th>{cols.map(([l]) => <th key={l} style={{ textAlign: 'right', padding: 6, color: '#9A9A9A', fontSize: 13, whiteSpace: 'nowrap' }}>{l}</th>)}{isArea && <th style={{ textAlign: 'right', padding: 6, color: '#9A9A9A', fontSize: 13, whiteSpace: 'nowrap' }}>Last</th>}</tr></thead>
                <tbody>{list.map(r => <tr key={r.id} style={{ borderTop: '1px solid #232A31' }}>
                  <td style={{ ...stickyTd, padding: 6 }}>{nameBtn(r)}</td>
                  {cols.map(([l, get, unit]) => { const v = get(r); return <td key={l} style={{ padding: 6, textAlign: typeof v === 'string' ? 'left' : 'right', color: v == null || v === 0 ? '#666' : '#F2F2F2', minWidth: typeof v === 'string' ? 170 : undefined, whiteSpace: typeof v === 'string' ? 'normal' : 'nowrap' }}>{TT_COLS.includes(l) || DRILL[l] ? <button type="button" title={DRILL[l] ? 'See the list' : 'Open their timetable'} onClick={() => { if (DRILL[l]) { const [title, items, extras] = DRILL[l](r); setDrill({ id: r.id, name: r.name, title, items: items || [], extras }) } else setTtEdit({ id: r.id, name: r.name }) }} style={{ all: 'unset', cursor: 'pointer', textDecoration: 'underline dotted', color: '#2F6BFF' }}>{v == null ? '—' : `${typeof v === 'number' ? v.toLocaleString('en-GB') : v}${unit && typeof v === 'number' ? (unit === '%' ? '%' : ` ${unit}`) : ''}`}</button> : <>{v == null ? '—' : `${typeof v === 'number' ? v.toLocaleString('en-GB') : v}${unit && typeof v === 'number' ? (unit === '%' ? '%' : ` ${unit}`) : ''}`}</>}</td> })}
                  {isArea && <td style={{ padding: 6, textAlign: 'right', color: '#9A9A9A', whiteSpace: 'nowrap' }}>{fmtD(latest(r))}</td>}
                </tr>)}</tbody>
              </table>
              {!list.length && <p style={{ color: '#9A9A9A', fontSize: 13 }}>Nobody has logged this in these dates.</p>}
            </div>}
          </div>
        )
      })()}

      {/* list / compare */}
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, flex: 1 }}>{view === 'compare' ? `COMPARE · ${picked.length}` : 'ATHLETES'}</div>
          {view === 'list' && sel.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setSel([])}>Clear</button>}
          <button type="button" className="btn btn-sm" onClick={() => {
            const r = presetRange(range)
            if (view === 'compare') downloadCsv(`Compare ${r.from} to ${r.to}`, ['Measure', ...picked.map(x => x.name)], CMP.map(([l, get, unit]) => [`${l}${unit ? ` (${unit})` : ''}`, ...picked.map(x => get(x) ?? '')]).filter(row => row.slice(1).some(v => v !== '')))
            else downloadCsv(`Athletes ${r.from} to ${r.to}`, [...COLS.map(c => c[1]), 'New PBs (which)'], sorted.map(x => [...COLS.map(([, , get]) => get(x) ?? ''), (x.pbs || []).map(p => `${p.label} ${fmtVal(p.val, p.unit)}`).join('; ')]))
          }}>⬇ Spreadsheet</button>
          {view === 'list' ? <button type="button" className="btn btn-primary btn-sm" disabled={sel.length < 2} onClick={() => setView('compare')}>⚖ Compare {sel.length ? `(${sel.length})` : ''}</button>
            : <button type="button" className="btn btn-sm" onClick={() => setView('list')}>← Back to list</button>}
        </div>
        {view === 'list' && <p style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 8px' }}>Tap a heading to sort · tick athletes to compare · tap a name for the full report.</p>}
        {view === 'list' ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15, minWidth: 900 }}>
              <thead><tr>
                <th style={{ width: 28 }} />
                {COLS.map(([k, l]) => <th key={k} onClick={() => setSort(s => [k, s[0] === k ? -s[1] : (k === 'name' ? 1 : -1)])} style={{ textAlign: k === 'name' ? 'left' : 'right', padding: '6px 6px', cursor: 'pointer', color: sort[0] === k ? '#F5C542' : '#9A9A9A', fontSize: 13, letterSpacing: 0.5, whiteSpace: 'nowrap', position: k === 'name' ? 'sticky' : undefined, left: k === 'name' ? 0 : undefined, background: '#14181C' }}>{l}{sort[0] === k ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</th>)}
              </tr></thead>
              <tbody>{sorted.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid #232A31', background: sel.includes(r.id) ? '#F5C54210' : undefined }}>
                  <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                  {COLS.map(([k, , get, fmt]) => k === 'name'
                    ? <td key={k} style={{ padding: '6px', position: 'sticky', left: 0, background: '#14181C', whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen(r)} style={{ background: 'none', border: 'none', color: '#F2F2F2', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline dotted' }}>{r.name}</button></td>
                    : <td key={k} style={{ padding: '6px', textAlign: 'right', whiteSpace: 'nowrap', color: get(r) == null || get(r) === 0 ? '#666' : '#F2F2F2' }}>{DRILL[k] && get(r) ? <button type="button" title="See the list" onClick={() => { const [title, items, extras] = DRILL[k](r); setDrill({ id: r.id, name: r.name, title, items: items || [], extras }) }} style={{ all: 'unset', cursor: 'pointer', textDecoration: 'underline dotted', color: '#2F6BFF' }}>{fmt ? fmt(get(r)) : get(r)}</button> : fmt ? fmt(get(r)) : (get(r) ?? '—')}{showDelta && prevById[r.id] && !['name', 'wt', 'pbs'].includes(k) && typeof get(r) === 'number' ? <div><Delta now={get(r)} prev={get(prevById[r.id]) ?? 0} unit={k === 'att' || k === 'pdp' || k === 'hrr' ? '%' : ''} size={10} /></div> : null}</td>)}
                </tr>
              ))}</tbody>
            </table>
            {!loading && !sorted.length && <p style={{ color: '#9A9A9A' }}>No athletes in this group.</p>}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 15 }}>
              <thead><tr><th style={{ textAlign: 'left', padding: 6, position: 'sticky', left: 0, background: '#14181C' }} />{picked.map(r => <th key={r.id} style={{ padding: 6, textAlign: 'right', whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen(r)} style={{ background: 'none', border: 'none', color: '#F5C542', fontWeight: 800, cursor: 'pointer', padding: 0 }}>{r.name.split(' ')[0]}</button></th>)}</tr></thead>
              <tbody>{[...CMP, ...[...new Set(picked.flatMap(r => Object.keys(r.detail?.S.liftBest || {})))].map(t => [`${t} best`, m => m.detail?.S.liftBest?.[t] ?? null, 'kg'])].map(([l, get, unit, higher = true]) => {
                const vals = picked.map(r => get(r)), nums = vals.filter(v => v != null && !isNaN(v))
                const best = higher == null || nums.length < 2 ? null : (higher ? Math.max(...nums) : Math.min(...nums))
                if (!nums.length) return null
                return <tr key={l} style={{ borderTop: '1px solid #232A31' }}>
                  <td style={{ padding: 6, color: '#9A9A9A', whiteSpace: 'nowrap', position: 'sticky', left: 0, background: '#14181C' }}>{l}</td>
                  {vals.map((v, i) => <td key={i} style={{ padding: 6, textAlign: 'right', fontWeight: v === best ? 800 : 500, color: v === best ? '#22B14C' : v == null ? '#666' : '#F2F2F2', whiteSpace: 'nowrap' }}>{v == null ? '—' : `${v}${unit && unit !== '%' && unit !== '/10' ? ' ' : ''}${unit || ''}`}</td>)}
                </tr>
              })}</tbody>
            </table>
            <p style={{ fontSize: 11, color: '#9A9A9A', marginTop: 6 }}>Green = best of the group.</p>
          </div>
        )}
      </div>
      {open && <AthleteReport studentId={open.id} studentName={open.name} mode="coach" onClose={() => setOpen(null)} />}
    </div>
  )
}
export { ReportBody, REPORT_SECTIONS }
