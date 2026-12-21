import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import FightFootagePlayer from './FightFootagePlayer.jsx'
import { camLabel, wall } from './SessionFootage.jsx'

// 🎥 Athlete app: CCTV clips from MY sessions (the ones the coaches have opened up). Nothing shows if
// it's switched off or there are no clips.
const fmtDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
// notes: the athlete's notes log -- sessions with a 📎 attached note are highlighted, the notes show under them,
// and '🔍 Search notes' / '📝 With notes' filter the list. onDate: only that day's footage (Sessions calendar popup).
export default function MySessionFootage({ days = 45, viewerName = null, memberId = null, notes = [], onDate = null, label = '' }) {
  const [openDay, setOpenDay] = useState(null)   // which day's clips are showing
  const [rows, setRows] = useState(null), [open, setOpen] = useState(!!onDate), [q, setQ] = useState(''), [onlyNotes, setOnlyNotes] = useState(false), [player, setPlayer] = useState(null), [opening, setOpening] = useState(null)
  useEffect(() => { supabase.rpc('kc_my_session_footage', { p_days: days }).then(({ data, error }) => setRows(error ? [] : (data || []))) }, [days])
  if (onDate && rows && !rows.some(r => r.session_date === onDate)) return <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>🎥 No footage for this session{rows ? '' : ' yet'}.</div>
  if (!rows || !rows.length) return null
  const sessionNotes = (date, lbl) => (notes || []).filter(n => n.session_date === date && (!n.session_label || !lbl || n.session_label === lbl || !rows.some(r => r.session_date === date && r.label === n.session_label)))
  const sessions = []
  rows.forEach(r => {
    const k = r.session_date + '|' + r.label
    let s = sessions.find(x => x.k === k)
    if (!s) { s = { k, date: r.session_date, label: r.label, ws: r.win_start, clips: [] }; sessions.push(s) }
    if (!s.clips.some(c => c.clip_id === r.clip_id)) s.clips.push(r)
  })
  sessions.forEach(s => { s.notes = sessionNotes(s.date, s.label) })
  const ql = q.trim().toLowerCase()
  let shown = onDate ? sessions.filter(s => s.date === onDate) : sessions
  if (onDate && label && shown.some(s => s.label === label)) shown = shown.filter(s => s.label === label)
  if (onlyNotes) shown = shown.filter(s => s.notes.length)
  if (ql) shown = shown.filter(s => s.notes.some(n => String(n.note_text || '').toLowerCase().includes(ql)) || s.label.toLowerCase().includes(ql))
  const withNotes = sessions.filter(s => s.notes.length).length
  async function play(c, s) {
    setOpening(c.clip_id)
    const { data: { session } } = await supabase.auth.getSession()
    const { data, error } = await supabase.functions.invoke('cctv-presigned-url', { body: { storage_path: c.storage_path }, headers: { Authorization: `Bearer ${session?.access_token}` } })
    setOpening(null)
    if (error || data?.error) return alert("Couldn't open the clip: " + (data?.error || error.message))
    const startAt = Math.max(0, Math.round((new Date(s.ws) - wall(c.recorded_at)) / 1000))
    setPlayer({ url: data.url, clip: c, startAt, notes: s.notes || [] })
  }
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', alignItems: 'center', gap: 8 }}>
        <b style={{ flex: 1, fontSize: 14 }}>{onDate ? '🎥 Footage from this session' : '🎥 My session footage'}</b>
        {!onDate && <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{sessions.length} session{sessions.length === 1 ? '' : 's'}{withNotes ? ` · 📎 ${withNotes} with notes` : ''} {open ? '▲' : '▼'}</span>}
      </button>
      {open && !onDate && (
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search notes" style={{ flex: 1, minWidth: 0 }} />
          <button type="button" className="btn btn-sm" aria-pressed={onlyNotes} onClick={() => setOnlyNotes(v => !v)}
            style={{ border: `1px solid ${onlyNotes ? '#E6B800' : 'var(--border-strong)'}`, color: onlyNotes ? '#E6B800' : undefined, whiteSpace: 'nowrap' }}>📎 With notes</button>
        </div>
      )}
      {open && !onDate && (ql || onlyNotes) && !shown.length && <div style={{ fontSize: 13, color: 'var(--text-tertiary)', marginTop: 8 }}>No sessions match.</div>}
      {open && shown.map(s => (
        <div key={s.k} style={{ borderTop: onDate ? 'none' : '1px solid var(--border)', paddingTop: 8, marginTop: 8, ...(s.notes.length && !onDate ? { borderLeft: '3px solid #E6B800', paddingLeft: 8 } : {}) }}>
          {/* each day starts folded -- press the day to show its clips */}
          <button type="button" onClick={() => setOpenDay(d => d === s.k ? null : s.k)} aria-expanded={openDay === s.k}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', width: '100%', minHeight: 40, fontSize: 14, fontWeight: 700 }}>
            <span style={{ flex: 1 }}>{fmtDay(s.date)} · {s.label}{s.notes.length > 0 && <span style={{ marginLeft: 6, fontSize: 11, color: '#E6B800' }}>📎 {s.notes.length} note{s.notes.length === 1 ? '' : 's'}</span>}</span>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)', fontWeight: 400 }}>{s.clips.length} clip{s.clips.length === 1 ? '' : 's'} {openDay === s.k ? '▲' : '▼'}</span>
          </button>
          {/* big, easy-to-tap clip buttons: two per row, camera above the time */}
          {(openDay === s.k || onDate || (ql && s.notes.length)) && !onDate && s.notes.map(n => (
            <div key={n.id} style={{ margin: '4px 0 6px', padding: '6px 10px', borderRadius: 8, border: '1px solid #E6B80066', background: '#E6B8000F', fontSize: 13, whiteSpace: 'pre-wrap' }}>📎 {n.note_text}</div>
          ))}
          {(openDay === s.k || onDate) && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, margin: '6px 0 4px' }}>
            {s.clips.map(c => (
              <button key={c.clip_id} type="button" className="btn" disabled={opening === c.clip_id} onClick={() => play(c, s)}
                style={{ minHeight: 56, padding: '10px 12px', justifyContent: 'flex-start', gap: 10, fontSize: 15, textAlign: 'left' }}>
                <span style={{ fontSize: 22, lineHeight: 1 }}>{opening === c.clip_id ? '⏳' : '▶️'}</span>
                <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
                  <b>{camLabel(c.camera_name)}</b>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{wall(c.recorded_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
              </button>
            ))}
          </div>}
        </div>
      ))}
      {player && <FightFootagePlayer athleteNotes noteMemberId={memberId} sessionNotes={player.notes} viewerName={viewerName} videoUrl={player.url} autoPlay startAt={player.startAt} cctvClipId={player.clip.clip_id} storagePath={player.clip.storage_path} title={`${camLabel(player.clip.camera_name)} — ${wall(player.clip.recorded_at).toLocaleString('en-GB')}`} onClose={() => setPlayer(null)} />}
    </div>
  )
}
