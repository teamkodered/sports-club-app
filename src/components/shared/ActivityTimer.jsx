import { useEffect, useState } from 'react'
import AppEmoji from './AppEmoji.jsx'
import { createPortal } from 'react-dom'
import HrrTestTool from './HrrTestTool.jsx'
import { useLiveHeartRate, bluetoothSupported, isIosBluefy, BLUEFY_KEEP_OPEN } from '../../lib/liveHr.js'

// ▶ Start activity -> ⏹ Stop activity · start recovery (live stopwatch), then the 1-min HR recovery straight away.
// Used on the Physical cards (Running, Watt bike, Bodyweight) and the Fixed load circuit test.
export default function ActivityTimer({ label = 'activity', afterTest, studentId, studentName, onStop, onRecovery, mode = 'self' }) {
  const [start, setStart] = useState(null), [now, setNow] = useState(0), [hrr, setHrr] = useState(false), [last, setLast] = useState(null)
  // heart rate strap: asked for at the START (so the effort is recorded too), not at the end
  const live = useLiveHeartRate({ studentId: mode === 'self' ? studentId : null })
  const [askStrap, setAskStrap] = useState(false), [connecting, setConnecting] = useState(false)
  const go = () => { setAskStrap(false); setStart(Date.now()); setNow(Date.now()); if (live.connected && !live.recording) live.start() }
  const iphoneNoBt = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent) && !bluetoothSupported()
  useEffect(() => { if (!start) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [start])
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const secs = start ? Math.floor((now - start) / 1000) : 0
  const btn = { width: '100%', justifyContent: 'center', flexDirection: 'column', padding: '10px 12px', margin: '8px 0', fontWeight: 800, fontStyle: 'italic' }
  return (
    <>
      {start ? (
        <button type="button" className="btn" style={{ ...btn, borderColor: '#E24B4A', color: '#FF6B6B' }} onClick={() => {
          const s = Math.max(1, Math.round((Date.now() - start) / 1000)); setStart(null); setLast(s); onStop?.(s); if (afterTest) setHrr(true); else if (live.recording) live.stop()
        }}><AppEmoji e="⏹" /> STOP ACTIVITY · START RECOVERY<small style={{ fontSize: 13, fontStyle: 'normal' }}><AppEmoji e="⏱" /> {fmt(secs)}</small></button>
      ) : (
        <button type="button" className="btn" style={{ ...btn, borderColor: '#1D9E75', color: '#22B14C' }} onClick={() => { if (mode === 'self' && !live.connected) setAskStrap(true); else go() }}>
          <span><AppEmoji e="▶" /> START ACTIVITY</span><small style={{ fontSize: 11, fontStyle: 'normal', opacity: 0.75, fontWeight: 500 }}>{last ? `last: ${fmt(last)}` : ''}</small>
        </button>
      )}
      {askStrap && !start && (
        <div style={{ border: '1px solid #E24B4A66', background: '#E24B4A14', borderRadius: 12, padding: 12, margin: '0 0 8px' }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}><AppEmoji e="❤️" /> Connect your heart rate strap first?</div>
          {iphoneNoBt ? (
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 10px' }}>On iPhone, open Klass Champ in the free <b>Bluefy</b> app to connect a strap. Or start without one and type your heart rate in at the end.</p>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 10px' }}>So your heart rate is recorded through the {label} and the 1-min recovery is worked out for you.{isIosBluefy() ? ` ${BLUEFY_KEEP_OPEN}` : ''}</p>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {!iphoneNoBt && <button type="button" className="btn btn-primary" style={{ justifyContent: 'center', minHeight: 44 }} disabled={connecting}
              onClick={async () => { setConnecting(true); const ok = await live.connect(); setConnecting(false); if (ok) go() }}>{connecting ? 'Connecting…' : <><AppEmoji e="🔗" /> Connect &amp; start</>}</button>}
            <button type="button" className="btn" style={{ justifyContent: 'center', minHeight: 44, gridColumn: iphoneNoBt ? '1 / -1' : undefined }} onClick={go}>Start without strap</button>
          </div>
          {live.status && !live.connected && <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '8px 0 0' }}>{live.status}</p>}
        </div>
      )}
      {start && live.connected && <p style={{ fontSize: 12, color: '#22B14C', margin: '0 0 8px', fontWeight: 600 }}><AppEmoji e="❤️" /> {live.bpm ? `${live.bpm} bpm` : 'Strap connected'} · recording</p>}
      {start && live.connected && isIosBluefy() && <p style={{ fontSize: 12, color: '#F5C542', margin: '0 0 8px', fontWeight: 600 }}>📱 {BLUEFY_KEEP_OPEN}</p>}
      {hrr && createPortal(
        <div role="dialog" aria-modal="true" onMouseDown={e => e.stopPropagation()} onTouchStart={e => e.stopPropagation()}>
          <HrrTestTool zIndex={700} variant="recovery" afterTest={afterTest} mode={mode} studentId={studentId} studentName={studentName}
            onClose={() => { setHrr(false); if (live.recording) live.stop() }} onResult={r => onRecovery?.(r)} />
        </div>, document.body)}
    </>
  )
}
