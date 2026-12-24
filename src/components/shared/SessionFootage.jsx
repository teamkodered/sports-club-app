import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import FightFootagePlayer from './FightFootagePlayer.jsx'

// 🎥 Session footage (coach view, testing): CCTV clips recorded during sessions this athlete
// attended, for the classes chosen below (settings 'footage_classes'). Clips play through the
// usual secure player. Athletes don't see this yet.
// Camera names: 01 = Bags, 02 = Ring, the third camera (04) = Main
const CAMS = [{ key: '1', label: 'Bags' }, { key: '2', label: 'Ring' }, { key: '3', label: 'Main' }]
const camKey = n => { const m = String(n || '').match(/(\d+)/); const v = m ? parseInt(m[1]) : 0; return v === 1 ? '1' : v === 2 ? '2' : '3' }
export const camLabel = n => CAMS.find(c => c.key === camKey(n))?.label || n
// CCTV times: the recorder's local clock is saved as if it were UTC, so read the stored
// digits back as local time (otherwise everything is an hour out in summer time)
export const wall = iso => { const d = new Date(iso); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) }
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const mins = t => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0) }
const at = (date, m) => { const d = new Date(date + 'T00:00:00'); d.setMinutes(m); return d }

// starting suggestion, matched by name/day/time (confirm in the picker)
const SUGGEST = c => {
  const n = (c.name || '').toLowerCase(), day = String(c.day_of_week || '').toLowerCase(), t = String(c.start_time || '').slice(0, 5)
  return /\bpts?\b.*register/.test(n) || /day session/.test(n) || /khaos/.test(n) ||
    (/boxing/.test(n) && /^wed/.test(day)) || (/^sat/.test(day) && t === '09:30')
}

export default function SessionFootage({ studentId, days: daysDefault = 45, onCount, collapsible = true }) {
  // Collapsed until pressed (slides open / shut); the Media > Athletes Training folder shows it open
  const [open, setOpen] = useState(!collapsible)
  const [days, setDays] = useState(daysDefault) // look-back range (30 / 45 / 90 / 180 / 365 days)
  const { isAdmin } = useAuth()
  const [classes, setClasses] = useState([])
  const [chosen, setChosen] = useState(null)      // class ids
  const [picking, setPicking] = useState(false)
  const [sessions, setSessions] = useState(null)  // [{ date, cls, clips: [] }]
  const [player, setPlayer] = useState(null)      // { url, clip }
  const [opening, setOpening] = useState(null)
  const [notes, setNotes] = useState([])          // 📎 athlete notes attached to sessions
  const [q, setQ] = useState(''), [onlyNotes, setOnlyNotes] = useState(false)
  useEffect(() => {
    if (!studentId) return
    supabase.from('athlete_notes_log').select('id, note_text, session_date, class_id, session_label, author_role').eq('student_id', studentId).not('session_date', 'is', null)
      .then(({ data, error }) => setNotes(error ? [] : (data || [])))
  }, [studentId])
  // 📍 notes / colour highlights saved on the clips themselves (player markers), per clip
  const [marks, setMarks] = useState({})          // clip id -> [{ note_text, highlight_color }]
  useEffect(() => {
    const ids = [...new Set((sessions || []).flatMap(x => x.clips.map(c => c.id)))]
    if (!ids.length) { setMarks({}); return }
    let gone = false
    ;(async () => {
      const out = {}
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await supabase.from('fight_footage_markers').select('cctv_clip_id, note_text, highlight_color, marker_type').in('cctv_clip_id', ids.slice(i, i + 200))
        for (const m of data || []) (out[m.cctv_clip_id] = out[m.cctv_clip_id] || []).push(m)
      }
      if (!gone) setMarks(out)
    })()
    return () => { gone = true }
  }, [sessions, !!player])   // re-read when the player closes, so new 📍 notes show straight away
  const marksIn = s => s.clips.reduce((n, c) => n + (marks[c.id]?.length || 0), 0)
  const hasNotes = s => notesFor(s).length > 0 || marksIn(s) > 0
  const notesFor = s => notes.filter(n => n.session_date === s.date && (!n.class_id || n.class_id === s.cls.id || String(s.cls.id).startsWith('checkin-')))

  useEffect(() => {
    Promise.all([
      supabase.from('classes').select('id, name, day_of_week, start_time, end_time').eq('active', true).order('day_of_week').order('start_time'),
      supabase.from('settings').select('value').eq('key', 'footage_classes').maybeSingle(),
    ]).then(([c, s]) => {
      setClasses(c.data || [])
      setChosen(Array.isArray(s.data?.value) ? s.data.value : (c.data || []).filter(SUGGEST).map(x => x.id))
    })
  }, [])

  // tell the parent how many clips there are (Media > Athletes header counts)
  useEffect(() => { if (sessions && onCount) { const w = sessions.filter(x => x.clips?.length); onCount({ sessions: w.length, clips: w.reduce((n, x) => n + x.clips.length, 0) }) } }, [sessions]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!studentId || !chosen) return
    setSessions(null)
    ;(async () => {
      const from = new Date(); from.setDate(from.getDate() - days)
      // ticked classes, plus check-ins with no timetabled class (e.g. open-gym training) using their own times
      const ids = chosen.length ? chosen : ['00000000-0000-0000-0000-000000000000']
      const { data: att } = await supabase.from('attendance').select('session_date, class_id, attended_at, checked_out_at')
        .eq('student_id', studentId).or(`class_id.in.(${ids.join(',')}),class_id.is.null`)
        .gte('session_date', from.toISOString().slice(0, 10)).order('session_date', { ascending: false })
      const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
      const list = (att || []).map(a => {
        if (a.class_id) return { date: a.session_date, cls: classes.find(c => c.id === a.class_id) }
        if (!a.attended_at || String(a.attended_at).includes('T12:00:00')) return null   // no real check-in time
        const end = a.checked_out_at ? hhmm(a.checked_out_at) : hhmm(new Date(new Date(a.attended_at).getTime() + 90 * 60000))
        return { date: a.session_date, cls: { id: 'checkin-' + a.attended_at, name: 'Check-in', start_time: hhmm(a.attended_at), end_time: end } }
      }).filter(x => x && x.cls)
      if (!list.length) { setSessions([]); return }
      const minDate = list[list.length - 1].date, maxDate = list[0].date
      // archived clips (on the centre backup drive) can't be played; works before the archive SQL is run too
      const q = () => supabase.from('cctv_clips').select('id, camera_name, recorded_at, duration_seconds, storage_path')
        .gte('recorded_at', minDate + 'T00:00:00').lte('recorded_at', maxDate + 'T23:59:59').order('recorded_at')
      let { data: clips, error: ce } = await q().is('archived_at', null)
      if (ce) clips = (await q()).data
      setSessions(list.map(s => {
        const sm = mins(s.cls.start_time), em = mins(s.cls.end_time) ?? (sm != null ? sm + 60 : null)
        const start = at(s.date, (sm ?? 0) - 10), end = at(s.date, (em ?? 1440) + 10)   // 10 min either side
        return { ...s, clips: (clips || []).filter(c => {
          const cs = wall(c.recorded_at), ce = new Date(cs.getTime() + (c.duration_seconds || 0) * 1000)
          // only files that cover at least 5 minutes of the session window (drops ones that just clip the edge)
          const overlap = Math.min(ce, end) - Math.max(cs, start)
          return overlap >= 5 * 60000
        }) }
      }))
    })()
  }, [studentId, chosen, classes, days])

  async function saveChosen(ids) {
    setChosen(ids)
    const { error } = await supabase.from('settings').upsert({ key: 'footage_classes', value: ids }, { onConflict: 'key' })
    if (error) alert('Could not save the classes: ' + error.message)
  }
  // swipe in the player: left / right = next / previous file on this camera, up / down = the other cameras at the same moment
  function clipSwipe(dir, currentTime) {
    if (!player?.sess) return
    const list = player.sess.clips
    const cur = player.clip, curWall = new Date(wall(cur.recorded_at).getTime() + (currentTime || 0) * 1000)
    if (dir === 'next' || dir === 'prev') {
      const same = list.filter(c => camKey(c.camera_name) === camKey(cur.camera_name)).sort((a, b) => wall(a.recorded_at) - wall(b.recorded_at))
      const i = same.findIndex(c => c.id === cur.id), nx = same[i + (dir === 'next' ? 1 : -1)]
      if (nx) play(nx, player.sess, 0)
      return
    }
    const order = ['1', '2', '3'], ci = order.indexOf(camKey(cur.camera_name))
    for (let step = 1; step < order.length; step++) {
      const key = order[(ci + (dir === 'camUp' ? step : order.length - step)) % order.length]
      const hit = list.find(c => camKey(c.camera_name) === key && wall(c.recorded_at) <= curWall && new Date(wall(c.recorded_at).getTime() + (c.duration_seconds || 0) * 1000) > curWall)
      if (hit) { play(hit, player.sess, Math.round((curWall - wall(hit.recorded_at)) / 1000)); return }
    }
  }
  async function play(clip, sess, atSeconds) {
    setOpening(clip.id)
    const { data: { session } } = await supabase.auth.getSession()
    const { data, error } = await supabase.functions.invoke('cctv-presigned-url', { body: { storage_path: clip.storage_path }, headers: { Authorization: `Bearer ${session?.access_token}` } })
    setOpening(null)
    if (error || data?.error) return alert("Couldn't open the clip: " + (data?.error || error.message))
    // start at the class start (inside a long recording), not the start of the file
    let startAt = atSeconds ?? 0
    if (sess && atSeconds == null) { const sm = mins(sess.cls.start_time); if (sm != null) startAt = Math.max(0, Math.round((at(sess.date, sm) - wall(clip.recorded_at)) / 1000)) }
    setPlayer({ url: data.url, clip, startAt, sess, notes: sess ? notesFor(sess) : [] })
  }

  const chosenSet = useMemo(() => new Set(chosen || []), [chosen])
  const ql = q.trim().toLowerCase()
  const withClips = (sessions || []).filter(s => s.clips.length)
    .filter(s => !onlyNotes || hasNotes(s))
    .filter(s => !ql || notesFor(s).some(n => String(n.note_text || '').toLowerCase().includes(ql)) || String(s.cls.name || '').toLowerCase().includes(ql)
      || s.clips.some(c => (marks[c.id] || []).some(m => String(m.note_text || '').toLowerCase().includes(ql))))
  const notedCount = (sessions || []).filter(s => s.clips.length && hasNotes(s)).length
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div role={collapsible ? 'button' : undefined} tabIndex={collapsible ? 0 : undefined} aria-expanded={collapsible ? open : undefined}
        onClick={() => { if (collapsible) setOpen(o => !o) }} onKeyDown={e => { if (collapsible && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpen(o => !o) } }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: open ? 6 : 0, cursor: collapsible ? 'pointer' : 'default' }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontSize: 14, fontWeight: 600 }}>{collapsible && <span style={{ display: 'inline-block', width: 14 }}>{open ? '▾' : '▸'}</span>}🎥 Session footage <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-tertiary)' }}>coaches only — testing</span></h2>
          {collapsible && !open && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            {sessions === null ? 'Loading…' : withClips.length ? `${withClips.length} session${withClips.length === 1 ? '' : 's'} with clips · last ${days === 365 ? 'year' : `${days} days`}` : 'No clips in this period'} · tap to view
          </div>}
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          {isAdmin && <button className="btn btn-sm" onClick={e => { e.stopPropagation(); setOpen(true); setPicking(v => !v) }}>{picking ? 'Done' : '⚙ Classes'}</button>}
          {/* 📝 Noted: only sessions with notes (session notes or 📍 notes / highlights on the clips) */}
          <button type="button" className="btn btn-sm" aria-pressed={onlyNotes} onClick={e => { e.stopPropagation(); setOpen(true); setOnlyNotes(v => !v) }}
            style={{ border: `1px solid ${onlyNotes ? '#E6B800' : 'var(--border-strong)'}`, color: onlyNotes ? '#E6B800' : undefined, whiteSpace: 'nowrap' }}>📝 Noted{notedCount ? ` (${notedCount})` : ''}</button>
        </div>
      </div>
      {/* slides open / shut (grid rows 0fr <-> 1fr) */}
      <div style={{ display: 'grid', gridTemplateRows: open ? '1fr' : '0fr', transition: 'grid-template-rows 0.3s ease' }}>
      <div style={{ overflow: 'hidden', minHeight: 0 }}>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>CCTV clips recorded during sessions this athlete attended -- the chosen classes plus their own check-ins with no class. Clips open at the session start.</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {[30, 45, 90, 180, 365].map(d => <button key={d} type="button" className={days === d ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setDays(d)}>{d === 365 ? '1 yr' : `${d} days`}</button>)}
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search notes" style={{ flex: 1, minWidth: 0 }} />
      </div>

      {picking && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, marginBottom: 10, maxHeight: 260, overflowY: 'auto' }}>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 6 }}>Footage is matched for these classes (saved for everyone):</div>
          {classes.map(c => (
            <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, padding: '3px 0' }}>
              <input type="checkbox" checked={chosenSet.has(c.id)} onChange={() => saveChosen(chosenSet.has(c.id) ? chosen.filter(x => x !== c.id) : [...chosen, c.id])} />
              <b style={{ fontWeight: 600 }}>{c.day_of_week} {String(c.start_time).slice(0, 5)}</b> {c.name}
            </label>
          ))}
        </div>
      )}

      {sessions === null ? <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Loading…</p>
        : !sessions.length ? <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No sessions attended in the chosen classes recently.</p>
        : (
          <>
            {(ql || onlyNotes) && !withClips.length && <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No sessions match.</p>}
            {!ql && !onlyNotes && !withClips.length && <p style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{sessions.length} session{sessions.length === 1 ? '' : 's'} attended, but no CCTV clips recorded during them.</p>}
            {withClips.map(s => (
              <div key={s.date + s.cls.id} style={{ padding: '8px 0', borderTop: '1px solid var(--border)', ...(hasNotes(s) ? { borderLeft: '3px solid #E6B800', paddingLeft: 8 } : {}) }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{fmtDay(s.date)} · {s.cls.name} {String(s.cls.start_time).slice(0, 5)}{notesFor(s).length > 0 && <span style={{ marginLeft: 6, fontSize: 11, color: '#E6B800' }}>📎 {notesFor(s).length} note{notesFor(s).length === 1 ? '' : 's'}</span>}{marksIn(s) > 0 && <span style={{ marginLeft: 6, fontSize: 11, color: '#E6B800' }}>📍 {marksIn(s)} on clips</span>}</div>
                {notesFor(s).map(n => <div key={n.id} style={{ margin: '0 0 6px', padding: '6px 10px', borderRadius: 8, border: '1px solid #E6B80066', background: '#E6B8000F', fontSize: 13, whiteSpace: 'pre-wrap' }}>📎 {n.note_text}</div>)}
                {/* three columns, one per camera (Bags / Ring / Main), square tiles in time order */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                  {CAMS.map(cam => (
                    <div key={cam.key} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'center' }}>{cam.label}</div>
                      {s.clips.filter(c => camKey(c.camera_name) === cam.key).map(c => { const mk = marks[c.id] || [], col = mk.find(m => m.highlight_color)?.highlight_color || '#E6B800'; return (
                        <button key={c.id} className="btn" disabled={opening === c.id} onClick={() => play(c, s)} title={mk.length ? mk.map(m => m.note_text || 'Highlight').join(' · ') : undefined}
                          style={{ aspectRatio: '1 / 1', width: '100%', padding: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 10, position: 'relative',
                            ...(mk.length ? { border: `2px solid ${col}`, background: `${col}1A` } : {}) }}>
                          {mk.length > 0 && <span style={{ position: 'absolute', top: 4, right: 6, fontSize: 11, fontWeight: 700, color: col }}>📍{mk.length}</span>}
                          <span style={{ fontSize: 16 }}>▶</span>
                          <span style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 13, fontWeight: 700 }}>{wall(c.recorded_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                          {c.duration_seconds ? <span style={{ fontSize: 10, color: 'var(--text-tertiary)' }}>{Math.round(c.duration_seconds / 60)} min</span> : null}
                        </button>
                      ) })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

      </div>
      </div>
      {player && (
        <FightFootagePlayer noteStudentId={studentId || null} sessionNotes={player.notes || []} videoUrl={player.url} title={`${camLabel(player.clip.camera_name)} — ${wall(player.clip.recorded_at).toLocaleString('en-GB')}`}
          cctvClipId={player.clip.id} storagePath={player.clip.storage_path} isCoach startAt={player.startAt || 0} key={player.clip.id} onClipSwipe={clipSwipe} sidewaysCamera swipeHint={`${camLabel(player.clip.camera_name)} · swipe ← → for the other cameras (same moment), ↑ ↓ for the next file`} onClose={() => setPlayer(null)} />
      )}
    </div>
  )
}
