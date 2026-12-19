import { useEffect, useMemo, useRef, useState } from 'react'
import AppEmoji from './AppEmoji.jsx'
import { TestsThisWeek } from './TestsThisWeek.jsx'
import { createPortal } from 'react-dom'
import VideoMeasureTool from './VideoMeasureTool.jsx'
import PunchCountTool from './PunchCountTool.jsx'
import BleepTestPlayer from './BleepTestPlayer.jsx'
import PhotoMeasureTool from './PhotoMeasureTool.jsx'
import HrrTestTool from './HrrTestTool.jsx'
import ActivityTimer from './ActivityTimer.jsx'
import { useLiveHeartRate, bluetoothSupported, isIosBluefy, BLUEFY_KEEP_OPEN } from '../../lib/liveHr.js'
import { supabase } from '../../lib/supabase.js'
import { TEST_CATEGORIES, bestByTest, lowerIsBetter, saveTestResults } from '../../lib/testResults.js'

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const fmtVal = (v, unit) => `${v}${unit === 'reps' || unit === 'punches' || unit === 'per min' ? ` ${unit}` : unit ? unit === 'level' ? '' : unit : ''}`

// ── PB celebration (same feel as the "+1 house point" pop-up) ──
// tests that are followed by a 1-minute heart rate recovery reading (saved as 'HRR % (after ...)')
const HRR_AFTER = { bleep: 'Bleep test', fixedload: 'Fixed load circuit', bodyweight: 'Body weight max reps', timedrun: 'Timed run', wattbike: 'Watt bike' }

export function PbPopup({ pbs, onDone, who }) {
  useEffect(() => {
    if (!pbs?.length) return
    if (navigator.vibrate) navigator.vibrate([20, 40, 20])
    const t = setTimeout(onDone, 2600 + pbs.length * 600)
    return () => clearTimeout(t)
  }, [pbs])
  if (!pbs?.length) return null
  return (
    <div className="pb-pop" role="status" onClick={onDone}>
      <div className="pb-pop-title">🏆 New PB{pbs.length > 1 ? 's' : ''}!{who ? ` · ${who}` : ''}</div>
      {pbs.map(p => (
        <div key={p.name} className="pb-pop-row">
          <b>{p.name}</b> {fmtVal(p.value, p.unit)} <span>(was {fmtVal(p.previous, p.unit)})</span>
        </div>
      ))}
    </div>
  )
}

// ── One athlete: pick a date and a category, fill in any tests (several sets for body weight) ──
// Saves the test video to the athlete's question uploads (Physical -> tests) so it shows with the
// test, alongside their other uploads. (Under-18s: no uploads -- allowUpload is false.)
async function attachTestVideo(studentId, file, label, date) {
  const safeName = (file.name || 'video').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80)
  const path = `athletes/${studentId}/${Date.now()}-${safeName}`
  const { error } = await supabase.storage.from('athlete-media').upload(path, file, { contentType: file.type || undefined })
  if (error) return error
  const { data: urlData } = supabase.storage.from('athlete-media').getPublicUrl(path)
  const { data: cur } = await supabase.from('athlete_profiles').select('media_files').eq('student_id', studentId).maybeSingle()
  const updated = [...(cur?.media_files || []), { name: file.name, url: urlData.publicUrl, type: file.type, uploaded_at: new Date().toISOString(), section_key: 'test', question_label: label, session_date: date }]
  const { error: e2 } = await supabase.from('athlete_profiles').upsert({ student_id: studentId, media_files: updated }, { onConflict: 'student_id' })
  return e2 || null
}

// Test video -> View iT ("<Name> — Tests" folder, private to the athlete). Works for the athlete
// themselves and for coaches; the server checks who may upload for whom.
export async function uploadTestVideoToViewIt(studentId, file, title) {
  const { data: sess } = await supabase.auth.getSession()
  const call = body => fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fight-footage-url`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess?.session?.access_token}` }, body: JSON.stringify(body),
  }).then(r => r.json())
  const up = await call({ mode: 'test_upload', student_id: studentId, file_name: file.name || 'video.mp4' })
  if (up.error) throw new Error(up.error)
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', up.upload_url)
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300) ? resolve() : reject(new Error(`Upload failed (${xhr.status})`))
    xhr.onerror = () => reject(new Error('Upload failed'))
    xhr.send(file)
  })
  const reg = await call({ mode: 'test_register', student_id: studentId, storage_path: up.storage_path, title, file_size: file.size })
  if (reg.error) throw new Error(reg.error)
  return reg.footage_id
}

// +5 points for each test completed (once per test per day)
export const TEST_POINTS = 5
export async function awardTestPoints(studentId, testNames) {
  if (!testNames.length) return 0
  const today = new Date().toISOString().split('T')[0]
  const labels = testNames.map(n => `Test completed: ${n}`)
  const { data: done } = await supabase.from('points_log').select('point_type').eq('student_id', studentId).in('point_type', labels).gte('awarded_at', today)
  const already = new Set((done || []).map(r => r.point_type))
  const fresh = labels.filter(l => !already.has(l))
  if (!fresh.length) return 0
  const total = fresh.length * TEST_POINTS
  const { data: s } = await supabase.from('students').select('house_name, members(houses(name))').eq('id', studentId).single()
  // individual points only (houses = coach-awarded points)
  const { error } = await supabase.from('points_log').insert(fresh.map(l => ({ student_id: studentId, point_type: l, points_awarded: TEST_POINTS, point_scope: 'individual', awarded_at: new Date().toISOString() })))
  if (error) { console.warn('Test points not saved:', error.message); return 0 }
  await supabase.rpc('adjust_student_points', { p_student_id: studentId, p_house_delta: 0, p_individual_delta: total })
  void s
  return total
}

// HRR test methods -- pick one to see its boxes (the % only compares like with like)
const HRR_METHODS = [
  { key: 'watt', label: 'Watt bike (1 min)', pct: 'HRR % (Watt bike 1 min)', extra: ['HRR Watt bike watts (1 min)', 'HRR Watt bike distance (1 min)'], effort: true },
  { key: 'bleep', label: 'After Bleep test', pct: 'HRR % (after Bleep test)' },
  { key: 'fixed', label: 'After Fixed load circuit', pct: 'HRR % (after Fixed load circuit)' },
  { key: 'bw', label: 'After Body weight max reps', pct: 'HRR % (after Body weight max reps)' },
  { key: 'run', label: 'After Timed run', pct: 'HRR % (after Timed run)' },
  { key: 'wattafter', label: 'After Watt bike', pct: 'HRR % (after Watt bike)' },
  { key: 'at', label: 'Anaerobic threshold', only: ['Anaerobic Threshold'] },
]
// names shown on screen (the saved name stays the same, so history keeps matching)
const TEST_SHOWN_AS = { 'HRR start heart rate (bpm)': 'Start - heart rate (bpm)', 'HRR end heart rate (bpm)': 'End - heart rate (bpm)' }
const HRR_QUICK = ['HRR start heart rate (bpm)', 'HRR end heart rate (bpm)', 'Heart Rate Recovery (1 min)']
const hrrNames = m => m.only || ['HRR start heart rate (bpm)', 'HRR end heart rate (bpm)', 'Heart Rate Recovery (1 min)', m.pct, ...(m.extra || [])]   // start / end first -> HRR + % worked out

export function TestSessionModal({ studentId, studentName, onClose, onSaved, allowUpload = false, onPoints, hrrMode, initialCat = null, thisWeek = null }) {
  // thisWeek: { sessions, junior } -- show 'Tests this week' at the bottom (tap one to jump to it)
  // hrrMode: 'self' in the athlete app (connects to their own strap), otherwise 'coach' (reads their live feed)
  // 📹 measuring from video: jump height / punch speed / punch count fill the boxes below;
  // the video is also kept with the athlete's test uploads (and in View iT when onViewIt is given)
  const [tool, setTool] = useState(null) // null | 'jump' | 'punch' | 'count'
  const [flColour, setFlColour] = useState(null)    // fixed load circuit: the colour being recorded | 'bleep20' | 'bleep10' | 'photo' | 'timer:<test>' | 'reps:<test>'
  const toolFile = useRef(null)
  function keepVideo(label) {
    const f = toolFile.current; if (!f) return
    toolFile.current = null
    if (allowUpload) attachTestVideo(studentId, f, label, date).then(err => { if (err) alert('Result saved, but the video could not be attached: ' + err.message) })
    if (allowUpload) uploadTestVideoToViewIt(studentId, f, `${studentName || 'Athlete'} — ${label} · ${new Date(date + 'T12:00:00').toLocaleDateString('en-GB')}`)
      .catch(err => alert('Result kept, but the video could not be added to View iT: ' + err.message))
  }
  const [date, setDate] = useState(todayISO())
  const [hrrMethod, setHrrMethod] = useState(null)   // HRR test: chosen method key (collapsed list until picked)
  const [hrrPick, setHrrPick] = useState(false)
  const hrrShown = () => { const m = HRR_METHODS.find(x => x.key === hrrMethod); return m ? hrrNames(m) : HRR_QUICK }   // quick entry until a method is picked
  const [hrrTimer, setHrrTimer] = useState('full')   // 'full' = 60 s all-out + 60 s seated, 'rest' = 60 s seated only
  const [hrMax, setHrMax] = useState(190)   // 220 - age (for start / end as % of max)
  useEffect(() => {
    if (!studentId) return
    supabase.from('students').select('members(date_of_birth)').eq('id', studentId).maybeSingle().then(({ data }) => {
      const dob = data?.members?.date_of_birth
      if (dob) { const age = Math.floor((Date.now() - new Date(dob)) / 31557600000); if (age > 5 && age < 90) setHrMax(220 - age) }
    }, () => {})
  }, [studentId])
  // ❤️ live heart rate strap (athlete app): asked for when a hard test starts, recorded through the test,
  // then used for the 1-min recovery. Coaches read the athlete's live feed instead.
  const live = useLiveHeartRate({ studentId: hrrMode === 'self' ? studentId : null })
  const [strapAsk, setStrapAsk] = useState(null), [strapBusy, setStrapBusy] = useState(false)
  const iphoneNoBt = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent) && !bluetoothSupported()
  const begin = fn => { setStrapAsk(null); if (live.connected && !live.recording) live.start(); fn() }
  const withStrap = fn => () => { if (hrrMode === 'self' && !live.connected) setStrapAsk(() => fn); else begin(fn) }
  // 📹 / 📷 measuring tool for one test -- shown inside that test's card, to the right of its box
  const measureFor = name => {
    if (/^Fixed load circuit/.test(name)) return { icon: '📹', label: 'Time from video', go: () => setTool(`timer:${name}`) }
    if (name === 'Vertical Jump (distance)') return { icon: '📹', label: 'Measure from video', go: () => setTool('jump') }
    if (name === 'Long Jump (distance)') return { icon: '📹', label: 'Measure from video', go: () => setTool('longjump') }
    if (/ time \(ms\)$/.test(name)) return { icon: '📹', label: 'Speed from video', go: () => setTool('punch') }
    if (name === 'Punches per round' || name === 'Punches per minute') return { icon: '📹', label: 'Count from video', go: () => setTool('count') }
    if (/Stretch|Splits/.test(name)) return { icon: '📷', label: 'Measure from photo', go: () => setTool('photo') }
    return null
  }
  const [recNow, setRecNow] = useState(false)   // ● Record now -> set-up steps, then the camera
  const [punchPick, setPunchPick] = useState(null)   // punch type to start on when recording from a card
  const [catKey, setCatKey] = useState(initialCat && TEST_CATEGORIES.some(c => c.key === initialCat) ? initialCat : TEST_CATEGORIES.find(c => c.key !== 'heart').key)
  useEffect(() => { setStrapAsk(null) }, [catKey])   // the strap question only shows after a Start is pressed, for that test
  const [history, setHistory] = useState([])
  const [vals, setVals] = useState({})      // name -> value (single-set tests)
  const [actStart, setActStart] = useState(null)   // live activity timer (fixed load circuit)
  const [actNow, setActNow] = useState(0)
  useEffect(() => { if (!actStart) return; const t = setInterval(() => setActNow(Date.now()), 250); return () => clearInterval(t) }, [actStart])
  // start + end heart rate entered -> HRR (drop) and the method's HRR % worked out
  const hrStartV = vals['HRR start heart rate (bpm)'], hrEndV = vals['HRR end heart rate (bpm)']
  useEffect(() => {
    const st = parseFloat(hrStartV), en = parseFloat(hrEndV)
    if (!(st > 0) || !(en > 0) || en > st) return
    const m = HRR_METHODS.find(x => x.key === hrrMethod)
    setVals(p => ({ ...p, 'Heart Rate Recovery (1 min)': String(Math.round(st - en)), ...(m?.pct ? { [m.pct]: String(Math.round((st - en) / st * 100)) } : {}) }))
  }, [hrStartV, hrEndV, hrrMethod]) // eslint-disable-line react-hooks/exhaustive-deps
  const [sets, setSets] = useState({})      // name -> [values] (body weight)
  const [saving, setSaving] = useState(false)
  const [pbs, setPbs] = useState(null)

  useEffect(() => {
    supabase.from('fit2fight_sessions').select('session_date, test').eq('student_id', studentId)
      .then(({ data }) => setHistory(data || []))
  }, [studentId])
  // pre-fill anything already recorded for the chosen date
  useEffect(() => {
    const day = history.find(s => s.session_date === date)
    setVals(day?.test ? Object.fromEntries(Object.entries(day.test).filter(([, v]) => v !== '' && v != null && typeof v !== 'object').map(([k, v]) => [k, String(v)])) : {})
    setSets({})
  }, [date, history])

  const { best, last } = useMemo(() => bestByTest(history, date), [history, date])
  const cat = TEST_CATEGORIES.find(c => c.key === catKey)
  const filledCount = c => c.tests.filter(t => (c.multiSet ? (sets[t.name] || []).some(v => v !== '') : false) || (vals[t.name] ?? '') !== '').length

  async function save() {
    // body weight: the best set is the result
    const values = { ...vals }
    Object.entries(sets).forEach(([k, arr]) => {
      const nums = arr.map(Number).filter(n => !isNaN(n) && n > 0)
      if (nums.length) values[k] = Math.max(...nums)
    })
    setSaving(true)
    const before = history.find(s => s.session_date === date)?.test || {}
    const completed = Object.entries(values).filter(([k, v]) => v !== '' && v != null && (before[k] === '' || before[k] == null)).map(([k]) => k)
    const { error, pbs: newPbs } = await saveTestResults(studentId, date, values, sets)
    if (!error && completed.length) { const pts = await awardTestPoints(studentId, completed); if (pts) onPoints?.(pts) }
    setSaving(false)
    if (error) return alert('Could not save results: ' + error.message)
    onSaved && onSaved()
    if (newPbs.length) setPbs(newPbs)
    else onClose()
  }

  return (
    <div className="ts-backdrop" onClick={onClose}>
      <div className="ts-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Test session">
        <div className="ts-head">
          <div><b>📋 Test session</b>{studentName && <div className="ts-sub">{studentName}</div>}</div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        <label className="ts-label" htmlFor="ts-date">DATE</label>
        <input id="ts-date" type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} className="ts-input" />

        <div className="ts-label">TEST</div>
        <div className="ts-cats">
          {[...TEST_CATEGORIES].filter(c => c.key !== 'heart' || catKey === 'heart').sort((a, b) => a.label.localeCompare(b.label)).map(c => {   // A-Z (HRR is recorded during the tests now)
            const n = filledCount(c)
            return <button key={c.key} type="button" className={catKey === c.key ? 'on' : ''} onClick={() => setCatKey(c.key)}><AppEmoji e={c.icon} /> {c.label}{n ? <b> {n}</b> : null}</button>
          })}
        </div>

        {['bleep', 'fixedload', 'heart'].includes(cat.key) && (
          <div className="ts-measure">
            {cat.key === 'bleep' && <>
              <button type="button" className="ts-measure-btn" onClick={withStrap(() => setTool('bleep20'))}><AppEmoji e="▶" /> Run 20 m bleep test</button>
              <button type="button" className="ts-measure-btn" onClick={withStrap(() => setTool('bleep10'))}><AppEmoji e="▶" /> Run 10 m bleep test</button>
            </>}
            {cat.key === 'heart' && (() => {
              const m = HRR_METHODS.find(x => x.key === hrrMethod)
              return (
                <div style={{ width: '100%' }}>
                  <button type="button" className="ts-measure-btn ts-hrr-btn" style={{ width: '100%' }} onClick={() => setHrrPick(v => !v)}>❤️ Method: {m ? m.label : 'choose…'} {hrrPick ? '▲' : '▼'}</button>
                  {hrrPick && <div style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '6px 0' }}>
                    {HRR_METHODS.map(x => <button key={x.key} type="button" className={hrrMethod === x.key ? 'btn btn-sm btn-primary' : 'btn btn-sm'} style={{ justifyContent: 'flex-start' }} onClick={() => { setHrrMethod(x.key); setHrrPick(false) }}>{x.label}</button>)}
                  </div>}
                  {m && !m.only && (
                    // left: time the work and the rest -- right: just the 60 s seated rest
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      {m.effort && <button type="button" className="ts-measure-btn ts-hrr-btn" style={{ flex: 1 }} onClick={() => { setHrrTimer('full'); setTool('hrr') }}>⏱ 60 s all-out <small>then 60 s seated</small></button>}
                      <button type="button" className="ts-measure-btn ts-hrr-btn" style={{ flex: 1 }} onClick={() => { setHrrTimer('rest'); setTool('hrr') }}>⏱ 60 s seated <small>rest only</small></button>
                    </div>
                  )}
                </div>
              )
            })()}
            {/* ▶ Start activity -> ⏹ Stop activity · start recovery: times the circuit live, puts the seconds in the box,
                then goes straight into the 1-min HR recovery */}
            {cat.key === 'fixedload' && (() => {
              const name = flColour || cat.tests[0]?.name
              const secs = actStart ? Math.floor((actNow - actStart) / 1000) : 0
              const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
              return actStart ? (
                <button type="button" className="ts-measure-btn" style={{ borderColor: '#E24B4A', color: '#FF6B6B' }} onClick={() => {
                  const v = Math.max(1, Math.round((Date.now() - actStart) / 1000))
                  setActStart(null); setVals(p => ({ ...p, [name]: String(v) }))
                  if (HRR_AFTER[cat.key]) setTimeout(() => setTool(`hrr-after:${HRR_AFTER[cat.key]}`), 50)
                }}><AppEmoji e="⏹" /> Stop activity · start recovery <small style={{ display: 'block', fontSize: 13, fontStyle: 'normal' }}><AppEmoji e="⏱" /> {mmss}</small></button>
              ) : (
                <button type="button" className="ts-measure-btn" style={{ borderColor: '#1D9E75', color: '#22B14C' }} onClick={withStrap(() => { setActStart(Date.now()); setActNow(Date.now()) })}>
                  <AppEmoji e="▶" /> Start activity <small style={{ display: 'block', fontSize: 11, opacity: 0.75, fontStyle: 'normal', textTransform: 'none' }}>{(name || '').replace(/^Fixed load circuit - /, '')} circuit</small>
                </button>
              )
            })()}
          </div>
        )}
        {/* 🥊 Punch: record options up top (the strap question only appears after a Start) */}
        {cat.key === 'punch' && (
          <div className="ts-measure">
            <button type="button" className="ts-measure-btn" style={{ borderColor: '#E24B4A', color: '#FF6B6B' }} onClick={() => { setRecNow(true); setPunchPick(null); setTool('punch') }}>● Record punch speed <small style={{ display: 'block', fontSize: 11, opacity: 0.75, fontStyle: 'normal', textTransform: 'none' }}>jab, cross or hooks · slo-mo</small></button>
            <button type="button" className="ts-measure-btn" style={{ borderColor: '#E24B4A', color: '#FF6B6B' }} onClick={() => { setRecNow(true); setTool('count') }}>● Record a round <small style={{ display: 'block', fontSize: 11, opacity: 0.75, fontStyle: 'normal', textTransform: 'none' }}>punches per round / minute</small></button>
          </div>
        )}
        {/* Watt bike / Timed run / Body weight max reps: ▶ Start activity (asks for the strap) -> ⏹ Stop -> 1-min recovery */}
        {['wattbike', 'timedrun', 'bodyweight'].includes(cat.key) && (
          <div className="ts-measure">
            <ActivityTimer label={cat.label.toLowerCase()} afterTest={HRR_AFTER[cat.key]} studentId={studentId} studentName={studentName} mode={hrrMode || 'coach'}
              onRecovery={r => r?.pct != null && setVals(p => ({ ...p, [`HRR % (after ${HRR_AFTER[cat.key]})`]: String(r.pct) }))} />
          </div>
        )}
        {/* ❤️ connect the strap before the test starts, so heart rate is read all the way through and for the recovery */}
        {strapAsk && (
          <div style={{ border: '1px solid #E24B4A66', background: '#E24B4A14', borderRadius: 12, padding: 12, margin: '8px 0' }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}><AppEmoji e="❤️" /> Connect your heart rate strap first?</div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 10px' }}>{iphoneNoBt ? 'On iPhone, open Klass Champ in the free Bluefy app to connect a strap. Or start without one.' : `Your heart rate is recorded through the ${cat.label.toLowerCase()} and the 1-min recovery is worked out for you.${isIosBluefy() ? ` ${BLUEFY_KEEP_OPEN}` : ''}`}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {!iphoneNoBt && <button type="button" className="btn btn-primary" style={{ justifyContent: 'center', minHeight: 44 }} disabled={strapBusy}
                onClick={async () => { setStrapBusy(true); const ok = await live.connect(); setStrapBusy(false); if (ok) begin(strapAsk) }}>{strapBusy ? 'Connecting…' : <><AppEmoji e="🔗" /> Connect &amp; start</>}</button>}
              <button type="button" className="btn" style={{ justifyContent: 'center', minHeight: 44, gridColumn: iphoneNoBt ? '1 / -1' : undefined }} onClick={() => begin(strapAsk)}>Start without strap</button>
            </div>
            {live.status && !live.connected && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '8px 0 0' }}>{live.status}</p>}
          </div>
        )}
        {hrrMode === 'self' && live.connected && <p style={{ fontSize: 12, color: '#22B14C', margin: '6px 0' }}><AppEmoji e="❤️" /> {live.bpm ? `${live.bpm} bpm` : 'Strap connected'}{live.recording ? ' · recording' : ''}</p>}
        {tool?.startsWith?.('hrr-after:') ? createPortal(
          <HrrTestTool zIndex={700} variant="recovery" afterTest={tool.slice(10)} mode={hrrMode || 'coach'} studentId={studentId} studentName={studentName} onClose={() => { setTool(null); if (live.recording) live.stop() }}
            onResult={r => setVals(p => ({ ...p, [`HRR % (after ${tool.slice(10)})`]: String(r.pct) }))} />, document.body)
        : tool === 'hrr' ? createPortal(
          <HrrTestTool zIndex={700} mode={hrrMode || 'coach'} variant={(HRR_METHODS.find(x => x.key === hrrMethod) || {}).effort && hrrTimer === 'full' ? 'wattbike' : 'recovery'} afterTest={(HRR_METHODS.find(x => x.key === hrrMethod) || {}).effort ? null : (HRR_METHODS.find(x => x.key === hrrMethod)?.label || '').replace(/^After /, '')} studentId={studentId} studentName={studentName} onClose={() => setTool(null)}
            onResult={r => setVals(p => ({ ...p, 'Heart Rate Recovery (1 min)': String(r.hrr), ...(r.pct != null || (r.peak && r.hrr != null) ? { [(HRR_METHODS.find(x => x.key === hrrMethod) || HRR_METHODS[0]).pct]: String(r.pct ?? Math.round(r.hrr / r.peak * 100)) } : {}), ...(r.peak != null ? { 'HRR start heart rate (bpm)': String(r.peak) } : {}), ...(r.end != null ? { 'HRR end heart rate (bpm)': String(r.end) } : {}), ...(r.watts ? { 'HRR Watt bike watts (1 min)': String(r.watts) } : {}), ...(r.dist ? { 'HRR Watt bike distance (1 min)': String(r.dist) } : {}) }))} />, document.body)
        : tool === 'bleep20' || tool === 'bleep10' ? createPortal(
          <BleepTestPlayer zIndex={700} course={tool === 'bleep10' ? 10 : 20} liveBpm={hrrMode === 'self' && live.connected ? live.bpm : null} runners={[{ id: 'me', name: studentName || 'Athlete' }]} onClose={() => setTool(null)}
            onDone={res => { if (res.me) { setVals(p => ({ ...p, [tool === 'bleep10' ? 'Bleep test (10m)' : 'Bleep test']: res.me })); setTimeout(() => setTool('hrr-after:Bleep test'), 50) } }} />, document.body)
        : tool === 'photo' ? createPortal(
          <PhotoMeasureTool zIndex={700} tests={cat.key === 'stretches' ? cat.tests.map(t => t.name) : []} onClose={() => setTool(null)}
            onSave={(name, v) => setVals(p => ({ ...p, [name]: String(v) }))} />, document.body)
        : tool?.startsWith?.('timer:') ? createPortal(
          <VideoMeasureTool mode="timer" zIndex={700} onFile={f => { toolFile.current = f }} onClose={() => setTool(null)}
            saveLabel={v => `Use ${v}s for ${tool.slice(6).replace(/^Fixed load circuit - /, '')}`}
            onResult={v => { setVals(p => ({ ...p, [tool.slice(6)]: String(v) })); keepVideo(tool.slice(6)) }} />, document.body)
        : tool?.startsWith?.('reps:') ? createPortal(
          <PunchCountTool mode="reps" record={recNow} title={`📹 Count reps · ${tool.slice(5)}`} zIndex={700} onFile={f => { toolFile.current = f }} onClose={() => { setTool(null); setRecNow(false) }}
            onSave={({ perRound }) => {
              const name = tool.slice(5)
              // fills the first empty set, or adds a new one
              setSets(p => { const a = [...(p[name] || [''])]; const i = a.findIndex(v => v === '' || v == null); if (i >= 0) a[i] = String(perRound); else a.push(String(perRound)); return { ...p, [name]: a } })
              keepVideo(`${name} reps`)
            }} />, document.body)
        : tool && createPortal(tool === 'count'
          ? <PunchCountTool zIndex={700} record={recNow} onFile={f => { toolFile.current = f }} onClose={() => { setTool(null); setRecNow(false) }}
              onSave={({ perRound, perMinute }) => { setVals(p => ({ ...p, 'Punches per round': String(perRound), 'Punches per minute': String(perMinute) })); keepVideo('Punch count') }} />
          : <VideoMeasureTool mode={tool} record={recNow} punchType={punchPick || undefined} zIndex={700} onFile={f => { toolFile.current = f }} onClose={() => { setTool(null); setRecNow(false); setPunchPick(null) }}
              saveLabel={(v, m) => m?.mode === 'longjump' ? `Use ${v} cm for Long Jump` : tool === 'jump' ? `Use ${v} cm for Vertical Jump` : `Use ${v} ms for ${m?.punchType || 'Jab'}`}
              onResult={(v, m) => {
                const name = m?.mode === 'longjump' ? 'Long Jump (distance)' : tool === 'jump' ? 'Vertical Jump (distance)' : `${m?.punchType || 'Jab'} time (ms)`
                setVals(p => ({ ...p, [name]: String(v) }))
                keepVideo(m?.mode === 'longjump' ? 'Long jump' : tool === 'jump' ? 'Vertical jump' : `${m?.punchType || 'Jab'} speed`)
              }} />, document.body)}

        {/* Fixed load circuit: pick the colour, then one time box for it (plus any colours already filled in) */}
        {cat.key === 'fixedload' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '0 0 10px' }}>
            {cat.tests.map(t => { const colour = t.name.split(' - ').pop(); const on = (flColour || cat.tests[0]?.name) === t.name; return (
              <button key={t.name} type="button" className="btn btn-sm" onClick={() => setFlColour(t.name)}
                style={{ gap: 6, borderColor: on ? '#E6B800' : undefined, background: on ? '#E6B80022' : undefined }}>
                <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: '50%', background: ({ Red: '#E24B4A', Yellow: '#F5C542', Green: '#1D9E75', Blue: '#378ADD', Black: '#111' })[colour] || '#888', border: '1px solid #666' }} />{colour}
              </button>
            ) })}
          </div>
        )}
        <div className="ts-tests">
          {cat.tests.filter(t => cat.key !== 'fixedload' || t.name === (flColour || cat.tests[0]?.name) || (vals[t.name] !== '' && vals[t.name] != null)).filter(t => cat.key !== 'heart' || hrrShown().includes(t.name)).sort((a, b) => cat.key !== 'heart' ? 0 : hrrShown().indexOf(a.name) - hrrShown().indexOf(b.name)).map(t => {
            const b = best[t.name], l = last[t.name]
            const hint = <div className="ts-hint">{b != null ? <>Best <b>{fmtVal(b, t.unit)}</b>{l ? <> · Last {fmtVal(l.value, t.unit)} ({new Date(l.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})</> : null}</> : 'No result yet'}{lowerIsBetter(t.name) ? ' · lower is better' : ''}</div>
            if (cat.multiSet) {
              const arr = sets[t.name] || ['']
              return (
                <div key={t.name} className="ts-test">
                  <div className="ts-test-name">{t.name}</div>
                  <div className="ts-sets">
                    {arr.map((v, i) => (
                      <input key={i} type="number" inputMode="numeric" min="0" placeholder={`Set ${i + 1}`} value={v} aria-label={`${t.name} set ${i + 1}`}
                        onChange={e => setSets(p => { const a = [...(p[t.name] || [''])]; a[i] = e.target.value; return { ...p, [t.name]: a } })} />
                    ))}
                    <button type="button" className="btn btn-sm" onClick={() => setSets(p => ({ ...p, [t.name]: [...(p[t.name] || ['']), ''] }))}>+ Set</button>
                    <button type="button" className="btn btn-sm" title="Count the reps from a video" onClick={() => setTool(`reps:${t.name}`)}>📹 Count</button>
                    <button type="button" className="btn btn-sm" style={{ borderColor: '#E24B4A', color: '#FF6B6B', fontWeight: 700 }} title="Film a set now and count the reps" onClick={() => { setRecNow(true); setTool(`reps:${t.name}`) }}>● Record</button>
                  </div>
                  {hint}
                </div>
              )
            }
            if (cat.key === 'heart' && /^HRR (start|end) heart rate/.test(t.name)) {
              // Start and End heart rate side by side in one card
              if (/^HRR end/.test(t.name)) return null
              const pair = ['HRR start heart rate (bpm)', 'HRR end heart rate (bpm)']
              return (
                <div key="hrr-start-end" className="ts-test">
                  <div style={{ display: 'flex', gap: 10 }}>
                    {pair.map(nm => (
                      <div key={nm} style={{ flex: 1, minWidth: 0 }}>
                        <label className="ts-test-name" htmlFor={`ts-${nm}`}>{TEST_SHOWN_AS[nm] || nm}</label>
                        <div className="ts-one">
                          <input id={`ts-${nm}`} type="number" inputMode="numeric" step="any" value={vals[nm] ?? ''} onChange={e => setVals(p => ({ ...p, [nm]: e.target.value }))} />
                          <span>bpm</span>
                        </div>
                        {parseFloat(vals[nm]) > 0 && <div className="ts-hint" style={{ color: '#E24B4A' }}>{Math.round(parseFloat(vals[nm]) / hrMax * 100)}% of max ({hrMax})</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )
            }
            if (cat.key === 'wattbike') {
              // one card per effort: output (W) first, distance second
              const dur = t.name.replace(/ \((output|distance)\)$/, '')
              if (!/\(output\)$/.test(t.name)) return null
              const pair = [cat.tests.find(x => x.name === `${dur} (output)`), cat.tests.find(x => x.name === `${dur} (distance)`)].filter(Boolean)
              return (
                <div key={dur} className="ts-test">
                  <div className="ts-test-name">{dur}</div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {pair.map(x => (
                      <div key={x.name} style={{ flex: 1, minWidth: 120 }}>
                        <div className="ts-one">
                          <input type="number" inputMode="decimal" step="any" aria-label={x.name} placeholder={/output/.test(x.name) ? 'Output' : 'Distance'} value={vals[x.name] ?? ''} onChange={e => setVals(p => ({ ...p, [x.name]: e.target.value }))} />
                          <span>{x.unit}</span>
                        </div>
                        <div className="ts-hint">{best[x.name] != null ? <>Best <b>{fmtVal(best[x.name], x.unit)}</b></> : (/output/.test(x.name) ? 'Output' : 'Distance')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            }
            return (
              <div key={t.name} className="ts-test">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <label className="ts-test-name" htmlFor={`ts-${t.name}`} style={{ flex: 1 }}>{TEST_SHOWN_AS[t.name] || t.name}</label>
                  {(() => {
                    // ● Record now: straight into the camera for this test (set-up steps first)
                    const rec = t.name === 'Vertical Jump (distance)' || t.name === 'Long Jump (distance)' ? { label: 'Record jump now', go: () => setTool(t.name === 'Long Jump (distance)' ? 'longjump' : 'jump') }
                      : / time \(ms\)$/.test(t.name) ? { label: 'Record now', go: () => { setPunchPick(t.name.replace(/ time \(ms\)$/, '')); setTool('punch') } }
                      : t.name === 'Punches per round' || t.name === 'Punches per minute' ? { label: 'Record round', go: () => setTool('count') }
                      : null
                    return rec && <button type="button" className="btn btn-sm" style={{ whiteSpace: 'nowrap', borderColor: '#E24B4A', color: '#FF6B6B', fontWeight: 700, marginBottom: 6 }}
                      onClick={() => { setRecNow(true); rec.go() }}>● {rec.label}</button>
                  })()}
                </div>
                <div className="ts-one">
                  <input id={`ts-${t.name}`} type="number" inputMode="decimal" step="any" value={vals[t.name] ?? ''} onChange={e => setVals(p => ({ ...p, [t.name]: e.target.value }))} />
                  <span>{t.unit}</span>
                  {(() => { const m = measureFor(t.name); return m && <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }} onClick={m.go}><AppEmoji e={m.icon} /> {m.label}</button> })()}
                </div>
                {cat.key === 'heart' && /^HRR (start|end) heart rate/.test(t.name) && parseFloat(vals[t.name]) > 0 && <div className="ts-hint" style={{ color: '#E24B4A' }}>{Math.round(parseFloat(vals[t.name]) / hrMax * 100)}% of max heart rate ({hrMax})</div>}
                {hint}
              </div>
            )
          })}
        </div>
        <button type="button" className="btn btn-primary ts-save" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save results'}</button>
        {thisWeek && <div style={{ marginTop: 14 }}><TestsThisWeek sessions={thisWeek.sessions || []} junior={!!thisWeek.junior} onOpen={k => { if (k && TEST_CATEGORIES.some(c => c.key === k)) setCatKey(k) }} /></div>}
        <PbPopup pbs={pbs} who={studentName} onDone={() => { setPbs(null); onClose() }} />
      </div>
    </div>
  )
}

// ── Coach: one test, many athletes (group test days) ──
export function TestBatchModal({ onClose }) {
  const [date, setDate] = useState(todayISO())
  const [testName, setTestName] = useState(TEST_CATEGORIES[0].tests[0].name)
  const [group, setGroup] = useState('all')
  const [athletes, setAthletes] = useState([])
  const [vals, setVals] = useState({})
  const [hrrFor, setHrrFor] = useState(null)       // HR recovery test running for this athlete
  const [hrrExtra, setHrrExtra] = useState({})     // their Watt bike watts / distance from it
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [summary, setSummary] = useState(null)  // { saved, pbs: [{ who, ...pb }] }

  useEffect(() => {
    supabase.from('students').select('*, members(first_name, last_name, status)')
      .then(({ data }) => setAthletes((data || []).filter(s => !s.league_hidden && (s.is_kr || s.discipline === 'KRBA' || s.app_access) && (s.members?.status || 'active') === 'active')
        .sort((a, b) => `${a.members?.first_name} ${a.members?.last_name}`.localeCompare(`${b.members?.first_name} ${b.members?.last_name}`))))
  }, [])
  const info = TEST_CATEGORIES.flatMap(c => c.tests.map(t => ({ ...t, cat: c }))).find(t => t.name === testName)
  const q = search.trim().toLowerCase()
  const list = athletes.filter(a => (group === 'all' || (group === 'kr' ? a.is_kr : a.discipline === 'KRBA')) &&
    (!q || `${a.members?.first_name} ${a.members?.last_name}`.toLowerCase().includes(q)))
  const filled = Object.entries(vals).filter(([, v]) => v !== '' && v != null)
  const [bleepOpen, setBleepOpen] = useState(false)
  const [batchTool, setBatchTool] = useState(null)   // { a: athlete, kind, url } -- measuring tool for one athlete
  // 📹 several videos at once: upload them all, then tap each and say whose it is (opens the measuring tool with it)
  const [batchVids, setBatchVids] = useState([])      // [{ id, name, url, who }]
  const [pickFor, setPickFor] = useState(null)        // video id waiting for an athlete
  const batchVidRef = useRef(null)
  // which measuring tool fits the chosen test (same tools as the single-athlete test session)
  const toolKind = /^Vertical Jump/.test(testName) ? 'jump' : /^Long Jump/.test(testName) ? 'longjump'
    : / time \(ms\)$/.test(testName) ? 'punch' : /^Punches per/.test(testName) ? 'count'
    : /^Fixed load circuit/.test(testName) ? 'timer' : info?.cat?.key === 'stretches' ? 'photo'
    : info?.cat?.multiSet ? 'reps' : /^HRR % \(after /.test(testName) ? 'hrr-after' : null
  const toolIcon = { jump: '📹', longjump: '📹', punch: '📹', count: '📹', timer: '📹', reps: '📹', photo: '📷', 'hrr-after': '❤️' }[toolKind]
  const setFor = (id, v) => setVals(p => ({ ...p, [id]: v == null ? '' : String(v) }))

  async function saveAll() {
    setSaving(true)
    const pbs = []; let saved = 0; const errs = []
    for (const [id, v] of filled) {
      const a = athletes.find(x => x.id === id)
      const h = testName === 'Heart Rate Recovery (1 min)' ? hrrExtra[id] : null
      const pct = h && h.start && h.end ? Math.round(((parseFloat(h.start) - parseFloat(h.end)) / parseFloat(h.start)) * 1000) / 10 : null
      const extra = h ? { ...(h.start ? { 'HRR start heart rate (bpm)': h.start } : {}), ...(h.end ? { 'HRR end heart rate (bpm)': h.end } : {}), ...(pct != null && !isNaN(pct) ? { 'HRR % (Watt bike 1 min)': pct } : {}), ...(h.watts ? { 'HRR Watt bike watts (1 min)': h.watts } : {}), ...(h.dist ? { 'HRR Watt bike distance (1 min)': h.dist } : {}) } : {}
      const { error, pbs: p } = await saveTestResults(id, date, { [testName]: v, ...extra })
      if (error) errs.push(`${a?.members?.first_name}: ${error.message}`)
      else { saved++; p.forEach(pb => pbs.push({ ...pb, who: `${a?.members?.first_name} ${a?.members?.last_name}` })) }
    }
    setSaving(false)
    if (errs.length) alert('Some results could not be saved:\n' + errs.join('\n'))
    setSummary({ saved, pbs }); setVals({}); setHrrExtra({})
    if (pbs.length && navigator.vibrate) navigator.vibrate([20, 40, 20])
  }

  return (
    <div className="ts-backdrop" onClick={onClose}>
      <div className="ts-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Group test entry">
        <div className="ts-head">
          <div><b>📋 Group test entry</b><div className="ts-sub">One test, many athletes</div></div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        {summary ? (
          <div className="ts-summary">
            <div style={{ fontSize: 15, fontWeight: 700 }}>✓ Saved {summary.saved} result{summary.saved === 1 ? '' : 's'} · {testName}</div>
            {summary.pbs.length > 0 ? (
              <>
                <div className="ts-label" style={{ marginTop: 10 }}>🏆 NEW PBS ({summary.pbs.length})</div>
                {summary.pbs.map(p => <div key={p.who} className="pb-pop-row"><b>{p.who}</b> {fmtVal(p.value, p.unit)} <span>(was {fmtVal(p.previous, p.unit)})</span></div>)}
              </>
            ) : <div className="ts-hint" style={{ marginTop: 6 }}>No new PBs this time.</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setSummary(null)}>Enter another test</button>
              <button type="button" className="btn" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : <>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}><label className="ts-label" htmlFor="tb-date">DATE</label>
              <input id="tb-date" type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} className="ts-input" /></div>
            <div style={{ flex: 2 }}><label className="ts-label" htmlFor="tb-test">TEST</label>
              <select id="tb-test" value={testName} onChange={e => { setTestName(e.target.value); setVals({}) }} className="ts-input">
                {[...TEST_CATEGORIES].sort((a, b) => a.label.localeCompare(b.label)).map(c => <optgroup key={c.key} label={`${c.icon} ${c.label}`}>{c.tests.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>)}
              </select></div>
          </div>
          <div style={{ display: 'flex', gap: 6, margin: '8px 0' }}>
            {[['all', 'All athletes'], ['kr', 'KR'], ['krba', 'KRBA']].map(([k, l]) => <button key={k} type="button" className={`btn btn-sm${group === k ? ' btn-primary' : ''}`} onClick={() => setGroup(k)}>{l}</button>)}
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…" className="ts-input" style={{ flex: 1, height: 32 }} aria-label="Search athletes" />
          </div>
          <div className="ts-hint" style={{ marginBottom: 6 }}>Fill in just the athletes who did it · unit: {info?.unit}{lowerIsBetter(testName) ? ' · lower is better' : ''}{info?.cat?.multiSet ? ' · best 60s set' : ''}</div>
          {testName === 'Heart Rate Recovery (1 min)' && (
            <div className="ts-hint" style={{ marginBottom: 8 }}>❤️ One at a time on the Watt bike: tap ❤️ next to an athlete to run their test from their live heart rate.</div>
          )}
          {hrrFor && createPortal(
            <HrrTestTool zIndex={700} mode="coach" studentId={hrrFor.id} studentName={`${hrrFor.members?.first_name || ''} ${hrrFor.members?.last_name || ''}`.trim()} onClose={() => setHrrFor(null)}
              onResult={r => { setVals(p => ({ ...p, [hrrFor.id]: String(r.hrr) })); setHrrExtra(p => ({ ...p, [hrrFor.id]: { ...(p[hrrFor.id] || {}), start: r.peak != null ? String(r.peak) : '', end: r.end != null ? String(r.end) : '', watts: r.watts, dist: r.dist } })) }} />, document.body)}
          {toolKind && (
            <div className="ts-hint" style={{ marginBottom: 8 }}>{toolIcon} Tap {toolIcon} next to an athlete to {toolKind === 'photo' ? 'measure from a photo' : toolKind === 'hrr-after' ? 'run their 1 min HR recovery (standing)' : 'measure from a video'} -- the result fills in their box.</div>
          )}
          {batchTool && createPortal((() => {
            const { a, kind, url } = batchTool, who = `${a.members?.first_name || ''} ${a.members?.last_name || ''}`.trim(), close = () => setBatchTool(null)
            if (kind === 'photo') return <PhotoMeasureTool zIndex={700} tests={[testName]} onClose={close} onSave={(name, v) => setFor(a.id, v)} />
            if (kind === 'count') return <PunchCountTool zIndex={700} onClose={close} onSave={({ perRound, perMinute }) => setFor(a.id, testName === 'Punches per minute' ? perMinute : perRound)} />
            if (kind === 'reps') return <PunchCountTool mode="reps" title={`📹 Count reps · ${who} · ${testName}`} zIndex={700} onClose={close} onSave={({ perRound }) => setFor(a.id, perRound)} />
            if (kind === 'timer') return <VideoMeasureTool mode="timer" initialUrl={url || null} zIndex={700} onClose={close} saveLabel={v => `Use ${v}s for ${who}`} onResult={v => setFor(a.id, v)} />
            if (kind === 'hrr-after') return <HrrTestTool zIndex={700} variant="recovery" afterTest={testName.replace(/^HRR % \(after /, '').replace(/\)$/, '')} mode="coach" studentId={a.id} studentName={who} onClose={close} onResult={r => setFor(a.id, r.pct)} />
            return <VideoMeasureTool mode={kind} initialUrl={url || null} zIndex={700} onClose={close}
              saveLabel={(v, m) => kind === 'punch' ? `Use ${v} ms for ${who}` : `Use ${v} cm for ${who}`}
              onResult={(v, m) => { if (kind !== 'punch' || !m?.punchType || testName.startsWith(m.punchType)) setFor(a.id, v); else alert(`That measured a ${m.punchType} -- this list is ${testName}.`) }} />
          })(), document.body)}
          {testName.startsWith('Bleep test') && (
            <button type="button" className="ts-measure-btn" style={{ marginBottom: 8 }} onClick={() => setBleepOpen(true)}>▶ Run the {testName === 'Bleep test (10m)' ? '10 m' : '20 m'} bleep test for a group</button>
          )}
          {bleepOpen && createPortal(
            <BleepTestPlayer zIndex={700} course={testName === 'Bleep test (10m)' ? 10 : 20} onClose={() => setBleepOpen(false)}
              candidates={list.map(a => ({ id: a.id, name: `${a.members?.first_name || ''} ${a.members?.last_name || ''}`.trim() }))}
              onDone={res => setVals(p => ({ ...p, ...res }))} />, document.body)}
          {toolKind && toolIcon === '📹' && (
            <div className="ts-batch-vids">
              <input ref={batchVidRef} type="file" accept="video/*" multiple hidden onChange={e => {
                const files = Array.from(e.target.files || []); e.target.value = ''
                setBatchVids(v => [...v, ...files.map((f, i) => ({ id: `${Date.now()}_${i}`, name: f.name, url: URL.createObjectURL(f), who: null }))])
              }} />
              <button type="button" className="ts-measure-btn" onClick={() => batchVidRef.current?.click()}>📹 Upload several videos</button>
              {batchVids.length > 0 && <div className="ts-batch-vidlist">
                {batchVids.map((v, n) => {
                  const who = v.who ? athletes.find(x => x.id === v.who) : null
                  return (
                    <button key={v.id} type="button" className={`ts-vidchip${who ? ' done' : ''}${pickFor === v.id ? ' on' : ''}`}
                      onClick={() => who ? setBatchTool({ a: who, kind: toolKind, url: v.url }) : setPickFor(p => p === v.id ? null : v.id)}>
                      🎞 Video {n + 1}{who ? ` · ${who.members?.first_name}` : ' · whose?'}
                    </button>
                  )
                })}
              </div>}
              {pickFor && <div className="ts-batch-pick">Tap the athlete in this video:
                <div className="ts-batch-picklist">{list.map(a => <button key={a.id} type="button" onClick={() => { setBatchVids(v => v.map(x => x.id === pickFor ? { ...x, who: a.id } : x)); const url = batchVids.find(x => x.id === pickFor)?.url; setPickFor(null); setBatchTool({ a, kind: toolKind, url }) }}>{a.members?.first_name} {a.members?.last_name}</button>)}</div>
              </div>}
            </div>
          )}
          <div className="ts-batch">
            {list.map(a => (
              <label key={a.id} className="ts-batch-row">
                <span>{a.members?.first_name} {a.members?.last_name}</span>
                {testName === 'Heart Rate Recovery (1 min)' && <>
                  <button type="button" className="btn btn-sm" onClick={e => { e.preventDefault(); setHrrFor(a) }} title="Run their HR recovery test">❤️</button>
                  {/* start + end heart rate (typed or from the ❤️ test) -- HRR worked out from them */}
                  {['start', 'end'].map(k => (
                    <input key={k} type="number" inputMode="numeric" placeholder={k === 'start' ? 'Start' : 'End'} aria-label={`${a.members?.first_name} ${k} heart rate`}
                      value={hrrExtra[a.id]?.[k] ?? ''} style={{ width: 58 }} className="ts-input"
                      onChange={e => { const v = e.target.value; setHrrExtra(p => { const cur = { ...(p[a.id] || {}), [k]: v }; const st = parseFloat(cur.start), en = parseFloat(cur.end); if (!isNaN(st) && !isNaN(en)) setVals(q => ({ ...q, [a.id]: String(st - en) })); return { ...p, [a.id]: cur } }) }} />
                  ))}
                </>}
                {toolKind && <button type="button" className="btn btn-sm ts-batch-tool" title="Measure for this athlete" onClick={e => { e.preventDefault(); setBatchTool({ a, kind: toolKind }) }}>{toolIcon}</button>}
                <input type="number" inputMode="decimal" step="any" value={vals[a.id] ?? ''} onChange={e => setVals(p => ({ ...p, [a.id]: e.target.value }))} aria-label={`${a.members?.first_name} ${a.members?.last_name}`} />
              </label>
            ))}
            {list.length === 0 && <div className="ts-hint">No athletes match.</div>}
          </div>
          <button type="button" className="btn btn-primary ts-save" disabled={saving || !filled.length} onClick={saveAll}>{saving ? 'Saving…' : `Save all (${filled.length})`}</button>
        </>}
      </div>
    </div>
  )
}
