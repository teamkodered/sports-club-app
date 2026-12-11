import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { wall } from './SessionFootage.jsx'
import ClassCams from './ClassCams.jsx'

// 🎥 Coaches' sessions (Coaching tools): the coaches (students marked Coach) -> press a name for the classes
// they've been marked in on the register (last 60 days, KR Centre -- where the cameras are) -> press a session
// to watch it on the Bags / Ring / Main cameras. Only for people allowed to see CCTV.
const DAYS_BACK = 60
const mins = t => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0) }
const at = (date, m) => { const d = new Date(date + 'T00:00:00'); d.setMinutes(m); return d }
const isoDaysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const noCameras = name => /derby moore|moorway/i.test(name || '')   // other venues have no CCTV
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export default function CoachSessions() {
  const [open, setOpen] = useState(false)
  const [coaches, setCoaches] = useState(null)
  const [coach, setCoach] = useState(null)        // the coach opened
  const [sessions, setSessions] = useState(null)  // [{ key, date, cls, hasVideo }]
  const [session, setSession] = useState(null)    // the session opened (key)

  useEffect(() => {
    if (!open || coaches) return
    supabase.from('students').select('id, members(first_name, last_name, status)').eq('is_coach', true)
      .then(({ data }) => setCoaches((data || []).filter(s => s.members && !['stopped', 'not_started'].includes(s.members.status))
        .sort((a, b) => `${a.members.first_name} ${a.members.last_name}`.localeCompare(`${b.members.first_name} ${b.members.last_name}`))))
  }, [open])

  async function openCoach(c) {
    if (coach?.id === c.id) { setCoach(null); setSessions(null); setSession(null); return }
    setCoach(c); setSessions(null); setSession(null)
    const from = isoDaysAgo(DAYS_BACK)
    const { data: att } = await supabase.from('attendance').select('session_date, attendance_type, class_id, classes(id, name, start_time, end_time)')
      .eq('student_id', c.id).gte('session_date', from).not('class_id', 'is', null).order('session_date', { ascending: false })
    const seen = new Set()
    const rows = (att || []).filter(a => a.classes && ['attended', 'full_kit'].includes(a.attendance_type) && !noCameras(a.classes.name))
      .filter(a => { const k = `${a.session_date}|${a.class_id}`; if (seen.has(k)) return false; seen.add(k); return true })
    if (!rows.length) { setSessions([]); return }
    // which of them have a recording (any camera, 1+ minute inside the class time)
    const dates = rows.map(r => r.session_date).sort()
    const q = () => supabase.from('cctv_clips').select('recorded_at, duration_seconds')
      .gte('recorded_at', dates[0] + 'T00:00:00').lte('recorded_at', dates[dates.length - 1] + 'T23:59:59').order('recorded_at')
    let { data: clips, error } = await fetchAll(() => q().is('archived_at', null))
    if (error) ({ data: clips } = await fetchAll(q))
    const spans = (clips || []).map(k => { const s = wall(k.recorded_at); return [s, new Date(s.getTime() + (k.duration_seconds || 0) * 1000)] })
    setSessions(rows.map(r => {
      const sm = mins(r.classes.start_time), em = mins(r.classes.end_time) ?? (sm != null ? sm + 60 : null)
      const ws = at(r.session_date, sm != null ? sm - 10 : 0), we = at(r.session_date, em != null ? em + 10 : 1440)
      const hasVideo = spans.some(([s, e]) => Math.min(e, we) - Math.max(s, ws) >= 60000)
      return { key: `${r.session_date}|${r.class_id}`, date: r.session_date, cls: r.classes, hasVideo }
    }))
  }

  const name = c => `${c.members.first_name || ''} ${c.members.last_name || ''}`.trim()
  const row = { display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--font-sans)', fontSize: 14, textAlign: 'left' }

  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 32, fontWeight: 700, fontSize: 16 }}>
        🎥 Coaches' sessions <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Classes each coach was marked in on the register (last {DAYS_BACK} days, KR Centre). Press a session to watch it.</div>
          {!coaches ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div>
            : !coaches.length ? <div style={{ fontSize: 13 }}>No coaches yet -- tick <b>Coach</b> on a student's record.</div>
            : coaches.map(c => (
              <div key={c.id}>
                <button type="button" style={{ ...row, fontWeight: 600, borderColor: coach?.id === c.id ? '#FF2A2A' : 'var(--border)' }} onClick={() => openCoach(c)} aria-expanded={coach?.id === c.id}>
                  {name(c)}<span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)' }}>{coach?.id === c.id ? '▲' : '▼'}</span>
                </button>
                {coach?.id === c.id && (
                  <div style={{ margin: '6px 0 4px 12px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {!sessions ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading sessions…</div>
                      : !sessions.length ? <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No sessions on the register for {c.members.first_name} in the last {DAYS_BACK} days.</div>
                      : sessions.map(s => (
                        <div key={s.key}>
                          <button type="button" style={{ ...row, opacity: s.hasVideo ? 1 : 0.55, borderColor: session === s.key ? '#378ADD' : 'var(--border)' }} disabled={!s.hasVideo}
                            onClick={() => setSession(session === s.key ? null : s.key)} title={s.hasVideo ? 'Watch this session' : 'No recording for this session'}>
                            <span style={{ minWidth: 92, fontWeight: 600 }}>{fmtDay(s.date)}</span>
                            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(s.cls.start_time || '').slice(0, 5)} {s.cls.name}</span>
                            <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{s.hasVideo ? '🎥' : 'no video'}</span>
                          </button>
                          {session === s.key && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 4px' }}>
                              <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>Pick a camera:</span>
                              <ClassCams date={s.date} startTime={s.cls.start_time} endTime={s.cls.end_time} startOpen />
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
