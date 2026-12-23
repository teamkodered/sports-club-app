import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'
import { REPORT_SECTIONS, loadReportData, athleteMetrics, presetRange, DETAIL_AREAS, previousRange } from '../../lib/reportData.js'
import { TEST_CATEGORIES, lowerIsBetter } from '../../lib/testResults.js'
import LabResults from './LabResults.jsx'
import { LineChart, fmtVal } from './MiniCharts.jsx'

// 📊 One athlete's full report. Coach: every section, each with 👁 / 🔒 to choose what the athlete can see
// (all coach-only to start). Athlete: only the sections the coach has shared.
export const RANGES = [['month', 'This month'], ['last', 'Last month'], ['3m', '3 months'], ['year', 'This year'], ['12m', '12 months']]
const H = ({ children, colour }) => <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 20, letterSpacing: 0.5, color: colour, textTransform: 'uppercase', lineHeight: 1.1 }}>{children}</div>
// ▲▼ change on the period before (green = better)
export function Delta({ now, prev, unit = '', hi = true, size = 11 }) {
  if (now == null || prev == null || isNaN(now) || isNaN(prev)) return null
  const d = Math.round((now - prev) * 10) / 10
  if (!d) return <span style={{ fontSize: size, color: '#9A9A9A', fontWeight: 700, whiteSpace: 'nowrap' }}>= same</span>
  const good = hi ? d > 0 : d < 0
  return <span title={`Before: ${prev}${unit}`} style={{ fontSize: size, color: good ? '#22B14C' : '#FF6B6B', fontWeight: 800, whiteSpace: 'nowrap' }}>{d > 0 ? '▲' : '▼'} {Math.abs(d).toLocaleString('en-GB')}{unit}</span>
}
export const Stat = ({ label, value, sub, colour = '#F2F2F2', delta }) => (
  <div style={{ background: '#0F1317', border: '1px solid #2A3138', borderRadius: 10, padding: '8px 10px', minWidth: 0 }}>
    <div style={{ fontSize: 10, letterSpacing: 1, color: '#9A9A9A', textTransform: 'uppercase', fontWeight: 700 }}>{label}</div>
    <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 20, fontWeight: 800, color: colour, lineHeight: 1.2 }}>{value ?? '—'} {delta && <span style={{ fontFamily: 'var(--font-sans, sans-serif)' }}>{delta}</span>}</div>
    {sub && <div style={{ fontSize: 11, color: '#9A9A9A' }}>{sub}</div>}
  </div>
)
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }
const fmtD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }) : ''

export function ReportBody({ m, prev = null, mode = 'coach', share = {}, onShare, studentId, studentName, inclHol = false, setInclHol = null }) {
  const dl = (get, unit = '', hi = true) => prev ? <Delta now={get(m)} prev={get(prev)} unit={unit} hi={hi} /> : null
  const [openTests, setOpenTests] = useState(false)
  const [openArea, setOpenArea] = useState(null)   // 📒 an area opened for every entry
  const [areaType, setAreaType] = useState(null)   // a type inside it (interval, lift, run distance…) for the graph
  if (!m) return null
  const show = k => mode === 'coach' || share[k]
  const visible = REPORT_SECTIONS.filter(([k]) => show(k))
  if (!visible.length) return <p style={{ color: '#9A9A9A', fontSize: 14, textAlign: 'center', padding: 20 }}>Your coach hasn't shared your report yet.</p>
  const Section = ({ k, children }) => {
    const [, label, colour] = REPORT_SECTIONS.find(s => s[0] === k)
    if (!show(k)) return null
    return (
      <div style={{ background: '#14181C', border: `1px solid ${colour}55`, borderTop: `3px solid ${colour}`, borderRadius: 12, padding: 12, marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <div style={{ flex: 1 }}><H colour={colour}>{label}</H></div>
          {mode === 'coach' && onShare && (
            <button type="button" onClick={() => onShare(k, !share[k])} title={share[k] ? 'The athlete can see this -- tap to make it coach only' : 'Coach only -- tap to let the athlete see it'}
              style={{ border: `1px solid ${share[k] ? '#22B14C' : '#3A4148'}`, background: share[k] ? '#22B14C22' : 'transparent', color: share[k] ? '#22B14C' : '#9A9A9A', borderRadius: 14, padding: '3px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
              {share[k] ? '👁 Athlete sees' : '🔒 Coach only'}
            </button>
          )}
        </div>
        {children}
      </div>
    )
  }
  const A = m.attendance, F = m.f2f, P = m.pdp
  const catTests = TEST_CATEGORIES.map(c => ({ c, tests: c.tests.map(t => m.tests[t.name]).filter(Boolean) })).filter(x => x.tests.length)
  return (
    <>
      <Section k="attendance">
        {setInclHol && <button type="button" className="kc-noprint" aria-pressed={inclHol} onClick={() => setInclHol(v => !v)}
          style={{ marginBottom: 8, padding: '6px 12px', borderRadius: 14, border: `1px solid ${inclHol ? '#2F6BFF' : '#3A4148'}`, background: inclHol ? '#2F6BFF1A' : 'transparent', color: inclHol ? '#2F6BFF' : 'inherit', fontSize: 13, cursor: 'pointer' }}>
          🏖 {inclHol ? 'Holidays counted (true number)' : 'Holidays left out'} ⇄
        </button>}
        <div style={grid}>
          <Stat label="Attendance" value={A.pct != null ? `${A.pct}%` : '—'} sub={A.due ? `${A.done} of ${A.due} sessions${A.linked ? ' · 🔗 linked count once' : ''}` : 'No timetable set'} colour="#2F6BFF" delta={dl(x => x.attendance.pct, '%')} />
          <Stat label="Sessions" value={A.sessions} sub={`${A.perWeek} a week${A.duePerWeek ? ` of ${A.duePerWeek} timetabled` : ''}${A.onTimetable ? ` · ${A.onTimetable} on timetable` : ''}`} delta={dl(x => x.attendance.sessions)} />
          <Stat label="Days in" value={A.days} />
          <Stat label="🏖 On holiday" value={A.holidayAttended || 0} sub={`${A.holidaySessions || 0} holiday session${A.holidaySessions === 1 ? '' : 's'} · ${inclHol ? 'counted' : 'left out'}`} />
        </div>
      </Section>
      <Section k="f2f">
        <div style={grid}>
          <Stat label="Days logged" value={F.days} sub={`${F.pct}% of days`} colour="#E24B4A" delta={dl(x => x.f2f.days)} />
          {Object.entries(F.secDays).map(([k, n]) => <Stat key={k} label={F.secLabel[k]} value={n} sub="days" />)}
        </div>
      </Section>
      <Section k="points">
        <div style={grid}><Stat label="Points" value={m.points.total} colour="#F5C542" delta={dl(x => x.points.total)} /></div>
        {m.points.byReason.length > 0 && <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {m.points.byReason.slice(0, 8).map(([r, n]) => <div key={r} style={{ display: 'flex', fontSize: 13 }}><span style={{ flex: 1, color: '#D8D8D8' }}>{r}</span><b style={{ color: '#F5C542' }}>{n}</b></div>)}
        </div>}
      </Section>
      <Section k="pdp">
        <div style={grid}>
          <Stat label="Focus days" value={P.lines ? `${P.pct}%` : '—'} sub={P.lines ? `${P.focusDays} of ${P.days} days` : 'No PDP yet'} colour="#E6B800" delta={P.lines ? dl(x => x.pdp.pct, '%') : null} />
          <Stat label="Actions ticked" value={P.ticks} />
          <Stat label="PDP lines" value={P.lines} />
        </div>
        {P.focusNow.length > 0 && <p style={{ fontSize: 13, color: '#D8D8D8', margin: '8px 0 0' }}>🎯 Focus now: <b style={{ color: '#F5C542' }}>{P.focusNow.join(' · ')}</b></p>}
      </Section>
      <Section k="tests">
        {m.pbs?.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {m.pbs.map((p, i) => <span key={i} title={`Before: ${fmtVal(p.prev, p.unit)}`} style={{ fontSize: 12, fontWeight: 800, padding: '4px 10px', borderRadius: 14, background: '#F5C54222', border: '1px solid #F5C542', color: '#F5C542' }}>🏅 NEW PB · {p.label} {fmtVal(p.val, p.unit)}</span>)}
        </div>}
        <div style={grid}>
          <Stat label="Results logged" value={m.testsDone} colour="#EF9F27" delta={dl(x => x.testsDone)} />
          <Stat label="Grip PB" value={m.key.grip != null ? `${m.key.grip} kg` : '—'} />
          <Stat label="Bleep PB" value={m.key.bleep ?? '—'} />
          <Stat label="Vertical jump PB" value={m.key.vjump != null ? `${m.key.vjump} cm` : '—'} />
        </div>
        {catTests.length > 0 && <button type="button" onClick={() => setOpenTests(v => !v)} style={{ marginTop: 8, background: 'none', border: 'none', color: '#EF9F27', fontWeight: 700, cursor: 'pointer', padding: 0 }}>{openTests ? '▲ Hide every test' : `▼ Every test (${Object.keys(m.tests).length})`}</button>}
        {openTests && catTests.map(({ c, tests }) => (
          <div key={c.key} style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A' }}>{c.label.toUpperCase()}</div>
            {tests.map(T => (
              <div key={T.name} style={{ display: 'flex', gap: 8, fontSize: 13, padding: '3px 0', borderBottom: '1px solid #1F252B' }}>
                <span style={{ flex: 1, color: '#D8D8D8' }}>{T.name}</span>
                <span style={{ color: '#9A9A9A' }}>{T.latest ? `${T.latest.v} (${fmtD(T.latest.d)})` : '—'}</span>
                <b style={{ color: '#EF9F27', minWidth: 70, textAlign: 'right' }}>PB {T.pb}{T.unit ? ` ${T.unit}` : ''}{lowerIsBetter(T.name) ? ' ↓' : ''}</b>
              </div>
            ))}
          </div>
        ))}
      </Section>
      <Section k="heart">
        <div style={grid}>
          <Stat label="HR sessions" value={m.heart.sessions} sub={m.heart.minutes ? `${m.heart.minutes} min` : null} colour="#FF4D6D" delta={dl(x => x.heart.sessions)} />
          <Stat label="Avg HR" value={m.heart.avgHr ? `${m.heart.avgHr}` : '—'} sub="bpm" />
          <Stat label="Max HR" value={m.heart.maxHr || '—'} sub="bpm" />
          <Stat label="Best HRR" value={m.key.hrr != null ? `${m.key.hrr}%` : '—'} sub="drop in 1 min" />
        </div>
        {m.heart.hrr.filter(T => T.latest).length > 0 && <div style={{ marginTop: 8 }}>
          {m.heart.hrr.filter(T => T.latest).map(T => <div key={T.name} style={{ display: 'flex', fontSize: 13, padding: '2px 0' }}><span style={{ flex: 1, color: '#D8D8D8' }}>{T.name}</span><b style={{ color: '#FF4D6D' }}>{T.latest.v}{T.unit === '%' ? '%' : ` ${T.unit}`}</b></div>)}
        </div>}
      </Section>
      <Section k="lab">
        {mode === 'coach' && m.lab.uploadsNew > 0 && <p style={{ fontSize: 13, color: '#3DC8FF', margin: '0 0 8px' }}>📎 {m.lab.uploadsNew} new upload{m.lab.uploadsNew === 1 ? '' : 's'} from the athlete to read in (below).</p>}
        {m.lab.tests.length === 0 ? <p style={{ fontSize: 13, color: '#9A9A9A', margin: 0 }}>No lab results yet.</p> : m.lab.tests.map(t => (
          <div key={t.test} style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#3DC8FF' }}>{t.test} <span style={{ color: '#9A9A9A', fontWeight: 400 }}>· {t.provider || ''} {fmtD(t.date)}</span></div>
            {t.rows.slice(0, 12).map(r => <div key={r.metric + (r.side || '')} style={{ display: 'flex', fontSize: 12, padding: '1px 0' }}><span style={{ flex: 1, color: '#D8D8D8' }}>{r.metric}{r.side ? ` (${r.side})` : ''}</span><b>{r.value} {r.unit || ''}</b></div>)}
            {t.rows.length > 12 && <div style={{ fontSize: 11, color: '#9A9A9A' }}>+{t.rows.length - 12} more</div>}
          </div>
        ))}
        {mode === 'coach' && studentId && <div style={{ marginTop: 8 }}><LabResults studentId={studentId} studentName={studentName} canEdit /></div>}
      </Section>
      <Section k="wear">
        <div style={grid}>
          <Stat label="Sleep" value={m.wear.sleepH != null ? `${m.wear.sleepH} h` : '—'} sub="average" colour="#C93BFF" delta={dl(x => x.wear.sleepH, 'h')} />
          <Stat label="HRV" value={m.wear.hrv ?? '—'} sub="ms avg" delta={dl(x => x.wear.hrv)} />
          <Stat label="Resting HR" value={m.wear.rhr ?? '—'} sub="bpm avg" />
          <Stat label="Recovery" value={m.wear.recovery != null ? `${m.wear.recovery}%` : '—'} />
          <Stat label="Steps" value={m.wear.steps ? m.wear.steps.toLocaleString('en-GB') : '—'} sub="a day" />
        </div>
      </Section>
      <Section k="bouts">
        <div style={grid}>
          <Stat label="Record" value={m.bouts?.record || '—'} sub="W-L-D" colour="#E24B4A" />
          <Stat label="Bouts" value={m.bouts?.inRange ?? 0} sub="in these dates" delta={dl(x => x.bouts?.inRange)} />
          <Stat label="Coming up" value={m.bouts?.upcoming ?? 0} sub={m.bouts?.next || ''} />
          <Stat label="VO2 max" value={m.key.vo2 ?? '—'} />
          <Stat label="Anaerobic threshold" value={m.key.at != null ? `${m.key.at} bpm` : '—'} />
        </div>
      </Section>
      <Section k="weight">
        <div style={grid}>
          <Stat label="Latest" value={m.weight.latest != null ? `${m.weight.latest} kg` : '—'} colour="#C0C4CC" />
          <Stat label="Change" value={m.weight.change != null ? `${m.weight.change > 0 ? '+' : ''}${m.weight.change} kg` : '—'} sub="in these dates" />
          <Stat label="Weigh-ins" value={m.weight.weighIns} />
          <Stat label="Avg lost in a session" value={m.weight.avgLoss != null ? `${m.weight.avgLoss} kg` : '—'} />
        </div>
      </Section>
      <Section k="detail">
        <p style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 8px' }}>Tap an area to see every entry and its numbers.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 6 }}>
          {DETAIL_AREAS.map(([k, l, c]) => { const n = m.detail?.areas[k]?.length || 0; return (
            <button key={k} type="button" onClick={() => { setOpenArea(openArea === k ? null : k); setAreaType(null) }} disabled={!n}
              style={{ textAlign: 'left', padding: '8px 10px', borderRadius: 10, border: `1px solid ${openArea === k ? c : '#2A3138'}`, background: openArea === k ? c + '22' : '#0F1317', color: n ? '#F2F2F2' : '#555', cursor: n ? 'pointer' : 'default' }}>
              <div style={{ fontSize: 10, letterSpacing: 1, fontWeight: 800, color: n ? c : '#555', textTransform: 'uppercase' }}>{l}</div>
              <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 18, fontWeight: 800 }}>{n} <span style={{ fontSize: 11, fontFamily: 'inherit', color: '#9A9A9A' }}>{openArea === k ? '▲' : '▼'}</span></div>
            </button>
          ) })}
        </div>
        {openArea && (() => {
          const S = m.detail.S, rows = m.detail.areas[openArea] || []
          const sum = openArea === 'lifts' ? Object.entries(S.liftBest).map(([t, w]) => `${t} best ${w} kg`).concat(S.liftVolume ? [`volume ${S.liftVolume.toLocaleString('en-GB')} kg`] : [])
            : openArea === 'watt' ? [S.wattMax != null ? `max ${S.wattMax} W` : null, S.wattDist ? `${S.wattDist} km` : null].filter(Boolean)
            : openArea === 'running' ? Object.entries(S.runBest).map(([k, v]) => `${k} best ${v}`)
            : openArea === 'bodyweight' ? (S.bwReps ? [`${S.bwReps} reps`] : [])
            : openArea === 'foundation' ? [S.sleepAvg != null ? `sleep ${S.sleepAvg} h avg` : null, S.hydrationAvg != null ? `water ${S.hydrationAvg} L avg` : null, ...Object.entries(S.found).map(([k, n]) => `${k} ×${n}`)].filter(Boolean)
            : openArea === 'mentality' ? Object.entries(S.ment).map(([k, n]) => `${k} ×${n}`)
            : openArea === 'technique' ? Object.entries(S.techCats).map(([k, n]) => `${k} ×${n}`)
            : openArea === 'tactical' ? Object.entries(S.tacCats).map(([k, n]) => `${k} ×${n}`) : []
          // by type: count, best and a graph of each type over time
          const tmap = {}; rows.forEach(r => { const T = (tmap[r.label] ||= { label: r.label, n: 0, unit: r.unit, hi: r.hi, best: null, last: null, pts: [] }); T.n++; if (!T.last || r.date > T.last) T.last = r.date; if (r.val != null) { T.pts.push({ x: r.date, y: r.val }); if (T.best == null || (r.hi ? r.val > T.best : r.val < T.best)) T.best = r.val } })
          const types = Object.values(tmap).sort((a, b) => b.n - a.n)
          const gT = types.find(t => t.label === areaType) || types.find(t => t.pts.length > 1) || null
          return (
            <div style={{ marginTop: 10 }}>
              {types.length > 1 && <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A', marginBottom: 4 }}>BY TYPE · TAP FOR ITS GRAPH</div>
                {types.map(t => (
                  <button key={t.label} type="button" onClick={() => setAreaType(t.label)} disabled={!t.pts.length}
                    style={{ display: 'grid', gridTemplateColumns: '1fr 44px 80px 64px', gap: 6, width: '100%', textAlign: 'left', fontSize: 13, padding: '5px 6px', border: 'none', borderBottom: '1px solid #1F252B', background: gT?.label === t.label ? '#F5C54214' : 'transparent', color: '#F2F2F2', cursor: t.pts.length ? 'pointer' : 'default', borderRadius: 4 }}>
                    <span style={{ fontWeight: 700 }}>{t.label}</span><span style={{ textAlign: 'right' }}>{t.n}×</span>
                    <b style={{ textAlign: 'right', color: '#F5C542' }}>{t.best != null ? fmtVal(t.best, t.unit) : ''}</b><span style={{ textAlign: 'right', color: '#9A9A9A' }}>{fmtD(t.last)}</span>
                  </button>
                ))}
              </div>}
              {gT && gT.pts.length > 0 && <div style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#F5C542', marginBottom: 2 }}>📈 {gT.label}</div>
                <LineChart unit={gT.unit} lowerIsBetter={gT.hi === false && (gT.unit === 'time' || gT.unit === 's')} series={[{ name: gT.label, points: gT.pts }]} height={170} />
              </div>}
              {sum.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>{sum.map(x => <span key={x} style={{ fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 12, background: '#F5C54218', color: '#F5C542' }}>{x}</span>)}</div>}
              {rows.map((r, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '64px 1fr', gap: 8, fontSize: 13, padding: '5px 0', borderBottom: '1px solid #1F252B' }}>
                  <span style={{ color: '#9A9A9A' }}>{fmtD(r.date)}</span>
                  <span><b style={{ color: '#F2F2F2' }}>{r.label}</b>{r.detail ? <span style={{ color: '#BDBDBD' }}> — {r.detail}</span> : null}</span>
                </div>
              ))}
            </div>
          )
        })()}
      </Section>
      <Section k="mtp">
        <div style={grid}>
          <Stat label="Boxing MTP" value={m.mtp.boxing ? `${m.mtp.boxing.avg}/10` : '—'} sub={m.mtp.boxing ? fmtD(m.mtp.boxing.date) : null} colour="#22B14C" />
          <Stat label="Kickboxing MTP" value={m.mtp.kickboxing ? `${m.mtp.kickboxing.avg}/10` : '—'} sub={m.mtp.kickboxing ? fmtD(m.mtp.kickboxing.date) : null} colour="#22B14C" />
        </div>
      </Section>
    </>
  )
}

// full-screen report for one athlete (opened from a profile, the list, or the athlete app)
export default function AthleteReport({ studentId, studentName, mode = 'coach', onClose }) {
  const [range, setRange] = useState('3m')
  const [Dn, setDn] = useState(null), [Dp, setDp] = useState(null), [share, setShare] = useState({}), [loading, setLoading] = useState(true)
  const [inclHol, setInclHol] = useState(false)   // 🏖 count holiday sessions as due too ('true number')
  useEffect(() => {
    let live = true; setLoading(true); setDp(null)
    const r = presetRange(range)
    loadReportData([studentId], r).then(D => { if (!live) return; setDn(D); setShare(athleteMetrics(studentId, D)?.share || {}); setLoading(false) })
    loadReportData([studentId], previousRange(r)).then(D => { if (live) setDp(D) })
    return () => { live = false }
  }, [studentId, range])
  const m = useMemo(() => Dn ? athleteMetrics(studentId, { ...Dn, includeHolidays: inclHol }) : null, [Dn, inclHol, studentId])
  const prev = useMemo(() => Dp ? athleteMetrics(studentId, { ...Dp, includeHolidays: inclHol }) : null, [Dp, inclHol, studentId])
  // 🖨 save as PDF: the browser's print, showing only this report
  function printIt() { document.body.classList.add('kc-printing'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('kc-printing'), 500) }, 50) }
  async function setShared(k, on) {
    const next = { ...share, [k]: on }; setShare(next)
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: studentId, report_share: next }, { onConflict: 'student_id' })
    if (error) { setShare(share); alert('Could not save: ' + error.message) }
  }
  return createPortal(
    <div role="dialog" aria-modal="true" className="kc-print-root" style={{ position: 'fixed', inset: 0, zIndex: 1500, background: '#0A0D10', color: '#F2F2F2', overflowY: 'auto' }}>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 14px 40px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 28, lineHeight: 1 }}>📊 {mode === 'coach' ? 'REPORT' : 'MY REPORT'}</div>
            <div style={{ fontSize: 14, color: '#9A9A9A' }}>{studentName}</div>
          </div>
          <button type="button" className="kc-no-print" onClick={printIt} style={{ height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #F5C542', background: 'transparent', color: '#F5C542', fontWeight: 700, cursor: 'pointer' }}>🖨 PDF</button>
          <button type="button" className="kc-no-print" onClick={onClose} style={{ height: 40, padding: '0 14px', borderRadius: 8, border: '1px solid #3A4148', background: 'transparent', color: '#F2F2F2', fontWeight: 700, cursor: 'pointer' }}>Close</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {RANGES.map(([k, l]) => <button key={k} type="button" onClick={() => setRange(k)} style={{ padding: '6px 12px', borderRadius: 16, border: `1px solid ${range === k ? '#F5C542' : '#3A4148'}`, background: range === k ? '#F5C54222' : 'transparent', color: range === k ? '#F5C542' : '#D8D8D8', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>{l}</button>)}
        </div>
        {mode === 'coach' && <p style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 10px' }}>Each section starts 🔒 coach only. Tap 👁 on a section to let {studentName?.split(' ')[0] || 'the athlete'} see it in their app.</p>}
        <div style={{ fontSize: 12, color: '#9A9A9A', margin: '0 0 10px' }}>{(() => { const r = presetRange(range), p = previousRange(r), f = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); return `${f(r.from)} – ${f(r.to)} · ▲▼ compared with ${f(p.from)} – ${f(p.to)}` })()}</div>
        {loading ? <p style={{ color: '#9A9A9A' }}>Loading…</p> : <ReportBody m={m} prev={prev} mode={mode} share={share} onShare={setShared} studentId={studentId} studentName={studentName} inclHol={inclHol} setInclHol={setInclHol} />}
      </div>
    </div>, document.body)
}
