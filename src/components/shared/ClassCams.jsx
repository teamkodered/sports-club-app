import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { wall } from './SessionFootage.jsx'
import FightFootagePlayer from './FightFootagePlayer.jsx'

// 🎥 Register (phone): three camera buttons beside the class name -- Bags / Ring / Main.
// Press one to watch that camera from the start of the selected class on the register's day
// ("All classes" = from the first class of the day). A camera with no recording for the class
// is greyed out. The cameras start folded away; the side tab slides them out / back.
// In the player: swipe left / right = the other cameras at the same moment, up / down (controls
// hidden) = next / previous file on this camera.
const CAMS = [{ key: '1', label: 'Bags' }, { key: '2', label: 'Ring' }, { key: '3', label: 'Main' }]
const camKey = n => { const m = String(n || '').match(/(\d+)/); const v = m ? parseInt(m[1]) : 0; return v === 1 ? '1' : v === 2 ? '2' : '3' }
const mins = t => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0) }
const at = (date, m) => { const d = new Date(date + 'T00:00:00'); d.setMinutes(m); return d }

// a small drawn camera ("made emoji"): body, lens, viewfinder bump, record light
function CamIcon({ dim }) {
  return (
    <svg width="30" height="24" viewBox="0 0 30 24" aria-hidden="true" style={{ display: 'block', opacity: dim ? 0.35 : 1 }}>
      <rect x="9" y="1.5" width="8" height="4" rx="1.5" fill="#3A4048" />
      <rect x="1.5" y="4.5" width="27" height="18" rx="4" fill="#2A3038" stroke="#5A626C" strokeWidth="1" />
      <circle cx="15" cy="13.5" r="6.2" fill="#14181D" stroke="#7A838E" strokeWidth="1.4" />
      <circle cx="15" cy="13.5" r="3.4" fill="#1F4E78" />
      <circle cx="13.6" cy="12.1" r="1.1" fill="#CFE6FF" />
      <circle cx="24.5" cy="8.3" r="1.6" fill={dim ? '#555' : '#FF2A2A'} />
    </svg>
  )
}

export default function ClassCams({ date, startTime, endTime, startOpen = false }) {
  const [open, setOpen] = useState(startOpen) // folded away (the register); open straight away when asked (Coaches' sessions)
  const [clips, setClips] = useState(null)
  const [player, setPlayer] = useState(null) // { url, clip, startAt }
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    let gone = false
    setClips(null)
    // CCTV times are the recorder's local clock saved as if UTC -- same day window as the CCTV pages
    // archived clips (on the centre backup drive) are left out; falls back if the archive SQL isn't run yet
    const q = () => supabase.from('cctv_clips').select('id, camera_name, recorded_at, duration_seconds, storage_path')
      .gte('recorded_at', date + 'T00:00:00').lte('recorded_at', date + 'T23:59:59').order('recorded_at')
    q().is('archived_at', null).then(async ({ data, error }) => { if (error) data = (await q()).data; if (!gone) setClips(data || []) })
    return () => { gone = true }
  }, [date])

  // the class window (10 min either side); no times = the whole day
  const win = useMemo(() => {
    const sm = mins(startTime), em = mins(endTime) ?? (sm != null ? sm + 60 : null)
    return { start: at(date, sm != null ? sm - 10 : 0), end: at(date, em != null ? em + 10 : 1440), classStart: sm != null ? at(date, sm) : null }
  }, [date, startTime, endTime])
  const span = c => { const s = wall(c.recorded_at); return [s, new Date(s.getTime() + (c.duration_seconds || 0) * 1000)] }
  const inWin = useMemo(() => (clips || []).filter(c => { const [s, e] = span(c); return Math.min(e, win.end) - Math.max(s, win.start) >= 60000 }), [clips, win])
  const forCam = k => inWin.filter(c => camKey(c.camera_name) === k).sort((a, b) => wall(a.recorded_at) - wall(b.recorded_at))

  function toggle() {
    setOpen(o => !o)
  }

  async function play(clip, startAt) {
    setBusy(clip.id)
    const { data: { session } } = await supabase.auth.getSession()
    const { data, error } = await supabase.functions.invoke('cctv-presigned-url', { body: { storage_path: clip.storage_path }, headers: { Authorization: `Bearer ${session?.access_token}` } })
    setBusy(null)
    if (error || data?.error) { alert("Couldn't open the clip: " + (data?.error || error.message)); return }
    setPlayer({ url: data.url, clip, startAt: Math.max(0, startAt || 0) })
  }

  function openCam(k) {
    const list = forCam(k)
    if (!list.length) return
    // the file covering the class start, else the first one in the class window
    const t = win.classStart || win.start
    const hit = list.find(c => { const [s, e] = span(c); return s <= t && e > t }) || list[0]
    play(hit, Math.round((Math.max(t, wall(hit.recorded_at)) - wall(hit.recorded_at)) / 1000))
  }

  function clipSwipe(dir, currentTime) {
    if (!player) return
    const cur = player.clip, curWall = new Date(wall(cur.recorded_at).getTime() + (currentTime || 0) * 1000)
    if (dir === 'next' || dir === 'prev') {
      const same = (clips || []).filter(c => camKey(c.camera_name) === camKey(cur.camera_name)).sort((a, b) => wall(a.recorded_at) - wall(b.recorded_at))
      const i = same.findIndex(c => c.id === cur.id), nx = same[i + (dir === 'next' ? 1 : -1)]
      if (nx) play(nx, 0)
      return
    }
    const order = ['1', '2', '3'], ci = order.indexOf(camKey(cur.camera_name))
    for (let step = 1; step < order.length; step++) {
      const key = order[(ci + (dir === 'camUp' ? step : order.length - step)) % order.length]
      const hit = (clips || []).find(c => { const [s, e] = span(c); return camKey(c.camera_name) === key && s <= curWall && e > curWall })
      if (hit) { play(hit, Math.round((curWall - wall(hit.recorded_at)) / 1000)); return }
    }
  }

  const label = c => `${CAMS.find(x => x.key === camKey(c.camera_name))?.label || c.camera_name} — ${wall(c.recorded_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`

  return (
    <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
      {/* slides away to the right */}
      <div style={{ display: 'flex', gap: 4, overflow: 'hidden', maxWidth: open ? 150 : 0, opacity: open ? 1 : 0, transition: 'max-width 0.3s ease, opacity 0.25s ease' }} aria-hidden={!open}>
        {CAMS.map(cam => {
          const n = clips ? forCam(cam.key).length : 0
          const dim = clips !== null && !n
          return (
            <button key={cam.key} type="button" tabIndex={open ? 0 : -1} onClick={() => openCam(cam.key)} disabled={!clips || dim || !!busy}
              title={dim ? `${cam.label}: no recording for this class` : `Watch ${cam.label}`}
              style={{ background: 'none', border: 'none', padding: '2px 3px', cursor: dim ? 'default' : 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, color: 'inherit' }}>
              <CamIcon dim={dim || !clips} />
              <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.5, color: dim ? 'var(--text-tertiary)' : 'var(--text-secondary)', textTransform: 'uppercase' }}>{busy && forCam(cam.key).some(c => c.id === busy) ? '…' : cam.label}</span>
            </button>
          )
        })}
      </div>
      {/* the slide button: a camera (easier to spot than an arrow); the little arrow shows which way it goes */}
      <button type="button" onClick={toggle} aria-label={open ? 'Hide cameras' : 'Show cameras'} title={open ? 'Hide cameras' : 'Show cameras'} aria-expanded={open}
        style={{ position: 'relative', marginLeft: 4, width: 44, height: 44, borderRadius: 12, border: `1px solid ${open ? '#FF2A2A' : 'var(--border)'}`, background: 'var(--bg-secondary)', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CamIcon />
        <span style={{ position: 'absolute', left: 2, bottom: 0, fontSize: 11, lineHeight: 1, fontWeight: 700, color: 'var(--text-secondary)' }}>{open ? '›' : '‹'}</span>
      </button>

      {player && (
        <FightFootagePlayer key={player.clip.id} videoUrl={player.url} title={label(player.clip)} cctvClipId={player.clip.id} storagePath={player.clip.storage_path}
          isCoach autoPlay startAt={player.startAt} onClipSwipe={clipSwipe} sidewaysCamera
          swipeHint={`${CAMS.find(x => x.key === camKey(player.clip.camera_name))?.label} · swipe ← → for the other cameras (same moment), ↑ ↓ for the next file`}
          onClose={() => setPlayer(null)} />
      )}
    </div>
  )
}
