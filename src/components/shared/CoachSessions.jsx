import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { wall } from './SessionFootage.jsx'
import ClassCams from './ClassCams.jsx'

// 🎥 Coaches' sessions (Coaching tools): the coaching team (Settings -> Team) -> press a name for their sessions
// in the last 60 days at KR Centre (where the cameras are): the classes they're set up for that ran on a day,
// plus any class they were marked in on the register -> press a session to watch it on the Bags / Ring / Main
// cameras. Only for people allowed to see CCTV. Shared / admin-use logins (e.g. "K R", "U C") aren't listed;
// an admin can hide anyone else with ✕.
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

  const { isAdmin } = useAuth()
  const [hidden, setHidden] = useState([])   // member ids hidden from this list (settings: coach_sessions_hidden)
  useEffect(() => {
    if (!open || coaches) return
    Promise.all([
      supabase.from('members').select('id, first_name, last_name, role, access').order('first_name'),
      supabase.from('settings').select('key, value').in('key', ['access_groups', 'coach_sessions_hidden']),
      supabase.from('classes').select('id, name').eq('active', true),
    ]).then(([{ data: ms }, { data: st }, { data: cls }]) => {
      const set = Object.fromEntries((st || []).map(r => [r.key, r.value]))
      const groups = Array.isArray(set.access_groups) ? set.access_groups : []
      setHidden(Array.isArray(set.coach_sessions_hidden) ? set.coach_sessions_hidden : [])
      const allIds = (cls || []).filter(c => !noCameras(c.name)).map(c => c.id)
      const team = (ms || []).filter(m => (m.role && m.role !== 'member') || m.access?.group)
        // shared logins used for admin (just initials, e.g. "K R", "U C") aren't coaches
        .filter(m => !`${m.first_name || ''} ${m.last_name || ''}`.trim().split(/\s+/).every(w => w.length <= 1))
        .map(m => {
          const g = groups.find(x => x.id === m.access?.group)
          const own = m.access?.registers?.classes || g?.access?.registers?.classes || null
          const classIds = m.role === 'admin' || m.access?.full_registers ? [] : (own || []).filter(id => allIds.includes(id))
          return { id: m.id, members: { first_name: m.first_name, last_name: m.last_name }, classIds,
            roleLabel: m.role === 'admin' ? 'Admin' : g ? (g.team || '').toUpperCase() + ' ' + (m.role === 'leader' ? 'Leader' : 'Coach') : m.role === 'head_coach' ? 'Head Coach' : m.role === 'leader' ? 'Leader' : 'Coach' }
        })
      setCoaches(team)
    })
  }, [open])
  async function hide(c) {
    if (!window.confirm(`Take ${name(c)} off the Coaches' sessions list? (You can bring them back from the hidden list at the bottom.)`)) return
    const next = [...new Set([...hidden, c.id])]
    setHidden(next)
    await supabase.from('settings').upsert({ key: 'coach_sessions_hidden', value: next }, { onConflict: 'key' })
  }
  async function unhide(id) {
    const next = hidden.filter(x => x !== id)
    setHidden(next)
    await supabase.from('settings').upsert({ key: 'coach_sessions_hidden', value: next }, { onConflict: 'key' })
  }

  async function openCoach(c) {
    if (coach?.id === c.id) { setCoach(null); setSessions(null); setSession(null); return }
    setCoach(c); setSessions(null); setSession(null)
    const from = isoDaysAgo(DAYS_BACK)
    const cols = 'session_date, attendance_type, class_id, classes(id, name, start_time, end_time)'
    // 1. the classes they're set up for, on each day that class ran (anyone marked in it)
    const { data: ran } = c.classIds.length
      ? await fetchAll(() => supabase.from('attendance').select(cols).in('class_id', c.classIds).gte('session_date', from).order('id'))
      : { data: [] }
    // 2. any class they were marked in themselves (their own student record)
    const { data: stu } = await supabase.from('students').select('id').eq('member_id', c.id)
    const { data: own } = (stu || []).length
      ? await supabase.from('attendance').select(cols).in('student_id', stu.map(x => x.id)).gte('session_date', from).not('class_id', 'is', null)
      : { data: [] }
    const seen = new Set()
    const rows = [...(ran || []), ...(own || []).filter(a => ['attended', 'full_kit'].includes(a.attendance_type))]
      .filter(a => a.classes && !noCameras(a.classes.name))
      .filter(a => { const k = `${a.session_date}|${a.class_id}`; if (seen.has(k)) return false; seen.add(k); return true })
      .sort((a, b) => b.session_date.localeCompare(a.session_date) || String(b.classes.start_time).localeCompare(String(a.classes.start_time)))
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
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Each coach's sessions at KR Centre in the last {DAYS_BACK} days -- their classes (Settings → Team) and any they were marked in. Press a session to watch it.</div>
          {!coaches ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div>
            : !coaches.filter(c => !hidden.includes(c.id)).length ? <div style={{ fontSize: 13 }}>No coaches yet -- set people's roles in Settings → Team.</div>
            : coaches.filter(c => !hidden.includes(c.id)).map(c => (
              <div key={c.id}>
                <button type="button" style={{ ...row, fontWeight: 600, borderColor: coach?.id === c.id ? '#FF2A2A' : 'var(--border)' }} onClick={() => openCoach(c)} aria-expanded={coach?.id === c.id}>
                  {name(c)}<span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)' }}>{c.roleLabel}</span>
                  <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)' }}>{coach?.id === c.id ? '▲' : '▼'}</span>
                  {isAdmin && <span role="button" tabIndex={0} aria-label={`Hide ${name(c)}`} title="Take off this list"
                    onClick={e => { e.stopPropagation(); hide(c) }} style={{ padding: '0 4px', color: 'var(--text-tertiary)', fontSize: 16 }}>×</span>}
                </button>
                {coach?.id === c.id && (
                  <div style={{ margin: '6px 0 4px 12px', display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {!sessions ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading sessions…</div>
                      : !sessions.length ? <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No KR Centre sessions for {c.members.first_name} in the last {DAYS_BACK} days.</div>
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
          {isAdmin && coaches && hidden.length > 0 && (
            <details style={{ marginTop: 6 }}>
              <summary style={{ fontSize: 12, color: 'var(--text-tertiary)', cursor: 'pointer' }}>Hidden ({coaches.filter(c => hidden.includes(c.id)).length})</summary>
              {coaches.filter(c => hidden.includes(c.id)).map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '4px 0' }}>
                  {name(c)} <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => unhide(c.id)}>Show again</button>
                </div>
              ))}
            </details>
          )}
        </div>
      )}
    </div>
  )
}
