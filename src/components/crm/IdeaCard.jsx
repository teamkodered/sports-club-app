import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { BRANDS } from '../../lib/postIdeas.js'
import { suggestForIdea } from '../../lib/postMedia.js'
import { dbx } from './MediaLibrary.jsx'

// One idea on 💡 Ideas: folded to a single line until tapped. Open, it shows who's in it,
// suggested pictures from the Library (tap one to use it), the caption, preview and "Add to calendar".
const thumbCache = {}
const fmt = d => (d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')

function IdeaMedia({ idea, chosen, setChosen }) {
  const [items, setItems] = useState(null)
  const [thumbs, setThumbs] = useState({})
  async function load() {
    setItems(null)
    const list = await suggestForIdea(supabase, idea)
    setItems(list)
    const need = list.map(r => r.path).filter(p => !thumbCache[p])
    if (need.length) { try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need })).thumbs) } catch { /* no previews */ } }
    setThumbs({ ...thumbCache })
  }
  useEffect(() => { load() }, [idea.key])
  const ok = r => r.status === 'checked' && r.consent_ok
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>🖼 Suggested pictures <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>— tap one to use it, or leave none for the club graphic</span>
        <button className="btn btn-sm" style={{ marginLeft: 6, fontSize: 11, padding: '1px 6px' }} onClick={load}>🔄</button>
      </div>
      {items === null ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Looking in the Library…</div>
        : !items.length ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Nothing suitable found — the club graphic will be used.</div>
        : <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {items.map(r => (
            <div key={r.id} onClick={() => setChosen(chosen === r.id ? null : r.id)} title={r.path}
              style={{ position: 'relative', width: 92, height: 92, flexShrink: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-secondary)', outline: chosen === r.id ? '3px solid #1D9E75' : 'none' }}>
              {thumbs[r.path] ? <img src={thumbs[r.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 22 }}>{r.kind === 'video' ? '🎬' : '🖼'}</div>}
              {r.kind === 'video' && <span style={{ position: 'absolute', bottom: 3, left: 3, fontSize: 12 }}>▶️</span>}
              <span style={{ position: 'absolute', bottom: 3, right: 3, fontSize: 10, background: ok(r) ? '#1D9E75' : '#EF9F27', color: '#fff', borderRadius: 8, padding: '0 5px' }}>{ok(r) ? '✓' : 'check'}</span>
              {chosen === r.id && <span style={{ position: 'absolute', top: 3, left: 3, fontSize: 10, background: '#1D9E75', color: '#fff', borderRadius: 8, padding: '0 5px' }}>Chosen</span>}
            </div>
          ))}
        </div>}
      {chosen && items?.find(r => r.id === chosen && !ok(r)) && <div style={{ fontSize: 12, color: '#EF9F27', marginTop: 4 }}>This one hasn’t had its consent check yet — do that on the calendar post before it can be approved.</div>}
    </div>
  )
}

export default function IdeaCard({ i, onPlan, onPreview, onGraphic, onCopy, copied }) {
  const [open, setOpen] = useState(false)
  const [cap, setCap] = useState(false)
  const [chosen, setChosen] = useState(null)
  const count = i.people?.length || 0
  const summary = [count ? `${count} ${count === 1 ? 'person' : 'people'}` : '', i.hidden ? `${i.hidden} named only` : '', i.mix || ''].filter(Boolean).join(' · ')
  return (
    <div className="card" style={{ padding: 14, marginBottom: 10, opacity: i.planned ? 0.55 : 1, borderLeft: `4px solid ${BRANDS[i.brand]?.colour || '#888'}` }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', cursor: 'pointer' }}>
        <span style={{ fontSize: 13, color: 'var(--text-tertiary)', width: 12 }}>{open ? '▾' : '▸'}</span>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{i.icon} {i.title}</div>
        {i.planned && <span style={{ fontSize: 12, color: '#1D9E75' }}>✓ In calendar</span>}
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{i.mix ? '' : fmt(i.date)}</span>
      </div>
      {!open && summary && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2, marginLeft: 20 }}>{summary}</div>}
      {open && <>
        {i.groups ? (
          <div style={{ fontSize: 14, marginTop: 6, lineHeight: 1.5 }}>
            {i.groups.map(g => <div key={g.label}><b>{g.icon} {g.label}:</b> {g.names.join(g.ranked ? ' · ' : ', ')}</div>)}
          </div>
        ) : count > 0 && <div style={{ fontSize: 14, marginTop: 6 }}>{i.people.map(p => p.name).join(', ')}</div>}
        {i.hidden > 0 && <div style={{ fontSize: 12, color: '#EF9F27', marginTop: 4 }}>⚠ {i.hidden} without media consent: named as first name + initial only, never in photos or videos ({i.people.filter(p => p.noConsent).map(p => p.name).join(', ')})</div>}
        {i.note && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>ℹ {i.note}</div>}
        <IdeaMedia idea={i} chosen={chosen} setChosen={setChosen} />
        {cap && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, background: 'var(--bg-secondary)', borderRadius: 8, padding: 10, marginTop: 8 }}>{i.caption}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => setCap(c => !c)}>{cap ? 'Hide caption' : '📝 Caption'}</button>
          <button className="btn btn-sm" onClick={() => onPreview(chosen)}>👁 Preview</button>
          <button className="btn btn-sm" onClick={onCopy}>{copied ? '✓ Copied' : 'Copy caption'}</button>
          <button className="btn btn-sm" onClick={onGraphic}>🎨 Graphic</button>
          {i.planned ? <span style={{ fontSize: 13, color: '#1D9E75', alignSelf: 'center' }}>✓ In calendar</span>
            : <button className="btn btn-sm btn-primary" onClick={() => onPlan(chosen)}>📅 Add to calendar{chosen ? ' with this picture' : ''}</button>}
        </div>
      </>}
    </div>
  )
}
