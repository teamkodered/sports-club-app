import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { prefillFromOther, doesBoth } from '../../lib/mtpShare.js'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import FormLogo from '../../components/shared/FormLogo.jsx'

// ── Category definitions -- same layout/paradigm as Boxing MTP (0-10
// subjective scoring across Technical/Physical/Mental), with
// kickboxing-specific additions (kicks, hand-to-leg/leg-to-hand
// combinations, kicking power, ring/tatami awareness). ──
export const CATEGORIES = {
  Mental: [
    { key: 'read_opponent',             label: 'Ability to read opponent' },
    { key: 'tempo_rhythm',              label: 'Tempo / rhythm control' },
    { key: 'tactical_intelligence',     label: 'Tactical / strategic intelligence' },
    { key: 'ring_tatami_awareness',     label: 'Ring/tatami awareness' },
    { key: 'know_strengths_weaknesses', label: 'Know own strengths & weaknesses' },
    { key: 'heart_grit',                label: 'Heart / grit / mental toughness' },
    { key: 'concentration',             label: 'Concentration / thinking speed' },
    { key: 'timing',                    label: 'Timing' },
  ],
  Technical: [
    { key: 'punch_quality',            label: 'Punch quality & repertoire' },
    { key: 'kick_quality',             label: 'Kick quality & repertoire' },
    { key: 'footwork',                 label: 'Footwork' },
    { key: 'defence',                  label: 'Defence(s)' },
    { key: 'counters',                 label: 'Counters' },
    { key: 'attack',                   label: 'Attack' },
    { key: 'combinations_hand_to_leg', label: 'Combinations (hand to leg)' },
    { key: 'combinations_leg_to_hand', label: 'Combinations (leg to hand)' },
    { key: 'change_of_tempo',          label: 'Change of tempo' },
    { key: 'use_of_phases',            label: 'Use of phases' },
    { key: 'distance',                 label: 'Distance' },
    { key: 'flow',                     label: 'Flow' },
    { key: 'self_expression',          label: 'Self expression' },
  ],
  Physical: [
    { key: 'foot_speed',         label: 'Foot speed' },
    { key: 'limb_speed',         label: 'Limb speed' },
    { key: 'combination_speed',  label: 'Combination speed' },
    { key: 'reaction',           label: 'Reaction' },
    { key: 'punching_power',     label: 'Punching power' },
    { key: 'kicking_power',      label: 'Kicking power' },
    { key: 'strength_upper',     label: 'Strength — upper body' },
    { key: 'strength_lower',     label: 'Strength — lower body' },
    { key: 'stability_core',     label: 'Stability — core' },
    { key: 'agility',            label: 'Agility' },
    { key: 'stop_n_go',          label: 'Stop & go' },
    { key: 'stamina_aerobic',    label: 'Stamina — aerobic' },
    { key: 'stamina_anaerobic',  label: 'Stamina — anaerobic' },
    { key: 'suppleness_upper',   label: 'Suppleness — upper body' },
    { key: 'suppleness_lower',   label: 'Suppleness — lower body' },
    { key: 'recovery',           label: 'Recovery' },
    { key: 'health',             label: 'Health' },
  ],
}

const ALL_KEYS = Object.values(CATEGORIES).flat().map(c => c.key)
export const GROUP_COLOURS = { Technical: '#378ADD', Physical: '#1D9E75', Mental: '#E24B4A' }

function emptyScores() {
  return Object.fromEntries(ALL_KEYS.map(k => [k, 5]))
}

// ── Radar chart (pure SVG, no deps) -- same approach as Boxing: 10
// representative keys picked across the 3 categories for readability,
// rather than all 38. ──
export function RadarChart({ scores, compare, width = 320 }) {
  const RADAR_KEYS = [
    'footwork', 'defence', 'attack', 'combinations_hand_to_leg', 'punch_quality',
    'foot_speed', 'punching_power', 'kicking_power',
    'heart_grit', 'timing',
  ]
  const RADAR_LABELS = [
    'Footwork', 'Defence', 'Attack', 'Combos', 'Punch qual',
    'Foot spd', 'Punch pwr', 'Kick pwr',
    'Mental', 'Timing',
  ]
  const N = RADAR_KEYS.length
  const cx = width / 2, cy = width / 2, r = width * 0.38
  const angle = (i) => (Math.PI * 2 * i) / N - Math.PI / 2

  function pts(vals, scale = 10) {
    return RADAR_KEYS.map((k, i) => {
      const v = (vals[k] || 0) / scale
      return [cx + r * v * Math.cos(angle(i)), cy + r * v * Math.sin(angle(i))]
    })
  }

  const gridLevels = [2, 4, 6, 8, 10]
  const mainPts = pts(scores)
  const cmpPts  = compare ? pts(compare) : null

  return (
    <svg width={width} height={width} viewBox={`0 0 ${width} ${width}`} style={{ display: 'block', margin: '0 auto' }}>
      {/* Grid rings */}
      {gridLevels.map(level => {
        const ringPts = RADAR_KEYS.map((_, i) => {
          const v = level / 10
          return `${cx + r * v * Math.cos(angle(i))},${cy + r * v * Math.sin(angle(i))}`
        }).join(' ')
        return <polygon key={level} points={ringPts} fill="none" stroke="var(--border)" strokeWidth="0.5" />
      })}
      {/* Spokes */}
      {RADAR_KEYS.map((_, i) => (
        <line key={i} x1={cx} y1={cy}
          x2={cx + r * Math.cos(angle(i))} y2={cy + r * Math.sin(angle(i))}
          stroke="var(--border)" strokeWidth="0.5" />
      ))}
      {/* Compare polygon */}
      {cmpPts && (
        <polygon points={cmpPts.map(([x, y]) => `${x},${y}`).join(' ')}
          fill="#EF9F2722" stroke="#EF9F27" strokeWidth="1.5" />
      )}
      {/* Main polygon */}
      <polygon points={mainPts.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="#378ADD33" stroke="#378ADD" strokeWidth="2" />
      {/* Dots */}
      {mainPts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} fill="#378ADD" />)}
      {/* Labels */}
      {RADAR_KEYS.map((k, i) => {
        const lx = cx + (r + 18) * Math.cos(angle(i))
        const ly = cy + (r + 18) * Math.sin(angle(i))
        return (
          <text key={i} x={lx} y={ly} textAnchor="middle" dominantBaseline="central"
            fontSize="9" fill="var(--text-secondary)" fontFamily="var(--font-sans, sans-serif)">
            {RADAR_LABELS[i]}
          </text>
        )
      })}
    </svg>
  )
}

// ── Score slider row ──
function ScoreRow({ label, field, value, onChange }) {
  const colour = value <= 3 ? '#E24B4A' : value <= 6 ? '#EF9F27' : '#1D9E75'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 12, flex: 1, color: 'var(--text)' }}>{label}</span>
      <input type="range" min={1} max={10} value={value}
        onChange={e => onChange(field, parseInt(e.target.value))}
        style={{ width: 110, accentColor: colour }} />
      <div style={{
        width: 28, height: 28, borderRadius: '50%', background: colour + '22',
        color: colour, fontSize: 13, fontWeight: 700,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>{value}</div>
    </div>
  )
}

// ── Group average badge ──
function GroupAvg({ group, scores }) {
  const keys = CATEGORIES[group].map(c => c.key)
  const total = keys.reduce((s, k) => s + (scores[k] || 0), 0)
  const avg = (total / keys.length).toFixed(1)
  const colour = GROUP_COLOURS[group] || '#888'
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0 6px', marginBottom: 4 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, color: colour }}>{group} <span style={{ fontWeight: 700 }}>{total}</span></h3>
      <div style={{ fontSize: 12, background: colour + '18', color: colour, borderRadius: 20, padding: '2px 10px', fontWeight: 600 }}>
        avg {avg} / 10
      </div>
    </div>
  )
}

export default function KickboxingTPT() {
  const { profile, isAdmin, isStaff } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState('form') // 'form' | 'history'
  const [scores, setScores] = useState(emptyScores)
  const [student, setStudent] = useState({ first_name: '', last_name: '' })
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const [history, setHistory] = useState([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [compareId, setCompareId] = useState(null)
  const [students, setStudents] = useState([])
  // ?self=1 (from the athlete app): a coach / admin filling in their OWN form -- no student picker
  const selfMode = searchParams.get('self') === '1' || !isStaff
  const [prefill, setPrefill] = useState(null)   // answers copied from the other discipline's form
  const [both, setBoth] = useState(false)
  const [activeGroup, setActiveGroup] = useState('Mental')

  useEffect(() => {
    if (mode === 'history') loadHistory()
    if (isAdmin) loadStudents()
  }, [mode])

  useEffect(() => {
    // Staff can assess any student via ?student_id=X. A non-staff user
    // (an athlete completing their own assessment) can only ever be
    // assessing themselves -- their own linked student record is used
    // regardless of what's in the URL, so there's no way to submit an
    // assessment for someone else by editing the query string.
    const studentId = selfMode ? profile?.student?.id : searchParams.get('student_id')
    if (!studentId) return
    supabase.from('students').select('id, members(first_name, last_name)').eq('id', studentId).maybeSingle()
      .then(({ data }) => {
        if (data) setStudent({ id: data.id, first_name: data.members?.first_name || '', last_name: data.members?.last_name || '' })
      })
  }, [searchParams, isStaff, profile])

  // doing both Kickboxing and Boxing: fill in the matching answers from the other form, answer the rest
  useEffect(() => {
    if (!student?.id) { setPrefill(null); setBoth(false); return }
    doesBoth(student.id).then(setBoth)
    prefillFromOther({ studentId: student.id, otherTable: 'tpt_boxing', keys: ALL_KEYS }).then(r => {
      setPrefill(r); if (r) setScores(s => ({ ...s, ...r.filled }))
    })
  }, [student?.id])

  async function loadStudents() {
    // Kickboxing (KR) athletes are identified by the is_kr flag, not a
    // 'discipline' string match -- KRBA (boxing) uses the discipline
    // column instead.
    const { data } = await supabase
      .from('students')
      .select('id, student_ref, members(first_name, last_name)')
      .eq('is_kr', true)
    setStudents(data || [])
  }

  async function loadHistory() {
    setLoadingHistory(true)
    const { data } = await supabase
      .from('tpt_kickboxing')
      .select('*')
      .order('assessed_at', { ascending: false })
      .limit(50)
    setHistory(data || [])
    setLoadingHistory(false)
  }

  async function deleteEntry(h) {
    if (!confirm(`Delete ${h.first_name} ${h.last_name}'s analysis from ${new Date(h.assessed_at).toLocaleDateString('en-GB')}? This can't be undone.`)) return
    const { error } = await supabase.from('tpt_kickboxing').delete().eq('id', h.id)
    if (error) { alert('Error deleting: ' + error.message); return }
    setHistory(prev => prev.filter(x => x.id !== h.id))
    if (compareId === h.id) setCompareId(null)
  }

  function setScore(key, val) {
    setScores(s => ({ ...s, [key]: val }))
  }

  function groupTotal(group) {
    const keys = CATEGORIES[group].map(c => c.key)
    return keys.reduce((s, k) => s + (scores[k] || 0), 0)
  }

  function grandTotal() {
    return ALL_KEYS.reduce((s, k) => s + (scores[k] || 0), 0)
  }

  async function submit() {
    setSubmitting(true)
    const payload = {
      first_name: student.first_name,
      last_name: student.last_name,
      student_id: student.id || null,
      assessed_by: profile?.id || null,
      notes,
      ...scores,
    }
    const { data, error } = await supabase.from('tpt_kickboxing').insert(payload).select().single()
    if (!error) setSubmitted(data)
    setSubmitting(false)
  }

  const compareEntry = compareId ? history.find(h => h.id === compareId) : null

  if (submitted) {
    const total = grandTotal()
    const maxTotal = ALL_KEYS.length * 10
    const pct = Math.round((total / maxTotal) * 100)
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-tertiary)', padding: '24px 16px' }}>
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          {selfMode && <button type="button" className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => navigate('/athlete-app')}>← Back to the app</button>}
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <FormLogo formKey="kickboxing_tpt" fallbackEmoji="🥋" />
            <h1 style={{ fontSize: 20, fontWeight: 600 }}>MTP Analysis saved</h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{student.first_name} {student.last_name}</p>
          </div>
          <div className="card" style={{ marginBottom: 14 }}>
            <RadarChart scores={scores} width={280} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 14 }}>
              {Object.keys(CATEGORIES).map(g => {
                const avg = (CATEGORIES[g].map(c => scores[c.key] || 0).reduce((a, b) => a + b, 0) / CATEGORIES[g].length).toFixed(1)
                const col = GROUP_COLOURS[g]
                return (
                  <div key={g} style={{ background: col + '12', borderRadius: 'var(--radius)', padding: '10px 12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: col }}>{avg}</div>
                    <div style={{ fontSize: 11, color: col, marginTop: 2 }}>{g}</div>
                  </div>
                )
              })}
            </div>
            <div style={{ textAlign: 'center', marginTop: 14, padding: '10px 0', borderTop: '1px solid var(--border)' }}>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{total} / {maxTotal}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Total score — {pct}%</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={() => { setSubmitted(null); setScores(emptyScores()); setStudent({ first_name: '', last_name: '' }); setNotes('') }}>New analysis</button>
            {isStaff && !selfMode && <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setMode('history')}>View history</button>}
          </div>
          {both && submitted?.student_id && (
            <a className="btn btn-primary" style={{ display: 'flex', justifyContent: 'center', marginTop: 10, padding: 12, textDecoration: 'none' }}
              href={selfMode ? '/boxing-tpt?self=1' : `/boxing-tpt?student_id=${submitted.student_id}`}>📝 Now the Boxing MTP -- matching answers already filled in</a>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-tertiary)', padding: '24px 16px' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {selfMode && <button type="button" className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => navigate('/athlete-app')}>← Back to the app</button>}

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <button onClick={() => navigate(-1)} className="btn btn-sm" style={{ marginBottom: 8 }}>← Back</button>
            <h1 style={{ fontSize: 20, fontWeight: 600 }}>🥋 Kickboxing MTP analysis</h1>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Mental, Technical and Physical assessment</p>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {isStaff && ['form', 'history'].map(m => (
              <button key={m} onClick={() => setMode(m)} className={m === mode ? 'btn btn-primary btn-sm' : 'btn btn-sm'}
                style={{ textTransform: 'capitalize' }}>{m}</button>
            ))}
          </div>
        </div>

        {/* ── FORM MODE ── */}
        {mode === 'form' && (
          <>
            {/* Student */}
            <div className="card" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Student</h2>
              {isAdmin && students.length > 0 && !selfMode ? (
                <div className="field">
                  <label>Select student</label>
                  <select onChange={e => {
                    const s = students.find(s => s.id === e.target.value)
                    if (s) setStudent({ id: s.id, first_name: s.members?.first_name || '', last_name: s.members?.last_name || '' })
                  }}>
                    <option value="">Select kickboxing student…</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.members?.first_name} {s.members?.last_name}</option>
                    ))}
                  </select>
                </div>
              ) : isStaff && !selfMode ? (
                <div className="field-row">
                  <div className="field"><label>First name</label><input value={student.first_name} onChange={e => setStudent(s => ({ ...s, first_name: e.target.value }))} placeholder="First name" /></div>
                  <div className="field"><label>Last name</label><input value={student.last_name} onChange={e => setStudent(s => ({ ...s, last_name: e.target.value }))} placeholder="Last name" /></div>
                </div>
              ) : (
                <p style={{ fontSize: 14, fontWeight: 500 }}>{student.first_name} {student.last_name}</p>
              )}
            </div>

            {prefill && (
              <div className="card" style={{ marginBottom: 12, borderColor: '#1D9E75' }}>
                <b style={{ fontSize: 13 }}>✓ {Object.keys(prefill.filled).length} answers filled in from your Boxing MTP</b>
                <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                  {prefill.missing.length ? <>Just answer these {prefill.missing.length}: {prefill.missing.map(k => Object.values(CATEGORIES).flat().find(c => c.key === k)?.label || k).join(', ')}. Check the rest and change any that differ.</> : 'Check them and change any that differ.'}
                </p>
              </div>
            )}
            {/* Live radar */}
            <div className="card" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h2 style={{ fontSize: 14, fontWeight: 600 }}>Live radar</h2>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{grandTotal()} / {ALL_KEYS.length * 10}</div>
              </div>
              <RadarChart scores={scores} compare={compareEntry} width={260} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginTop: 10 }}>
                {Object.keys(CATEGORIES).map(g => {
                  const col = GROUP_COLOURS[g]
                  const avg = (groupTotal(g) / CATEGORIES[g].length).toFixed(1)
                  return (
                    <div key={g} onClick={() => setActiveGroup(g)} style={{
                      background: activeGroup === g ? col : col + '12',
                      borderRadius: 'var(--radius)', padding: '8px 10px', textAlign: 'center', cursor: 'pointer',
                    }}>
                      <div style={{ fontSize: 16, fontWeight: 700, color: activeGroup === g ? '#fff' : col }}>{avg}</div>
                      <div style={{ fontSize: 10, color: activeGroup === g ? '#fff' : col, marginTop: 1 }}>{g}</div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Group tabs + sliders */}
            <div className="card" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 12 }}>
                {Object.keys(CATEGORIES).map(g => {
                  const gt = CATEGORIES[g].reduce((s, c) => s + (scores[c.key] || 0), 0)
                  return (
                    <button key={g} onClick={() => setActiveGroup(g)} style={{
                      padding: '7px 14px', fontSize: 13, border: 'none', background: 'none', cursor: 'pointer',
                      borderBottom: `2px solid ${activeGroup === g ? GROUP_COLOURS[g] : 'transparent'}`,
                      color: activeGroup === g ? GROUP_COLOURS[g] : 'var(--text-secondary)',
                      fontWeight: activeGroup === g ? 600 : 400,
                    }}>{g} <span style={{ opacity: 0.7 }}>{gt}</span></button>
                  )
                })}
              </div>
              <GroupAvg group={activeGroup} scores={scores} />
              {CATEGORIES[activeGroup].map(c => (
                <ScoreRow key={c.key} label={c.label} field={c.key} value={scores[c.key]} onChange={setScore} />
              ))}
            </div>

            {/* Notes */}
            <div className="card" style={{ marginBottom: 12 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Coaching notes</label>
                <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)}
                  placeholder="Key observations, areas to focus on, next steps…" style={{ resize: 'none' }} />
              </div>
            </div>

            <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', padding: '11px' }}
              onClick={submit} disabled={submitting || !student.first_name}>
              {submitting ? 'Saving…' : 'Save MTP analysis'}
            </button>
          </>
        )}

        {/* ── HISTORY MODE ── */}
        {mode === 'history' && isStaff && (
          <>
            {loadingHistory
              ? <div className="loading">Loading history…</div>
              : history.length === 0
              ? <div className="empty-state"><h3>No analyses yet</h3><p>Saved analyses will appear here</p></div>
              : (
                <>
                  {compareId && (
                    <div style={{ background: '#faeeda', borderRadius: 'var(--radius)', padding: '8px 12px', fontSize: 12, marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#854f0b' }}>
                      <span>Comparing against: <strong>{compareEntry?.first_name} {compareEntry?.last_name}</strong> — {new Date(compareEntry?.assessed_at).toLocaleDateString('en-GB')}</span>
                      <button onClick={() => setCompareId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#854f0b', fontSize: 16 }}>✕</button>
                    </div>
                  )}
                  <div className="card" style={{ padding: 0 }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th><th>Student</th>
                          <th style={{ textAlign: 'center' }}>Mental</th>
                          <th style={{ textAlign: 'center' }}>Tech</th>
                          <th style={{ textAlign: 'center' }}>Phys</th>
                          <th style={{ textAlign: 'center', fontWeight: 700 }}>Total</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map(h => {
                          const techAvg = (CATEGORIES.Technical.map(c => h[c.key] || 0).reduce((a, b) => a + b) / CATEGORIES.Technical.length).toFixed(1)
                          const physAvg = (CATEGORIES.Physical.map(c => h[c.key] || 0).reduce((a, b) => a + b) / CATEGORIES.Physical.length).toFixed(1)
                          const mentAvg = (CATEGORIES.Mental.map(c => h[c.key] || 0).reduce((a, b) => a + b) / CATEGORIES.Mental.length).toFixed(1)
                          const total   = ALL_KEYS.reduce((s, k) => s + (h[k] || 0), 0)
                          const isCompare = h.id === compareId
                          return (
                            <tr key={h.id} style={isCompare ? { background: '#faeeda44' } : {}}>
                              <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                {new Date(h.assessed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}
                              </td>
                              <td style={{ fontWeight: 500 }}>{h.first_name} {h.last_name}</td>
                              <td style={{ textAlign: 'center', color: GROUP_COLOURS.Mental, fontWeight: 600 }}>{mentAvg}</td>
                              <td style={{ textAlign: 'center', color: GROUP_COLOURS.Technical, fontWeight: 600 }}>{techAvg}</td>
                              <td style={{ textAlign: 'center', color: GROUP_COLOURS.Physical, fontWeight: 600 }}>{physAvg}</td>
                              <td style={{ textAlign: 'center', fontWeight: 700 }}>{total}</td>
                              <td>
                                <button className="btn btn-sm" onClick={() => setCompareId(isCompare ? null : h.id)}>
                                  {isCompare ? 'Clear' : 'Compare'}
                                </button>
                                {isAdmin && (
                                  <button className="btn btn-sm" style={{ color: '#a32d2d', marginLeft: 4 }} onClick={() => deleteEntry(h)}>
                                    Delete
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            }
          </>
        )}
      </div>
    </div>
  )
}
