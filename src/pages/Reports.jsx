import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { loadReportData, athleteMetrics, teamTotals, presetRange, REPORT_SECTIONS } from '../lib/reportData.js'
import AthleteReport, { RANGES, Stat, ReportBody } from '../components/shared/AthleteReport.jsx'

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
]
// compare rows (label, value, higher is better?)
const CMP = [
  ['Attendance', m => m.attendance.pct, '%'], ['Sessions', m => m.attendance.sessions], ['Sessions a week', m => m.attendance.perWeek],
  ['F2F days logged', m => m.f2f.days], ['Physical days', m => m.f2f.secDays.physical], ['Technical days', m => m.f2f.secDays.technique], ['Tactical days', m => m.f2f.secDays.tactical], ['Mentality days', m => m.f2f.secDays.mentality], ['Foundation days', m => m.f2f.secDays.wellbeing],
  ['Points', m => m.points.total], ['PDP focus days', m => m.pdp.pct, '%'], ['Test results', m => m.testsDone],
  ['Grip PB', m => m.key.grip, 'kg'], ['Bleep PB', m => m.key.bleep], ['Vertical jump PB', m => m.key.vjump, 'cm'], ['Best HRR', m => m.key.hrr, '%'],
  ['HR sessions', m => m.heart.sessions], ['Avg HR', m => m.heart.avgHr, 'bpm', false], ['Lab tests', m => m.lab.count],
  ['Sleep', m => m.wear.sleepH, 'h'], ['HRV', m => m.wear.hrv, 'ms'], ['Resting HR', m => m.wear.rhr, 'bpm', false],
  ['Weight', m => m.weight.latest, 'kg', null], ['Weight change', m => m.weight.change, 'kg', null], ['Boxing MTP', m => m.mtp.boxing?.avg, '/10'], ['Kickboxing MTP', m => m.mtp.kickboxing?.avg, '/10'],
]
const H1 = ({ children }) => <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 30, letterSpacing: 0.5, lineHeight: 1 }}>{children}</div>
const chipS = on => ({ padding: '6px 12px', borderRadius: 16, border: `1px solid ${on ? '#F5C542' : '#3A4148'}`, background: on ? '#F5C54222' : 'transparent', color: on ? '#F5C542' : '#D8D8D8', fontWeight: 700, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' })

export default function Reports() {
  const [students, setStudents] = useState([])
  const [active, setActive] = useState(null)
  const [group, setGroup] = useState('incomp_app')
  const [range, setRange] = useState('month')
  const [D, setD] = useState(null), [loading, setLoading] = useState(true)
  const [sort, setSort] = useState(['att', -1])
  const [sel, setSel] = useState([])
  const [view, setView] = useState('list')   // list | compare
  const [open, setOpen] = useState(null)      // athlete report open
  useEffect(() => {
    supabase.from('students').select('id, is_kr, is_pts, discipline, discipline_codes, in_comp, app_access, archived_at, league_hidden, members(first_name, last_name, status)').is('archived_at', null)
      .then(({ data }) => setStudents((data || []).filter(s => s.members?.status !== 'stopped' && (s.is_kr || s.is_pts || s.discipline === 'KRBA' || /KRBA/.test(s.discipline_codes || '') || s.app_access))))
    const since = new Date(Date.now() - 30 * 864e5).toISOString().split('T')[0]
    supabase.from('fit2fight_sessions').select('student_id').gte('session_date', since).then(({ data }) => setActive(new Set((data || []).map(r => r.student_id))))
  }, [])
  const team = useMemo(() => students.filter(s => {
    const app = !active || active.has(s.id), krba = s.discipline === 'KRBA' || /KRBA/.test(s.discipline_codes || '')
    return group === 'all' ? true : group === 'incomp' ? s.in_comp : group === 'app' ? app : group === 'kr' ? s.is_kr : group === 'krba' ? krba : (s.in_comp && app)
  }), [students, active, group])
  const ids = useMemo(() => team.map(s => s.id), [team])
  useEffect(() => {
    if (!ids.length) { setD(null); setLoading(false); return }
    let live = true; setLoading(true)
    loadReportData(ids, presetRange(range)).then(d => { if (live) { setD(d); setLoading(false) } })
    return () => { live = false }
  }, [ids.join(','), range]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  const rows = useMemo(() => D ? team.map(s => ({ ...athleteMetrics(s.id, D), name: name(s) })) : [], [D, team])
  const totals = useMemo(() => teamTotals(rows), [rows])
  const sorted = useMemo(() => {
    const col = COLS.find(c => c[0] === sort[0]) || COLS[0]
    return [...rows].sort((a, b) => { const x = col[2](a), y = col[2](b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort[1] })
  }, [rows, sort])
  const toggle = id => setSel(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id])
  const picked = rows.filter(r => sel.includes(r.id))

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '8px 4px 60px', color: '#F2F2F2' }}>
      <div style={{ textAlign: 'center', margin: '10px 0 14px' }}><H1>📊 REPORTS</H1><div style={{ fontSize: 13, color: '#9A9A9A', marginTop: 4 }}>Everything collected, for the team and each athlete</div></div>

      <div className="card" style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6 }}>{GROUPS.map(([k, l]) => <button key={k} type="button" style={chipS(group === k)} onClick={() => { setGroup(k); setSel([]) }}>{l}</button>)}</div>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingTop: 4 }}>{RANGES.map(([k, l]) => <button key={k} type="button" style={chipS(range === k)} onClick={() => setRange(k)}>{l}</button>)}</div>
      </div>

      {/* team overview */}
      <div className="card" style={{ padding: 12, marginBottom: 12, borderTop: '3px solid #F5C542' }}>
        <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: '#F5C542', marginBottom: 8 }}>TEAM OVERVIEW <span style={{ fontSize: 14, color: '#9A9A9A', fontStyle: 'normal', fontWeight: 600 }}>· {totals.athletes} athletes</span></div>
        {loading ? <p style={{ color: '#9A9A9A' }}>Loading…</p> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
            <Stat label="Attendance" value={totals.attendancePct != null ? `${totals.attendancePct}%` : '—'} sub={`${totals.sessions} of ${totals.due} timetabled`} colour="#2F6BFF" />
            <Stat label="Fit II Fight" value={totals.f2fPct != null ? `${totals.f2fPct}%` : '—'} sub={`${totals.f2fDays} days logged`} colour="#E24B4A" />
            <Stat label="PDP focus" value={totals.pdpPct != null ? `${totals.pdpPct}%` : '—'} sub="of days" colour="#E6B800" />
            <Stat label="Points" value={totals.points.toLocaleString('en-GB')} colour="#F5C542" />
            <Stat label="Test results" value={totals.tests} colour="#EF9F27" />
            <Stat label="Avg best HRR" value={totals.hrr != null ? `${totals.hrr}%` : '—'} colour="#FF4D6D" />
            <Stat label="HR sessions" value={totals.hrSessions} colour="#FF4D6D" />
            <Stat label="Lab tests" value={totals.labTests} colour="#3DC8FF" />
            <Stat label="Avg sleep" value={totals.sleepH != null ? `${totals.sleepH} h` : '—'} colour="#C93BFF" />
            <Stat label="Avg HRV" value={totals.hrv ?? '—'} sub="ms" colour="#C93BFF" />
          </div>
        )}
      </div>

      {/* list / compare */}
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, flex: 1 }}>{view === 'compare' ? `COMPARE · ${picked.length}` : 'ATHLETES'}</div>
          {view === 'list' && sel.length > 0 && <button type="button" className="btn btn-sm" onClick={() => setSel([])}>Clear</button>}
          {view === 'list' ? <button type="button" className="btn btn-primary btn-sm" disabled={sel.length < 2} onClick={() => setView('compare')}>⚖ Compare {sel.length ? `(${sel.length})` : ''}</button>
            : <button type="button" className="btn btn-sm" onClick={() => setView('list')}>← Back to list</button>}
        </div>
        {view === 'list' && <p style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 8px' }}>Tap a heading to sort · tick athletes to compare · tap a name for the full report.</p>}
        {view === 'list' ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13, minWidth: 900 }}>
              <thead><tr>
                <th style={{ width: 28 }} />
                {COLS.map(([k, l]) => <th key={k} onClick={() => setSort(s => [k, s[0] === k ? -s[1] : (k === 'name' ? 1 : -1)])} style={{ textAlign: k === 'name' ? 'left' : 'right', padding: '6px 6px', cursor: 'pointer', color: sort[0] === k ? '#F5C542' : '#9A9A9A', fontSize: 11, letterSpacing: 0.5, whiteSpace: 'nowrap', position: k === 'name' ? 'sticky' : undefined, left: k === 'name' ? 0 : undefined, background: '#14181C' }}>{l}{sort[0] === k ? (sort[1] > 0 ? ' ▲' : ' ▼') : ''}</th>)}
              </tr></thead>
              <tbody>{sorted.map(r => (
                <tr key={r.id} style={{ borderTop: '1px solid #232A31', background: sel.includes(r.id) ? '#F5C54210' : undefined }}>
                  <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                  {COLS.map(([k, , get, fmt]) => k === 'name'
                    ? <td key={k} style={{ padding: '6px', position: 'sticky', left: 0, background: '#14181C', whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen(r)} style={{ background: 'none', border: 'none', color: '#F2F2F2', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline dotted' }}>{r.name}</button></td>
                    : <td key={k} style={{ padding: '6px', textAlign: 'right', whiteSpace: 'nowrap', color: get(r) == null || get(r) === 0 ? '#666' : '#F2F2F2' }}>{fmt ? fmt(get(r)) : (get(r) ?? '—')}</td>)}
                </tr>
              ))}</tbody>
            </table>
            {!loading && !sorted.length && <p style={{ color: '#9A9A9A' }}>No athletes in this group.</p>}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
              <thead><tr><th style={{ textAlign: 'left', padding: 6, position: 'sticky', left: 0, background: '#14181C' }} />{picked.map(r => <th key={r.id} style={{ padding: 6, textAlign: 'right', whiteSpace: 'nowrap' }}><button type="button" onClick={() => setOpen(r)} style={{ background: 'none', border: 'none', color: '#F5C542', fontWeight: 800, cursor: 'pointer', padding: 0 }}>{r.name.split(' ')[0]}</button></th>)}</tr></thead>
              <tbody>{CMP.map(([l, get, unit, higher = true]) => {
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
