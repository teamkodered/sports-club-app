import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// 📹 View iT cam: records a jump inside the app, set up for an accurate reading.
// Back camera at the highest frame rate / resolution the phone allows, guide lines on the
// picture (floor line, body box / take-off + landing), a level check, a 3-second countdown,
// then Stop -> the video goes straight into the measuring tool (and is kept in View iT).
export const jumpCamSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== 'undefined'

const pickMime = () => ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  .find(m => { try { return MediaRecorder.isTypeSupported(m) } catch { return false } }) || ''

export default function JumpCam({ kind = 'jump', onDone, onClose, zIndex = 800 }) {
  const isLong = kind === 'longjump'
  const videoRef = useRef(null), streamRef = useRef(null), recRef = useRef(null), chunks = useRef([])
  const [err, setErr] = useState('')
  const [info, setInfo] = useState(null)        // { fps, w, h }
  const [phase, setPhase] = useState('setup')   // setup | count | rec
  const [count, setCount] = useState(3)
  const [secs, setSecs] = useState(0)
  const [tilt, setTilt] = useState(null)        // degrees off level (phone held landscape or portrait)
  const [guides, setGuides] = useState(true)

  // camera: back camera, then push it to its best frame rate + resolution
  useEffect(() => {
    let stop = false
    ;(async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 120 } } })
        if (stop) { s.getTracks().forEach(t => t.stop()); return }
        streamRef.current = s
        const track = s.getVideoTracks()[0]
        try {
          const cap = track.getCapabilities?.() || {}
          const best = cap.frameRate?.max
          if (best && best > (track.getSettings().frameRate || 0)) await track.applyConstraints({ frameRate: { ideal: Math.min(best, 240) } })
          if (cap.focusMode?.includes?.('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] })
        } catch { /* keep what we have */ }
        const st = track.getSettings()
        setInfo({ fps: Math.round(st.frameRate || 30), w: st.width, h: st.height })
        if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}) }
      } catch (e) { setErr(e?.name === 'NotAllowedError' ? 'Camera permission was refused -- allow the camera for this site in your browser settings, then try again.' : `Camera couldn't start (${e?.message || e}).`) }
    })()
    return () => { stop = true; try { recRef.current?.state === 'recording' && recRef.current.stop() } catch { /* */ } streamRef.current?.getTracks().forEach(t => t.stop()) }
  }, [])

  // level check (where the phone gives tilt readings)
  useEffect(() => {
    const on = e => {
      if (e.beta == null || e.gamma == null) return
      const landscape = Math.abs(window.orientation || 0) === 90 || (screen.orientation?.type || '').startsWith('landscape')
      setTilt(Math.round(Math.abs(landscape ? e.beta : e.gamma)))
    }
    window.addEventListener('deviceorientation', on)
    return () => window.removeEventListener('deviceorientation', on)
  }, [])

  useEffect(() => {
    if (phase === 'count') {
      if (count <= 0) { begin(); return }
      const t = setTimeout(() => setCount(c => c - 1), 1000); return () => clearTimeout(t)
    }
    if (phase === 'rec') { const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }
  }, [phase, count]) // eslint-disable-line react-hooks/exhaustive-deps

  async function askLevel() {   // iPhone needs a tap to allow tilt readings
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission() } catch { /* */ }
  }
  function start() { askLevel(); setCount(3); setPhase('count') }
  function begin() {
    const mime = pickMime()
    chunks.current = []
    const rec = new MediaRecorder(streamRef.current, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 12_000_000 })
    rec.ondataavailable = e => { if (e.data?.size) chunks.current.push(e.data) }
    rec.onstop = () => {
      const type = rec.mimeType || mime || 'video/webm'
      const ext = type.includes('mp4') ? 'mp4' : 'webm'
      const file = new File([new Blob(chunks.current, { type })], `${isLong ? 'long-jump' : 'jump'}-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`, { type })
      streamRef.current?.getTracks().forEach(t => t.stop())
      onDone?.(file, info?.fps || 30)
    }
    recRef.current = rec
    rec.start(250); setSecs(0); setPhase('rec')
  }
  function stopRec() { try { recRef.current?.stop() } catch { /* */ } }

  const level = tilt == null ? null : tilt <= 3
  const line = 'rgba(34,177,76,0.9)'
  return createPortal(
    <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, zIndex, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 'calc(10px + env(safe-area-inset-top, 0px)) 12px 8px' }}>
        <b style={{ flex: 1, fontSize: 15 }}>📹 View iT cam · {isLong ? 'Long jump' : 'Vertical jump'}</b>
        {info && <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 10, background: info.fps >= 60 ? '#1D9E7533' : '#EF9F2733', color: info.fps >= 60 ? '#22B14C' : '#EF9F27', fontWeight: 700 }}>{info.fps} fps{info.h ? ` · ${Math.min(info.w, info.h)}p` : ''}</span>}
        {phase !== 'rec' && <button type="button" onClick={onClose} style={{ background: 'none', border: '1px solid #555', color: '#fff', borderRadius: 8, padding: '6px 10px' }}>Close</button>}
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0, background: '#000' }}>
        <video ref={videoRef} playsInline muted autoPlay style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
        {guides && !err && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            {/* floor line */}
            <line x1="2" y1="86" x2="98" y2="86" stroke={line} strokeWidth="0.6" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 3 }} />
            {isLong ? <>
              <line x1="22" y1="40" x2="22" y2="92" stroke="#F5C542" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
              <rect x="50" y="78" width="40" height="12" fill="rgba(34,177,76,0.12)" stroke={line} vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
            </> : <rect x="34" y="8" width="32" height="78" fill="none" stroke="rgba(255,255,255,0.7)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />}
          </svg>
        )}
        {guides && !err && (
          <div style={{ position: 'absolute', left: 8, right: 8, bottom: '15%', fontSize: 11, textShadow: '0 1px 3px #000', display: 'flex', justifyContent: isLong ? 'space-between' : 'center', pointerEvents: 'none' }}>
            {isLong ? <><span style={{ marginLeft: '14%', color: '#F5C542' }}>take-off line</span><span style={{ marginRight: '14%', color: '#22B14C' }}>landing + tape in here</span></> : <span style={{ color: '#22B14C' }}>floor on the green line · whole body in the box</span>}
          </div>
        )}
        {phase === 'count' && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 120, fontWeight: 900, textShadow: '0 2px 12px #000' }}>{count}</div>}
        {phase === 'rec' && <div style={{ position: 'absolute', top: 10, left: 10, background: '#E24B4A', borderRadius: 12, padding: '4px 10px', fontWeight: 800, fontSize: 13 }}>● REC {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</div>}
        {err && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', fontSize: 14 }}>{err}</div>}
      </div>
      <div style={{ padding: '10px 12px calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        {phase === 'setup' && !err && (
          <div style={{ display: 'flex', gap: 8, fontSize: 12, marginBottom: 8, flexWrap: 'wrap' }}>
            <span style={{ padding: '3px 8px', borderRadius: 10, background: level == null ? '#333' : level ? '#1D9E7533' : '#E24B4A33', color: level == null ? '#aaa' : level ? '#22B14C' : '#FF6B6B' }}>{level == null ? 'Level: tap Start to check' : level ? '✓ Phone level' : `Tilted ${tilt}° -- straighten the phone`}</span>
            {info && info.fps < 60 && <span style={{ color: '#EF9F27' }}>This phone's browser gives {info.fps} fps -- fine, but stand side-on and keep still for the best reading.</span>}
            <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}><input type="checkbox" checked={guides} onChange={e => setGuides(e.target.checked)} /> Guides</label>
          </div>
        )}
        {phase === 'rec' ? (
          <button type="button" onClick={stopRec} style={{ width: '100%', height: 56, borderRadius: 12, border: 'none', background: '#fff', color: '#000', fontSize: 17, fontWeight: 900 }}>■ Stop · measure it</button>
        ) : phase === 'count' ? (
          <button type="button" onClick={() => setPhase('setup')} style={{ width: '100%', height: 56, borderRadius: 12, border: '1px solid #555', background: 'none', color: '#fff', fontSize: 16, fontWeight: 700 }}>Cancel</button>
        ) : (
          <button type="button" disabled={!!err || !info} onClick={start} style={{ width: '100%', height: 56, borderRadius: 12, border: 'none', background: '#E24B4A', color: '#fff', fontSize: 17, fontWeight: 900, opacity: err || !info ? 0.5 : 1 }}>● Start recording (3 s countdown)</button>
        )}
      </div>
    </div>, document.body)
}
