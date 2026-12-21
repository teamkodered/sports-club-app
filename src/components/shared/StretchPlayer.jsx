import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import StretchFigure, { hasStretchFigure } from './StretchFigures.jsx'

// ▶ Follow along (Dec 2026): plays a stretch flow one card per stretch, in order.
// Runs its own 40s on / 20s off timer (from the flow's timing text) with 3-2-1 beeps,
// but the athlete can press Next / Back or swipe at any time. "(left and right)"
// stretches become two cards. Images: drop a file in STRETCH_IMG when ready.
let ctx = null
function beep(freq = 880, ms = 160, vol = 0.35) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'square'; o.frequency.value = freq; g.gain.value = vol
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + ms / 1000)
  } catch { /* no sound */ }
  try { navigator.vibrate?.(ms) } catch { /* */ }
}
const goBeep = () => beep(1320, 450, 0.45)
const restBeep = () => beep(520, 350, 0.4)
const tick = () => beep(880, 120, 0.3)

// Short coaching cue per stretch (base name, without the side)
export const STRETCH_CUES = {
  'Sumo stretch': 'Feet wide, toes out. Sink the hips, elbows push the knees out, chest up.',
  'Side lunge stretch': 'Bend one knee, other leg straight with toes up. Hips back, back flat.',
  'Lunge stretch': 'Back knee down, front knee over the ankle. Push the hips forward and down.',
  'Standing - Feet apart toe-touch': 'Legs wide and straight. Fold from the hips and reach for one foot.',
  'Box Splits Stretch': 'Legs out to the sides, hands on the floor. Let the hips sink slowly.',
  'Box Splits Stretch forward and backward': 'From box splits, walk the hands forward to the chest, then lean back up.',
  'Front Splits': 'Square the hips. Slide the front heel forward, back knee straight behind. Hands for support.',
  'Standing toe-touch stretch': 'Feet together, knees soft. Let the head and arms hang, breathe out to go lower.',
  'Seated toe-touch stretch': 'Legs together and straight. Long back, reach for the toes.',
  'Seated splits forward': 'Legs wide. Walk the hands forward, keep the back long.',
  'Seated splits': 'Legs wide. Turn to one leg and reach along it, chest towards the knee.',
  'Butterfly stretch': 'Soles together, heels close. Sit tall, let the knees drop. Elbows can press gently.',
  'Teddy bear stretch': 'Sit, hold one foot and pull the leg up towards the chest, knee bent.',
  'Frog Splits': 'On all fours, knees wide, ankles in line with the knees. Sink the hips back.',
  'Frog Splits forward': 'From frog, slide the hips forward towards the floor.',
  'Frog Splits backward': 'From frog, push the hips back towards the heels.',
  'Extended frog': 'One knee out in frog, the other leg straight out to the side.',
  'Pigeon Stretch': 'Front shin across the body, back leg long behind. Square the hips, fold forward.',
  'King pigeon stretch': 'From pigeon, bend the back knee and reach back for the foot. Chest up.',
  'Look up neck stretch': 'Sit or stand tall. Slowly tip the head back and look at the ceiling.',
  'Look down neck stretch': 'Chin to the chest. Let the head hang, shoulders relaxed.',
  'Head tilt': 'Ear towards the shoulder. Keep the other shoulder down.',
  'Head rotation': 'Turn the head slowly to look over the shoulder. Hold, then the other side.',
  'Arms in front tank stretch': 'Link the hands, push the arms forward and round the upper back.',
  'Arm across the body': 'Pull one straight arm across the chest with the other forearm.',
  'Hand down the back': 'Reach one hand over and down the back, other hand pushes the elbow gently.',
  'Kneel over hands in forearm stretch': 'Kneel, hands flat with fingers back to the knees. Lean back slowly.',
  'Kneel over reach through shoulder stretch': 'On all fours, thread one arm under the other and rest the shoulder down.',
  'Spiderman lunge rotation and reach both directions': 'Deep lunge, hand inside the front foot. Rotate and reach the other arm to the sky.',
}
// Images per stretch (base name -> url in /public). Empty for now; cards show the timer instead.
export const STRETCH_IMG = {}

function sidesFor(name) {
  const m = name.match(/^(.*?)\s*\((left in front and right in front|left and right)\)\s*$/i)
  if (!m) return [{ base: name.trim(), label: name.trim(), side: '' }]
  const base = m[1].trim()
  const s = /in front/i.test(m[2]) ? ['Left in front', 'Right in front'] : ['Left', 'Right']
  return s.map(side => ({ base, label: base, side }))
}
export function stretchSteps(flow) {
  return (flow?.stretches || []).flatMap(sidesFor)
}
function timingOf(flow) {
  const m = String(flow?.timing || '').match(/(\d+)\s*seconds?\s*on\s*(\d+)\s*seconds?\s*off/i)
  return m ? { on: +m[1], off: +m[2] } : { on: 40, off: 20 }
}

export default function StretchPlayer({ flow, colour = '#E6B800', onFinish, onClose }) {
  const steps = useMemo(() => stretchSteps(flow), [flow])
  const { on, off } = timingOf(flow)
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState('ready')   // ready | work | rest | done
  const [left, setLeft] = useState(on)
  const [paused, setPaused] = useState(false)
  const wake = useRef(null), touch = useRef(null)
  const st = steps[i], nextSt = steps[i + 1]

  useEffect(() => { (async () => { try { wake.current = await navigator.wakeLock?.request('screen') } catch { /* */ } })(); return () => { try { wake.current?.release() } catch { /* */ } } }, [])
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o } }, [])

  function work(n) { if (n >= steps.length) { setPhase('done'); goBeep(); setTimeout(goBeep, 400); return } setI(n); setPhase('work'); setLeft(on); setPaused(false); goBeep() }
  function rest() { if (i + 1 >= steps.length || off <= 0) { work(i + 1); return } setPhase('rest'); setLeft(off); restBeep() }
  const next = () => work(phase === 'ready' ? 0 : i + 1)
  const back = () => { if (phase === 'done') { work(steps.length - 1); return } if (phase === 'rest') { work(i); return } work(Math.max(0, i - 1)) }

  useEffect(() => {
    if ((phase !== 'work' && phase !== 'rest') || paused) return
    const id = setInterval(() => {
      setLeft(l => {
        const n = l - 1
        if (n <= 3 && n >= 1) tick()
        if (n <= 0) { setTimeout(() => (phase === 'work' ? rest() : work(i + 1)), 0); return 0 }
        return n
      })
    }, 1000)
    return () => clearInterval(id)
  }, [phase, paused, i]) // eslint-disable-line react-hooks/exhaustive-deps

  const show = phase === 'rest' ? nextSt : st
  const total = phase === 'work' ? on : off
  const pct = phase === 'work' || phase === 'rest' ? Math.max(0, Math.min(1, left / (total || 1))) : 1
  const R = 70, C = 2 * Math.PI * R
  const img = show && STRETCH_IMG[show.base]
  const fig = !img && show && hasStretchFigure(show.base)
  const art = img || fig
  const btn = { flex: 1, padding: '14px 8px', borderRadius: 12, border: '1px solid #333', background: '#1B1F24', color: '#F2F2F2', fontWeight: 800, fontSize: 15, cursor: 'pointer' }

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`${flow.label} follow along`}
      onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}
      onTouchStart={e => { touch.current = e.touches[0].clientX }}
      onTouchEnd={e => { const s = touch.current; touch.current = null; if (s == null || phase === 'done') return; const dx = e.changedTouches[0].clientX - s; if (dx < -60) next(); else if (dx > 60 && phase !== 'ready') back() }}
      style={{ position: 'fixed', inset: 0, zIndex: 500, background: '#0B0D10', color: '#F2F2F2', display: 'flex', flexDirection: 'column', padding: 'max(14px, env(safe-area-inset-top)) 16px max(16px, env(safe-area-inset-bottom))', boxSizing: 'border-box' }}>
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1, fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, textTransform: 'uppercase', color: colour, letterSpacing: 1 }}>{flow.label}</div>
        <button type="button" aria-label="Close" onClick={() => { if (phase === 'ready' || phase === 'done' || window.confirm('End this stretch flow? It will not be saved.')) onClose?.() }}
          style={{ background: 'none', border: 'none', color: '#9A9A9A', fontSize: 24, padding: '4px 8px', cursor: 'pointer' }}>✕</button>
      </div>
      {/* progress dots */}
      <div style={{ display: 'flex', gap: 3, margin: '8px 0 4px' }}>
        {steps.map((_, k) => <div key={k} style={{ flex: 1, height: 4, borderRadius: 2, background: phase === 'done' || k < i || (k === i && phase === 'rest') ? colour : k === i && phase === 'work' ? `${colour}99` : '#2A2F36' }} />)}
      </div>

      {phase === 'done' ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
          <div style={{ fontSize: 64, color: colour }}>✓</div>
          <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 34, textTransform: 'uppercase' }}>Flow complete</div>
          <div style={{ color: '#9A9A9A', fontSize: 15 }}>{steps.length} stretches done</div>
          <button type="button" onClick={() => onFinish?.()} style={{ ...btn, flex: 'none', width: '100%', maxWidth: 360, background: colour, borderColor: colour, color: '#0A0A0A', fontSize: 18, padding: 16 }}>✓ SAVE</button>
          <button type="button" onClick={back} style={{ ...btn, flex: 'none', width: '100%', maxWidth: 360 }}>◀ Back</button>
        </div>
      ) : (
        <>
          <div style={{ textAlign: 'center', color: '#9A9A9A', fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginTop: 6 }}>
            {phase === 'ready' ? `${steps.length} stretches · ${on}s on / ${off}s off` : phase === 'rest' ? 'Rest · next up' : `Stretch ${i + 1} of ${steps.length}`}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: 0 }}>
            {/* image slot (when added) else the timer ring */}
            <div style={{ position: 'relative', width: '100%', maxWidth: 360, flex: art ? 1 : 'none', minHeight: art ? 0 : 'auto', maxHeight: art ? 320 : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {img ? <img src={img} alt={show.base} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', opacity: phase === 'rest' ? 0.55 : 1 }} />
                : fig ? <StretchFigure base={show.base} side={show.side} colour={phase === 'rest' ? '#8A93A0' : colour} dim={phase === 'rest'} /> : (
                <svg width="190" height="190" viewBox="0 0 170 170" aria-hidden="true">
                  <circle cx="85" cy="85" r={R} fill="none" stroke="#22272E" strokeWidth="10" />
                  <circle cx="85" cy="85" r={R} fill="none" stroke={phase === 'rest' ? '#5A6370' : colour} strokeWidth="10" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 85 85)" style={{ transition: 'stroke-dashoffset 0.9s linear', filter: `drop-shadow(0 0 6px ${phase === 'rest' ? '#0000' : colour})` }} />
                  <text x="85" y="98" textAnchor="middle" fill="#F2F2F2" style={{ font: "800 44px 'Saira Condensed', sans-serif" }}>{phase === 'ready' ? '▶' : left}</text>
                </svg>
              )}
              {art && phase !== 'ready' && <div style={{ position: 'absolute', top: 6, right: 6, minWidth: 52, padding: '6px 10px', borderRadius: 20, background: phase === 'rest' ? '#333' : colour, color: phase === 'rest' ? '#fff' : '#0A0A0A', fontWeight: 900, fontSize: 22, textAlign: 'center' }}>{left}</div>}
            </div>
            {show && <>
              <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 30, lineHeight: 1.05, textTransform: 'uppercase', textAlign: 'center', opacity: phase === 'rest' ? 0.7 : 1 }}>{show.base}</div>
              {show.side && <div style={{ padding: '4px 14px', borderRadius: 20, border: `1px solid ${colour}`, color: colour, fontWeight: 800, fontSize: 16 }}>{show.side}</div>}
              {STRETCH_CUES[show.base] && <div style={{ maxWidth: 420, textAlign: 'center', color: '#C8C8C8', fontSize: 16, lineHeight: 1.45 }}>{STRETCH_CUES[show.base]}</div>}
            </>}
            {phase === 'work' && nextSt && <div style={{ color: '#7A7A7A', fontSize: 13 }}>Next: {nextSt.base}{nextSt.side ? ` (${nextSt.side})` : ''}</div>}
          </div>
          {phase === 'ready' ? (
            <button type="button" onClick={next} style={{ ...btn, flex: 'none', background: colour, borderColor: colour, color: '#0A0A0A', fontSize: 18, padding: 16 }}>▶ START</button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={back} style={btn}>◀ Back</button>
              <button type="button" onClick={() => setPaused(p => !p)} style={{ ...btn, borderColor: paused ? colour : '#333', color: paused ? colour : '#F2F2F2' }}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>
              <button type="button" onClick={next} style={{ ...btn, background: colour, borderColor: colour, color: '#0A0A0A' }}>Next ▶</button>
            </div>
          )}
        </>
      )}
    </div>,
    document.body
  )
}
