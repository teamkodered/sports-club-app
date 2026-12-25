import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { BRANDS, FREQ_LABEL } from '../../lib/postIdeas.js'
import { suggestForIdea } from '../../lib/postMedia.js'
import { dbx, TagPeople } from './MediaLibrary.jsx'
import { postName } from '../../lib/postIdeas.js'

// One idea on 💡 Ideas: folded to a single line until tapped. Open, it shows who's in it,
// suggested pictures from the Library (tap one to use it), the caption, preview and "Add to calendar".
const thumbCache = {}
const fmt = d => (d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')

function IdeaMedia({ idea, chosen, setChosen, students }) {
  const [active, setActive] = useState(null)   // the picture whose consent panel is showing
  function tap(id) {
    if (!chosen.includes(id)) { setChosen([...chosen, id]); setActive(id) }
    else if (active !== id) setActive(id)
    else { setChosen(chosen.filter(x => x !== id)); setActive(null) }
  }
  const [items, setItems] = useState(null)
  const [thumbs, setThumbs] = useState({})
  const [tagging, setTagging] = useState(false)
  const [big, setBig] = useState(null)
  // consent check right here: tag who's in it (media consent can be switched in the same box) or "no one recognisable"
  async function check(it, patch) {
    const { data, error } = await supabase.from('media_items').update({ ...patch, status: 'checked', checked_at: new Date().toISOString() })
      .eq('id', it.id).select('id, path, kind, status, consent_ok, student_ids, taken_at')
    if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
    setItems(list => list.map(x => x.id === it.id ? data[0] : x))           // the database decides consent
  }
  async function view(it) {
    setBig({ id: it.id, src: thumbs[it.path] })
    try {
      if (it.kind === 'video') { const r = await dbx('link', { path: it.path }); setBig(b => b?.id === it.id ? { ...b, video: r.url } : b) }
      else { const r = await dbx('image', { path: it.path }); setBig(b => b?.id === it.id ? { ...b, src: r.dataUrl } : b) }
    } catch { /* keep the preview */ }
  }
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
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>🖼 Suggested pictures <span style={{ fontWeight: 400, color: 'var(--text-tertiary)' }}>— tap to add (you can pick several; tap again to see its consent, a third time to remove). None = the club graphic</span>
        <button className="btn btn-sm" style={{ marginLeft: 6, fontSize: 11, padding: '1px 6px' }} onClick={load}>🔄</button>
      </div>
      {items === null ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Looking in the Library…</div>
        : !items.length ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Nothing suitable found — the club graphic will be used.</div>
        : <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {items.map(r => (
            <div key={r.id} onClick={() => tap(r.id)} title={r.path}
              style={{ position: 'relative', width: 92, height: 92, flexShrink: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-secondary)', outline: chosen.includes(r.id) ? (active === r.id ? '3px solid #fff' : '3px solid #1D9E75') : 'none' }}>
              {thumbs[r.path] ? <img src={thumbs[r.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 22 }}>{r.kind === 'video' ? '🎬' : '🖼'}</div>}
              {r.kind === 'video' && <span style={{ position: 'absolute', bottom: 3, left: 3, fontSize: 12 }}>▶️</span>}
              <span style={{ position: 'absolute', bottom: 3, right: 3, fontSize: 10, background: ok(r) ? '#1D9E75' : '#EF9F27', color: '#fff', borderRadius: 8, padding: '0 5px' }}>{ok(r) ? '✓' : 'check'}</span>
              {chosen.includes(r.id) && <span style={{ position: 'absolute', top: 3, left: 3, fontSize: 11, fontWeight: 700, background: '#1D9E75', color: '#fff', borderRadius: 8, padding: '0 6px' }}>{chosen.indexOf(r.id) + 1}</span>}
            </div>
          ))}
        </div>}
      {(() => {
        const it = active && chosen.includes(active) && items?.find(r => r.id === active)
        if (!it) return null
        const tagged = (it.student_ids || []).map(id => students[id]).filter(Boolean)
        const noC = tagged.filter(s => s.media_restriction !== 'Yes')
        return (
          <div style={{ marginTop: 6, fontSize: 13 }}>
            <div>
              {it.status !== 'checked' ? <span style={{ color: '#EF9F27' }}>Consent not checked yet — say who’s in it, or that no one is recognisable.</span>
                : !tagged.length ? <span style={{ color: '#1D9E75' }}>✓ No one recognisable</span>
                : tagged.map(s => <span key={s.id} style={{ marginRight: 8, color: s.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>{postName(s)} {s.media_restriction === 'Yes' ? '✓' : '⚠'}</span>)}
            </div>
            {it.status === 'checked' && !ok(it) && <div style={{ color: '#E24B4A', marginTop: 2 }}>⚠ Can’t be used{noC.length ? ` — no media consent: ${noC.map(postName).join(', ')}` : ''}. Pick another picture.</div>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              <button className="btn btn-sm" onClick={() => view(it)}>🔍 View</button>
              <button className="btn btn-sm" onClick={() => setTagging(true)}>👤 Tag people</button>
              <button className="btn btn-sm" onClick={() => check(it, { no_one_identifiable: true, student_ids: [] })}>🙈 No one recognisable</button>
            </div>
            {tagging && <TagPeople students={students} count={1} items={[it]} onClose={() => setTagging(false)}
              onSave={ids => { setTagging(false); check(it, { student_ids: [...new Set([...(it.student_ids || []), ...ids])], no_one_identifiable: false }) }} />}
          </div>
        )
      })()}
      {big && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }} onClick={() => setBig(null)}>
          {big.video ? <video src={big.video} controls muted playsInline autoPlay style={{ maxWidth: '100%', maxHeight: '90vh' }} onClick={e => e.stopPropagation()} />
            : big.src ? <img src={big.src} alt="" style={{ maxWidth: '100%', maxHeight: '90vh', objectFit: 'contain' }} /> : <div style={{ color: '#fff' }}>Loading…</div>}
        </div>
      )}
    </div>
  )
}

export default function IdeaCard({ i, students = {}, onPlan, onPreview, onGraphic, onCopy, copied, onFreq }) {
  const [open, setOpen] = useState(false)
  const [cap, setCap] = useState(false)
  const [chosen, setChosen] = useState([])
  const count = i.people?.length || 0
  const summary = [count ? `${count} ${count === 1 ? 'person' : 'people'}` : '', i.hidden ? `${i.hidden} named only` : '', i.mix || '', i.when || ''].filter(Boolean).join(' · ')
  return (
    <div className="card" style={{ padding: 14, marginBottom: 10, opacity: i.planned || i.freq === 'off' ? 0.55 : 1, borderLeft: `4px solid ${BRANDS[i.brand]?.colour || '#888'}` }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', cursor: 'pointer' }}>
        <span style={{ fontSize: 13, color: 'var(--text-tertiary)', width: 12 }}>{open ? '▾' : '▸'}</span>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{i.icon} {i.title}</div>
        {i.planned && <span style={{ fontSize: 12, color: '#1D9E75' }}>✓ In calendar</span>}
        {i.type === 'plan' && onFreq && <button className="btn btn-sm" title="How often this idea comes back — press to change" onClick={e => { e.stopPropagation(); onFreq() }}>{FREQ_LABEL[i.freq] || FREQ_LABEL.monthly}</button>}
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
        <IdeaMedia idea={i} chosen={chosen} setChosen={setChosen} students={students} />
        {cap && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, background: 'var(--bg-secondary)', borderRadius: 8, padding: 10, marginTop: 8 }}>{i.caption}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => setCap(c => !c)}>{cap ? 'Hide caption' : '📝 Caption'}</button>
          <button className="btn btn-sm" onClick={() => onPreview(chosen)}>👁 Preview</button>
          <button className="btn btn-sm" onClick={onCopy}>{copied ? '✓ Copied' : 'Copy caption'}</button>
          <button className="btn btn-sm" onClick={onGraphic}>🎨 Graphic</button>
          {i.type === 'plan' && onFreq && <button className="btn btn-sm" title="How often this idea comes back — press to change" onClick={onFreq}>{FREQ_LABEL[i.freq] || FREQ_LABEL.monthly}</button>}
          {i.planned ? <span style={{ fontSize: 13, color: '#1D9E75', alignSelf: 'center' }}>✓ In calendar</span>
            : i.freq === 'off' ? <span style={{ fontSize: 13, color: 'var(--text-tertiary)', alignSelf: 'center' }}>⏸ Off — press the frequency button to turn it back on</span>
            : <button className="btn btn-sm btn-primary" onClick={() => onPlan(chosen)}>📅 Add to calendar{chosen.length ? ` with ${chosen.length} picture${chosen.length === 1 ? '' : 's'}` : ''}</button>}
        </div>
      </>}
    </div>
  )
}
