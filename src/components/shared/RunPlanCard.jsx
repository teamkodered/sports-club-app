import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'
import { RUN_PLANS, PLAN_FAMILIES, AGE_BANDS, NEXT_PLAN, bandForDob, planFor, bandOk, sessionText, stepText, boutStart, mondayOf, weekOf } from '../../lib/runPlans.js'
import RunPlayer from './RunPlayer.jsx'

// 🏃 My running plan (Dec 2026): choose a plan (General cycle / Bout plan / Weight cut, 1·2·3, a version for every
// age), see this week's runs, ▶ start a guided run or ✓ tick it, and the next block is suggested when one ends.
// Athletes choose freely; coaches can set it for them. Bout plans count back from a bout on the calendar.
const GOLD = '#F5C542'
const iso = d => d.toISOString().slice(0, 10)
const fmtD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : ''
const H = ({ children, c = GOLD, size = 20 }) => <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: size, color: c, lineHeight: 1.05 }}>{children}</div>

export default function RunPlanCard({ studentId, studentName, dob, mode = 'athlete', onSaveRun }) {
  const [rp, setRp] = useState(undefined)        // the saved plan (null = none)
  const [bouts, setBouts] = useState([])
  const [picker, setPicker] = useState(false)
  const [playing, setPlaying] = useState(null)   // { r, idx }
  const [msg, setMsg] = useState('')
  const today = iso(new Date())
  const load = async () => {
    const [{ data: ap }, { data: fa }] = await Promise.all([
      supabase.from('athlete_profiles').select('run_plan').eq('student_id', studentId).maybeSingle(),
      supabase.from('fixture_athletes').select('fixtures(id, title, date, end_date)').eq('student_id', studentId),
    ])
    setRp(ap?.run_plan || null)
    setBouts((fa || []).map(x => x.fixtures).filter(f => f && (f.end_date || f.date) >= today).sort((a, b) => a.date.localeCompare(b.date)))
  }
  useEffect(() => { if (studentId) load() }, [studentId]) // eslint-disable-line react-hooks/exhaustive-deps
  async function save(next) {
    setRp(next)
    const { error } = await supabase.from('athlete_profiles').upsert({ student_id: studentId, run_plan: next }, { onConflict: 'student_id' })
    if (error) { setMsg('Could not save: ' + error.message); load() }
  }
  const plan = useMemo(() => rp?.key ? planFor(rp.key, rp.band) : null, [rp?.key, rp?.band])
  const wk = rp ? weekOf(rp) : 1
  const finished = plan && wk > plan.weeks
  const notYet = plan && wk < 1
  const week = plan && !finished ? plan.sched[Math.max(0, wk - 1)] : null
  const doneKey = idx => `w${Math.max(1, wk)}r${idx}`
  async function tick(idx, extra) {
    const k = doneKey(idx), done = { ...(rp.done || {}) }
    if (done[k] && !extra) delete done[k]; else done[k] = today
    await save({ ...rp, done })
  }
  async function finishRun(r, idx, res) {
    setPlaying(null)
    if (res.early && res.done < 2) return   // ended straight away -- nothing to save
    await tick(idx, true)
    const minutes = Math.round(res.secs / 60)
    onSaveRun?.({ category: 'Plan run', type: `${plan.name} (${plan.sub})`, test: `${r.name} · week ${wk}`, sets: [`${minutes} min`, ...(res.km ? [`${res.km} km`] : []), ...(res.early ? [`stopped ${res.done}/${res.of}`] : [])], plan: { key: plan.key, week: wk, run: idx }, minutes, distance_km: res.km || null, bike: !!r.bike })
    setMsg(`✓ ${r.name} saved${res.km ? ` · ${res.km} km` : ''} · ${minutes} min`)
  }

  if (rp === undefined) return null
  const card = { background: '#14181C', border: `1px solid ${GOLD}66`, borderRadius: 12, padding: 12, marginBottom: 10, color: '#F2F2F2' }
  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <H size={18}>🏃 {mode === 'coach' ? 'RUNNING PLAN' : 'MY RUNNING PLAN'}</H>
          {plan && <div style={{ fontSize: 13, marginTop: 2 }}><b>{plan.name}</b> · {plan.sub} <span style={{ color: '#9A9A9A' }}>· {AGE_BANDS.find(b => b[0] === rp.band)?.[1]}{rp.setBy === 'coach' ? ' · set by coach' : ''}</span></div>}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => setPicker(true)}>{plan ? 'Change' : 'Choose a plan'}</button>
      </div>
      {msg && <div style={{ fontSize: 12, color: '#22B14C', marginTop: 6 }}>{msg}</div>}

      {!plan && <p style={{ fontSize: 13, color: '#9A9A9A', margin: '8px 0 0' }}>Pick a plan and follow it week by week -- start each run here and it's saved when you finish.</p>}

      {plan && rp.boutDate && <div style={{ fontSize: 12, color: '#FF6B6B', marginTop: 6 }}>🥊 {rp.boutTitle || 'Bout'} · {fmtD(rp.boutDate)}{rp.boutDate >= today ? ` · ${Math.ceil((new Date(rp.boutDate) - new Date(today)) / 864e5)} days` : ''}</div>}

      {notYet && <p style={{ fontSize: 13, color: '#D8D8D8', margin: '8px 0 0' }}>Starts {fmtD(rp.start)} (week 1 of {plan.weeks}). Until then, keep your normal training.</p>}

      {finished && (() => {
        const nk = NEXT_PLAN[plan.key], np = nk && RUN_PLANS.find(p => p.key === nk)
        return (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>🎉 {plan.name} done!</div>
            {np && <button type="button" onClick={() => save({ key: np.key, band: rp.band, start: mondayOf(today), setBy: mode, setAt: today, done: {}, history: [...(rp.history || []), { key: plan.key, start: rp.start, end: today }] })}
              style={{ marginTop: 8, width: '100%', height: 46, border: 'none', borderRadius: 10, background: GOLD, color: '#0A0A0A', fontWeight: 900, fontSize: 15, cursor: 'pointer' }}>▶ Start next: {np.name} ({np.sub})</button>}
          </div>
        )
      })()}

      {week && !notYet && (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A' }}>WEEK {wk} OF {plan.weeks}{plan.bout && wk === plan.weeks ? ' · FIGHT WEEK' : ''}</span>
            <span style={{ flex: 1, height: 4, background: '#2A3138', borderRadius: 2 }}><span style={{ display: 'block', height: 4, width: `${Math.min(100, wk / plan.weeks * 100)}%`, background: GOLD, borderRadius: 2 }} /></span>
          </div>
          {week.map((r, idx) => {
            const d = rp.done?.[doneKey(idx)]
            return (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 10, marginBottom: 6, background: '#0F1317', border: `1px solid ${d ? '#22B14C' : '#2A3138'}` }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 800 }}>{d ? '✓ ' : ''}Run {idx + 1} · {r.name}{r.bike ? ' 🚴' : ''}</div>
                  <div style={{ fontSize: 14, color: '#D8D8D8', lineHeight: 1.4 }}>{r.steps.map((st, k) => <span key={k} style={{ display: 'block' }}>• {stepText(st)}</span>)}{r.bike ? <span style={{ display: 'block' }}>• on the bike</span> : null}{r.note ? <span style={{ display: 'block', color: '#9A9A9A', fontSize: 12 }}>{r.note}</span> : null}</div>
                  {d && <div style={{ fontSize: 11, color: '#22B14C' }}>Done {fmtD(d)}</div>}
                </div>
                {!d && <button type="button" onClick={() => setPlaying({ r, idx })} style={{ height: 40, padding: '0 12px', border: 'none', borderRadius: 8, background: '#22B14C', color: '#0A0A0A', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap' }}>▶ Start</button>}
                <button type="button" title={d ? 'Undo' : 'Done without the timer'} onClick={() => tick(idx)} style={{ height: 40, width: 40, borderRadius: 8, border: `1px solid ${d ? '#22B14C' : '#3A4148'}`, background: 'none', color: d ? '#22B14C' : '#9A9A9A', cursor: 'pointer' }}>{d ? '↺' : '✓'}</button>
              </div>
            )
          })}
          {plan.note && <div style={{ fontSize: 11, color: '#9A9A9A', marginTop: 2 }}>ℹ️ {plan.note}</div>}
        </div>
      )}

      {picker && <PlanPicker studentId={studentId} dob={dob} cur={rp} bouts={bouts} mode={mode} onClose={() => setPicker(false)}
        onPick={async next => { setPicker(false); await save({ ...next, done: {}, setBy: mode, setAt: today, history: rp?.key ? [...(rp.history || []), { key: rp.key, start: rp.start, end: today }] : (rp?.history || []) }); load() }}
        onStop={async () => { setPicker(false); await save(null) }} />}
      {playing && <RunPlayer session={playing.r} title={`${plan.name} · week ${wk} · run ${playing.idx + 1}${studentName ? ` · ${studentName}` : ''}`} studentId={studentId}
        onClose={() => setPlaying(null)} onFinish={res => finishRun(playing.r, playing.idx, res)} />}
    </div>
  )
}

function PlanPicker({ studentId, dob, cur, bouts, mode, onPick, onClose, onStop }) {
  const [band, setBand] = useState(cur?.band || bandForDob(dob))
  const [fam, setFam] = useState(cur?.key ? RUN_PLANS.find(p => p.key === cur.key)?.family || 'general' : 'general')
  const [boutFor, setBoutFor] = useState(null)   // plan waiting for a bout date
  const [openWeeks, setOpenWeeks] = useState(null)   // which plan's weeks are open (only one)
  const [newDate, setNewDate] = useState(''), [newTitle, setNewTitle] = useState(''), [busy, setBusy] = useState(false)
  const today = iso(new Date())
  const nextBout = bouts[0]
  const weeksTo = d => Math.ceil((new Date(mondayOf(d) + 'T12:00:00') - new Date(mondayOf(today) + 'T12:00:00')) / (7 * 864e5)) + 1
  const suggestBout = d => { const w = weeksTo(d); return w >= 8 ? 'bout1' : w >= 4 ? 'bout2' : 'bout3' }
  const list = RUN_PLANS.filter(p => p.family === fam && bandOk(p, band))
  async function pickBout(p, date, title) {
    onPick({ key: p.key, band, start: boutStart(p, date), boutDate: date, boutTitle: title || 'Bout' })
  }
  async function addBout(p) {
    if (!newDate) return
    setBusy(true)
    const { error } = await supabase.rpc('kc_add_my_bout', { p_student: studentId, p_date: newDate, p_title: newTitle || 'Bout' })
    setBusy(false)
    if (error) { alert('Could not add the bout: ' + error.message); return }
    pickBout(p, newDate, newTitle || 'Bout')
  }
  const chip = (on, c = GOLD) => ({ padding: '7px 12px', borderRadius: 16, border: `1px solid ${on ? c : '#3A4148'}`, background: on ? c + '22' : 'transparent', color: on ? c : '#D8D8D8', fontWeight: 800, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' })
  return createPortal(
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1700, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto', background: '#14181C', border: `2px solid ${GOLD}`, borderBottom: 'none', borderRadius: '16px 16px 0 0', padding: '16px 14px calc(16px + env(safe-area-inset-bottom, 0px))', color: '#F2F2F2' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1 }}><H>🏃 CHOOSE A RUNNING PLAN</H></div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        {mode === 'coach' && <p style={{ fontSize: 12, color: '#9A9A9A', margin: '6px 0 0' }}>You're setting this for the athlete -- it shows as "set by coach".</p>}
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A', margin: '12px 0 6px' }}>AGE</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{AGE_BANDS.map(([k, l]) => <button key={k} type="button" style={chip(band === k)} onClick={() => setBand(k)}>{l}{k === bandForDob(dob) ? ' ✓' : ''}</button>)}</div>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#9A9A9A', margin: '12px 0 6px' }}>GOAL</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{PLAN_FAMILIES.map(([k, l, c]) => <button key={k} type="button" style={chip(fam === k, c)} onClick={() => { setFam(k); setBoutFor(null) }}>{l}</button>)}</div>
        {fam === 'weight' && band === 'u13' && <p style={{ fontSize: 13, color: '#9A9A9A' }}>Weight cut plans are for 14 and over.</p>}
        {fam === 'bout' && nextBout && <p style={{ fontSize: 12, color: '#FF6B6B', margin: '10px 0 0' }}>🥊 Next on your calendar: {nextBout.title || 'Bout'} · {fmtD(nextBout.date)} ({weeksTo(nextBout.date)} weeks) -- best fit: <b>{RUN_PLANS.find(p => p.key === suggestBout(nextBout.date))?.name}</b></p>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
          {list.map(p => {
            const pf = planFor(p.key, band)
            const best = fam === 'bout' && nextBout && suggestBout(nextBout.date) === p.key
            const isCur = cur?.key === p.key
            return (
              <div key={p.key} style={{ border: `1px solid ${best ? '#FF6B6B' : isCur ? GOLD : '#2A3138'}`, borderRadius: 12, padding: 12, background: '#0F1317' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <H size={19} c="#F2F2F2">{p.name}</H><span style={{ color: GOLD, fontWeight: 800, fontSize: 13 }}>{p.sub}</span>
                  {best && <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 800, color: '#FF6B6B' }}>BEST FIT</span>}
                  {isCur && !best && <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 800, color: GOLD }}>CURRENT</span>}
                </div>
                <div style={{ fontSize: 12, color: '#9A9A9A', margin: '2px 0 4px' }}>{p.weeks} weeks · {pf.sched[0].length} runs a week{p.bout && pf.sched[0].length === 4 ? ' (Run 4 is an easy steady run)' : ''}</div>
                <div style={{ fontSize: 13, color: '#D8D8D8' }}><b>Best for:</b> {p.bestFor}</div>
                {/* one list open at a time -- opening another closes this one */}
                <details style={{ marginTop: 6 }} open={openWeeks === p.key}><summary style={{ fontSize: 14, color: GOLD, cursor: 'pointer' }}
                  onClick={e => { e.preventDefault(); const opening = openWeeks !== p.key; setOpenWeeks(opening ? p.key : null); if (opening) { const card = e.currentTarget.closest('details')?.parentElement; setTimeout(() => card?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) } }}>See the weeks</summary>
                  {pf.sched.map((w, i) => (
                    <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid #1F252B' }}>
                      <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 18, color: p.bout && i === pf.sched.length - 1 ? '#FF6B6B' : GOLD }}>{p.bout ? (i === pf.sched.length - 1 ? 'FIGHT WEEK' : `${pf.sched.length - 1 - i} WEEKS TO GO`) : `WEEK ${i + 1}`}</div>
                      {w.map((r, j) => (
                        <div key={j} style={{ display: 'grid', gridTemplateColumns: '58px 1fr', gap: 8, padding: '5px 0', fontSize: 15, lineHeight: 1.4 }}>
                          <b style={{ color: '#F2F2F2' }}>Run {j + 1}</b>
                          <span style={{ color: '#D8D8D8' }}><b style={{ color: '#F2F2F2' }}>{r.name}{r.bike ? ' 🚴' : ''}</b><br />{r.steps.map((st, k) => <span key={k} style={{ display: 'block' }}>• {stepText(st)}</span>)}{r.gap ? <span style={{ display: 'block', color: '#9A9A9A' }}>{r.gap}s between sets</span> : null}{r.note ? <span style={{ display: 'block', color: '#9A9A9A', fontSize: 13 }}>{r.note}</span> : null}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </details>
                {boutFor === p.key ? (
                  <div style={{ marginTop: 8, padding: 10, borderRadius: 10, border: '1px solid #FF6B6B55' }}>
                    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>Which bout? The plan counts back so fight week lands on it.</div>
                    {bouts.map(b => <button key={b.id} type="button" onClick={() => pickBout(p, b.date, b.title)} style={{ ...chip(false, '#FF6B6B'), display: 'block', width: '100%', textAlign: 'left', marginBottom: 6 }}>🥊 {b.title || 'Bout'} · {fmtD(b.date)} ({weeksTo(b.date)} weeks)</button>)}
                    <div style={{ fontSize: 12, color: '#9A9A9A', margin: '6px 0 4px' }}>Not on the calendar? Add it (it goes on the calendar too):</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <input type="date" min={today} value={newDate} onChange={e => setNewDate(e.target.value)} style={{ flex: '1 1 140px' }} />
                      <input type="text" placeholder="Event / opponent (optional)" value={newTitle} onChange={e => setNewTitle(e.target.value)} style={{ flex: '2 1 180px' }} />
                      <button type="button" className="btn btn-primary btn-sm" disabled={!newDate || busy} onClick={() => addBout(p)}>{busy ? 'Adding…' : 'Add & start'}</button>
                    </div>
                    {newDate && weeksTo(newDate) < p.weeks && <div style={{ fontSize: 11, color: '#EF9F27', marginTop: 4 }}>Only {weeksTo(newDate)} weeks away -- you'll join at week {p.weeks - weeksTo(newDate) + 1}.</div>}
                  </div>
                ) : (
                  <button type="button" onClick={() => p.bout ? setBoutFor(p.key) : onPick({ key: p.key, band, start: mondayOf(today) })}
                    style={{ marginTop: 8, width: '100%', height: 42, border: 'none', borderRadius: 10, background: GOLD, color: '#0A0A0A', fontWeight: 900, fontSize: 14, cursor: 'pointer' }}>
                    {p.bout ? 'Choose · set the bout date' : `Start ${p.name}`}</button>
                )}
              </div>
            )
          })}
        </div>
        {cur?.key && <button type="button" className="btn btn-sm" style={{ marginTop: 12 }} onClick={onStop}>Stop following a plan</button>}
      </div>
    </div>, document.body)
}
