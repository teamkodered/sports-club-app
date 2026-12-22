import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { footageUrl } from '../../lib/footageUrl.js'
import FightFootagePlayer from './FightFootagePlayer.jsx'

// 🎬 Link media to a note (Dec 2026) -- opponent notes and athlete notes.
// links: [{ id, title }] (fight_footage rows). Shows the linked clips (tap to play) and, when editable,
// '🎬 Link media' with SUGGESTED videos first: ones that mention the opponent / note words, that feature this
// athlete, or that are from around the note's date -- then search everything they can see.
let cache = null
async function loadFootage() {
  if (cache) return cache
  const { data } = await supabase.from('fight_footage').select('id, title, description, tags, kind, link_url, storage_path, uploaded_at, published, events(title, event_date), fight_footage_featured(student_id)').order('uploaded_at', { ascending: false }).limit(1500)
  cache = data || []
  setTimeout(() => { cache = null }, 5 * 60 * 1000)
  return cache
}
const words = t => String(t || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 3 && !['with', 'that', 'this', 'from', 'have', 'they', 'what', 'when', 'were', 'also', 'still', 'their'].includes(w))
const hay = f => `${f.title || ''} ${f.description || ''} ${(f.tags || []).join?.(' ') || ''} ${f.events?.title || ''}`.toLowerCase()

export function suggestMedia(list, { studentId, opponent = '', text = '', date = null }) {
  const opp = String(opponent || '').trim().toLowerCase().replace(/[:\s]+$/, '')
  const kw = [...new Set(words(text))].slice(0, 25)
  const day = date ? new Date(String(date).slice(0, 10) + 'T12:00:00').getTime() : null
  return list.map(f => {
    const h = hay(f); let score = 0; const why = []
    if (opp && h.includes(opp)) { score += 10; why.push('mentions ' + opponent) }
    const hits = kw.filter(w => h.includes(w)); if (hits.length) { score += Math.min(6, hits.length * 2); why.push('matches "' + hits.slice(0, 2).join('", "') + '"') }
    if (studentId && (f.fight_footage_featured || []).some(a => a.student_id === studentId)) { score += 3; why.push('features them') }
    const fd = f.events?.event_date || String(f.uploaded_at || '').slice(0, 10)
    if (day && fd) { const dd = Math.abs(new Date(fd + 'T12:00:00').getTime() - day) / 864e5; if (dd <= 3) { score += 3; why.push('same week') } else if (dd <= 14) score += 1 }
    return { f, score, why }
  }).filter(x => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, 8)
}

export default function MediaLinks({ links = [], onChange, studentId, opponent, text, date, canEdit = true, colour = '#E6B800' }) {
  const [open, setOpen] = useState(false), [all, setAll] = useState(null), [q, setQ] = useState('')
  const [player, setPlayer] = useState(null)
  const list = Array.isArray(links) ? links : []
  useEffect(() => { if (open && !all) loadFootage().then(setAll) }, [open, all])
  const sugg = useMemo(() => all ? suggestMedia(all, { studentId, opponent, text, date }) : [], [all, studentId, opponent, text, date])
  const found = useMemo(() => { const t = q.trim().toLowerCase(); return all && t ? all.filter(f => hay(f).includes(t)).slice(0, 20) : [] }, [all, q])
  const has = id => list.some(l => l.id === id)
  const toggle = f => onChange?.(has(f.id) ? list.filter(l => l.id !== f.id) : [...list, { id: f.id, title: f.title || 'Video' }])
  async function play(l) {
    const all2 = all || await loadFootage(); const f = all2.find(x => x.id === l.id)
    if (!f) { alert('That video is no longer available.'); return }
    if (f.link_url) { window.open(f.link_url, '_blank', 'noopener'); return }
    const d = await footageUrl(f); if (d.error) { alert("Couldn't open this video: " + d.error); return }
    setPlayer({ url: d.url, title: f.title })
  }
  const row = (f, why) => (
    <button key={f.id} type="button" onClick={() => toggle(f)}
      style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, minHeight: 40, padding: '6px 8px', marginBottom: 4, borderRadius: 8, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', fontSize: 13, color: 'var(--text)',
        border: `1px solid ${has(f.id) ? colour : 'var(--border)'}`, background: has(f.id) ? colour + '14' : 'var(--bg)' }}>
      <span style={{ fontSize: 15 }}>{has(f.id) ? '✓' : f.kind === 'study' ? '📚' : '🎬'}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title || 'Video'}</span>
        <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>{why || (f.events?.title ? f.events.title : new Date(f.uploaded_at).toLocaleDateString('en-GB'))}</span>
      </span>
    </button>
  )
  if (!canEdit && !list.length) return null
  return (
    <div style={{ marginTop: 6 }} onClick={e => e.stopPropagation()}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {list.map(l => (
          <span key={l.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 14, border: `1px solid ${colour}88`, background: colour + '12', fontSize: 12 }}>
            <button type="button" onClick={() => play(l)} style={{ all: 'unset', cursor: 'pointer', color: colour, fontWeight: 600 }}>▶ {l.title}</button>
            {canEdit && <button type="button" aria-label={`Unlink ${l.title}`} onClick={() => onChange?.(list.filter(x => x.id !== l.id))} style={{ all: 'unset', cursor: 'pointer', color: 'var(--text-tertiary)', marginLeft: 2 }}>✕</button>}
          </span>
        ))}
        {canEdit && <button type="button" className="btn btn-sm" onClick={() => setOpen(v => !v)} style={{ fontSize: 12, padding: '3px 10px', border: `1px solid ${colour}`, color: colour }}>🎬 Link media {open ? '▲' : '▼'}</button>}
      </div>
      {open && (
        <div style={{ marginTop: 6, padding: 8, borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-secondary)', maxHeight: '50vh', overflowY: 'auto', overscrollBehavior: 'contain' }}>
          {!all ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Loading videos…</div> : <>
            <div style={{ fontSize: 11, letterSpacing: 1, color: 'var(--text-secondary)', textTransform: 'uppercase', margin: '2px 2px 6px' }}>Suggested</div>
            {sugg.length ? sugg.map(x => row(x.f, x.why.join(' · '))) : <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 6 }}>No obvious matches -- search below.</div>}
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search all videos" style={{ width: '100%', margin: '6px 0', boxSizing: 'border-box' }} />
            {found.map(f => row(f))}
            {q.trim() && !found.length && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Nothing found.</div>}
          </>}
        </div>
      )}
      {player && <FightFootagePlayer videoUrl={player.url} title={player.title} onClose={() => setPlayer(null)} />}
    </div>
  )
}
