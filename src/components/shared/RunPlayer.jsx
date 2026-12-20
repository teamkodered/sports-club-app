import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { segmentsFor, sessionText } from '../../lib/runPlans.js'
import { useLiveHeartRate, bluetoothSupported } from '../../lib/liveHr.js'

// ▶ Guided run (Dec 2026): plays a running-plan session -- warm up, GO beeps, on/off timers, sprint taps,
// steady count-up -- with 3-2-1 beeps, optional GPS distance and the heart-rate strap. End run -> saved.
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
const goBeep = () => { beep(1320, 450, 0.45) }
const restBeep = () => { beep(520, 350, 0.4) }
const tick = () => beep(880, 120, 0.3)
const hav = (a, b) => { const R = 6371, t = x => x * Math.PI / 180, dLa = t(b.lat - a.lat), dLo = t(b.lon - a.lon); const h = Math.sin(dLa / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) }
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function RunPlayer({ session, title, studentId, onFinish, onClose }) {
  const segs = useRef(segmentsFor(session)).current
  const [i, setI] = useState(-1)                 // -1 = not started
  const [left, setLeft] = useState(0)            // secs left in this segment (or elapsed for steady)
  const [paused, setPaused] = useState(false)
  const [total, setTotal] = useState(0)
  const [gps, setGps] = useState(false), [km, setKm] = useState(0), [gpsErr, setGpsErr] = useState('')
  const lastPos = useRef(null), watch = useRef(null), wake = useRef(null), t0 = useRef(null)
  const live = useLiveHeartRate({ studentId })
  const seg = segs[i]

  // keep the screen on while running
  useEffect(() => { (async () => { try { wake.current = await navigator.wakeLock?.request('screen') } catch { /* */ } })(); return () => { try { wake.current?.release() } catch { /* */ } } }, [])
  useEffect(() => () => { if (watch.current != null) navigator.geolocation?.clearWatch(watch.current) }, [])

  function startGps() {
    if (!navigator.geolocation) { setGpsErr('No GPS on this device'); return }
    setGps(true); setGpsErr('')
    watch.current = navigator.geolocation.watchPosition(p => {
      if (p.coords.accuracy > 35) return   // ignore poor fixes
      const cur = { lat: p.coords.latitude, lon: p.coords.longitude }
      if (lastPos.current) { const d = hav(lastPos.current, cur); if (d > 0.003 && d < 0.2) setKm(k => k + d) }
      lastPos.current = cur
    }, e => setGpsErr(e.message || 'GPS off'), { enableHighAccuracy: true, maximumAge: 1000 })
  }
  function go(n) {
    if (n >= segs.length) { finish(); return }
    const s = segs[n]; setI(n)
    setLeft(s.kind === 'steady' ? 0 : (s.secs || 0))
    if (s.go || s.kind === 'work' || s.kind === 'tap' || s.kind === 'steady') goBeep(); else restBeep()
  }
  function start() { t0.current = Date.now(); beep(660, 80, 0.01); if (live.connected && !live.recording) live.start(); go(0) }
  function finish(early = false) {
    if (watch.current != null) navigator.geolocation?.clearWatch(watch.current)
    if (live.recording) live.stop()
    const secs = t0.current ? Math.round((Date.now() - t0.current) / 1000) : total
    onFinish?.({ secs, km: Math.round(km * 100) / 100, done: early ? Math.max(0, i) : segs.length, of: segs.length, early })
  }
  // the clock
  useEffect(() => {
    if (i < 0 || paused || !seg) return
    const id = setInterval(() => {
      setTotal(t => t + 1)
      if (seg.kind === 'tap') return
      if (seg.kind === 'steady') {
        setLeft(e => { const n = e + 1; if (n === seg.secs) { goBeep(); setTimeout(goBeep, 500) } if (seg.max && n >= seg.max) { setTimeout(() => go(i + 1), 0) } return n })
        return
      }
      setLeft(l => {
        const n = l - 1
        if (n <= 3 && n >= 1) tick()
        if (n <= 0) { setTimeout(() => go(i + 1), 0); return 0 }
        return n
      })
    }, 1000)
    return () => clearInterval(id)
  }, [i, paused]) // eslint-disable-line react-hooks/exhaustive-deps

  const colour = !seg ? '#F5C542' : seg.kind === 'rest' ? '#3DC8FF' : seg.kind === 'warm' ? '#9AA4AE' : seg.kind === 'steady' ? '#22B14C' : '#E24B4A'
  const next = segs.slice(i + 1).find(Boolean)
  const big = { fontFamily: 'Orbitron, sans-serif', fontWeight: 900 }
  const btn = (bg, fg = '#0A0A0A') => ({ flex: 1, height: 56, border: 'none', borderRadius: 12, background: bg, color: fg, fontSize: 17, fontWeight: 900, cursor: 'pointer', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', letterSpacing: 1 })
  return createPortal(
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex: 1800, background: '#05070A', color: '#F2F2F2', display: 'flex', flexDirection: 'column', padding: 'calc(12px + env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px))' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 900, fontSize: 22, color: '#F5C542', lineHeight: 1 }}>🏃 {session.name}{session.bike ? ' (bike)' : ''}</div>
          <div style={{ fontSize: 12, color: '#9A9A9A', marginTop: 2 }}>{title}</div>
        </div>
        {i < 0 && <button type="button" onClick={onClose} style={{ height: 38, padding: '0 12px', borderRadius: 8, border: '1px solid #3A4148', background: 'none', color: '#F2F2F2', fontWeight: 700 }}>Close</button>}
      </div>

      {i < 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
          <div style={{ fontSize: 16, lineHeight: 1.5, color: '#D8D8D8', textAlign: 'center' }}>{sessionText(session)}</div>
          <div style={{ fontSize: 13, color: '#9A9A9A', textAlign: 'center' }}>Starts with a warm-up. Beeps count you in -- 3, 2, 1, GO. Keep this screen open.</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {!session.bike && <button type="button" onClick={() => gps ? null : startGps()} style={{ padding: '8px 14px', borderRadius: 16, border: `1px solid ${gps ? '#22B14C' : '#3A4148'}`, background: gps ? '#22B14C22' : 'none', color: gps ? '#22B14C' : '#D8D8D8', fontWeight: 700 }}>{gps ? '✓ GPS distance on' : '📍 Track distance (GPS)'}</button>}
            {bluetoothSupported() && !live.connected && <button type="button" onClick={() => live.connect()} style={{ padding: '8px 14px', borderRadius: 16, border: '1px solid #3A4148', background: 'none', color: '#D8D8D8', fontWeight: 700 }}>❤️ Connect strap</button>}
            {live.connected && <span style={{ padding: '8px 14px', borderRadius: 16, border: '1px solid #FF4D6D', color: '#FF4D6D', fontWeight: 700 }}>❤️ {live.bpm || '--'} bpm</span>}
          </div>
          {gpsErr && <div style={{ fontSize: 12, color: '#EF9F27', textAlign: 'center' }}>{gpsErr}</div>}
          <button type="button" onClick={start} style={{ ...btn('#22B14C'), flex: 'none', height: 64, fontSize: 22 }}>▶ START RUN</button>
        </div>
      ) : (
        <>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, textAlign: 'center' }}>
            <div style={{ ...big, fontSize: 30, color: colour, letterSpacing: 2 }}>{seg?.label}</div>
            <div style={{ fontSize: 14, color: '#BDBDBD' }}>{seg?.sub}</div>
            {seg?.kind === 'tap'
              ? <button type="button" onClick={() => go(i + 1)} style={{ marginTop: 14, width: 210, height: 210, borderRadius: '50%', border: `4px solid ${colour}`, background: colour + '22', color: colour, ...big, fontSize: 30, cursor: 'pointer' }}>✓ DONE</button>
              : <div style={{ ...big, fontSize: 96, lineHeight: 1.05, color: colour, margin: '10px 0' }}>{mmss(left)}</div>}
            {seg?.kind === 'steady' && seg.max && <div style={{ fontSize: 13, color: '#9A9A9A' }}>{left >= seg.secs ? `✓ ${Math.round(seg.secs / 60)} min done -- stop when you're ready` : `Aim: ${Math.round(seg.secs / 60)}–${Math.round(seg.max / 60)} min`}</div>}
            <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 14, color: '#D8D8D8' }}>
              <span>⏱ {mmss(total)}</span>
              {gps && <span>📍 {km.toFixed(2)} km</span>}
              {live.connected && <span style={{ color: '#FF4D6D' }}>❤️ {live.bpm || '--'}</span>}
            </div>
            {next && <div style={{ fontSize: 12, color: '#7A828A', marginTop: 6 }}>Next: {next.label}{next.secs && next.kind !== 'steady' ? ` · ${mmss(next.secs)}` : ''}</div>}
            <div style={{ fontSize: 11, color: '#5A626A' }}>{i + 1} / {segs.length}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setPaused(p => !p)} style={btn('#2A3138', '#F2F2F2')}>{paused ? '▶ Resume' : '❚❚ Pause'}</button>
            <button type="button" onClick={() => go(i + 1)} style={btn('#2A3138', '#F2F2F2')}>⏭ Skip</button>
            <button type="button" onClick={() => finish(i < segs.length - 1)} style={btn('#F5C542')}>■ End run</button>
          </div>
        </>
      )}
    </div>, document.body)
}
