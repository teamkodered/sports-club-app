import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { BRANDS, FREQ_LABEL } from '../../lib/postIdeas.js'
import { suggestForIdea, similarFor } from '../../lib/postMedia.js'
import Help from '../shared/Help.jsx'
import { UploadButton, PosterTile, finishedUrls } from './FinishedPicture.jsx'
import CaptionPicker from './CaptionPicker.jsx'
import { dbx, TagPeople } from './MediaLibrary.jsx'
import { postName } from '../../lib/postIdeas.js'

// One idea on 💡 Ideas: folded to a single line until tapped. Open, it shows who's in it,
// suggested pictures from the Library (tap one to use it), the caption, preview and "Add to calendar".
const thumbCache = {}
const fmt = d => (d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')

function IdeaMedia({ idea, chosen, setChosen, students, onFiles }) {
  const mine = (idea.files || []).filter(f => !f.removed && !f.used)
  const [mineSrc, setMineSrc] = useState({})
  useEffect(() => { let on = true; if (mine.length) finishedUrls(mine.map(f => f.path)).then(m => on && setMineSrc(m)); return () => { on = false } }, [mine.map(f => f.path).join(',')])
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
  async function thumbsFor(paths) {
    const need = paths.filter(p => !thumbCache[p])
    for (let i = 0; i < need.length; i += 20) { try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need.slice(i, i + 20) })).thumbs) } catch { /* compare the rest */ } }
    return thumbCache
  }
  async function load(again) {
    const before = items || []
    setItems(null)
    let list = await suggestForIdea(supabase, idea)
    // 🔄 with a graphic uploaded: the first two become the closest match to it; pictures already picked stay
    const pics = mine.filter(f => f.kind === 'photo').map(f => f.path)
    if (again && pics.length) {
      try {
        const near = await similarFor(supabase, idea, Object.values(await finishedUrls(pics)), thumbsFor, { exclude: [...chosen, ...before.slice(0, 2).map(r => r.id)] })
        list = [...near, ...list.filter(r => !near.some(n => n.id === r.id))]
      } catch { /* the usual suggestions */ }
    }
    if (again && chosen.length) { const keep = before.filter(r => chosen.includes(r.id)); list = [...keep, ...list.filter(r => !keep.some(k => k.id === r.id))] }
    setItems(list)
    // pictures from a post that came back to Ideas are still here
    const lost = chosen.filter(id => !list.some(r => r.id === id))
    if (lost.length) { const { data } = await supabase.from('media_items').select('id, path, kind, status, consent_ok, student_ids, taken_at').in('id', lost); list = [...(data || []), ...list] }
    const need = list.map(r => r.path).filter(p => !thumbCache[p])
    if (need.length) { try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need })).thumbs) } catch { /* no previews */ } }
    setThumbs({ ...thumbCache })
  }
  useEffect(() => { load() }, [idea.key])
  const ok = r => r.status === 'checked' && r.consent_ok
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>🖼 Suggested pictures
        <button className="btn btn-sm" style={{ marginLeft: 6, fontSize: 11, padding: '1px 6px' }} aria-label="Refresh the suggestions" onClick={() => load(true)}>🔄{mine.some(f => f.kind === 'photo') ? ' Find similar' : ''}</button>
        <Help label="About these pictures">{[idea.note && !idea.own ? idea.note : '', 'Tap a picture to add it, and you can pick several. Tap it again to see its consent, and a third time to take it off. With none picked, the club graphic is used.'].filter(Boolean).join('\n\n')}</Help>
      </div>
      {items === null ? <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Looking in the Library…</div>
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
          {mine.map(f => (
            <div key={f.path} style={{ position: 'relative', width: 92, height: 92, flexShrink: 0, borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)', border: '3px solid #1D9E75' }}>
              {f.kind === 'photo' && mineSrc[f.path] ? <img src={mineSrc[f.path]} alt={f.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 22 }}>{f.kind === 'video' ? '🎬' : '🖼'}</div>}
              <button type="button" aria-label={`Take off ${f.name}`} onClick={() => onFiles(idea.files.map(x => x.path === f.path ? { ...x, removed: true } : x))} style={{ position: 'absolute', top: 2, right: 2, width: 28, height: 28, borderRadius: 14, border: 0, background: 'rgba(0,0,0,0.7)', color: '#fff', cursor: 'pointer' }}>✕</button>
            </div>
          ))}
          <PosterTile event={idea.event} folder={`ideas/${idea.stateKey.replace(/[^a-z0-9-]+/gi, '_')}`} files={idea.files} size={92} onAdded={a => onFiles([...(idea.files || []), ...a])} />
          <UploadButton folder={`ideas/${idea.stateKey.replace(/[^a-z0-9-]+/gi, '_')}`} tile={92} label="Upload graphic" onAdded={a => onFiles([...(idea.files || []), ...a])} />
        </div>}
      {(idea.files || []).some(f => f.removed && !f.used) && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
        {idea.files.filter(f => f.removed && !f.used).map(f => <button key={f.path} className="btn btn-sm" style={{ fontSize: 12 }} onClick={() => onFiles(idea.files.map(x => x.path === f.path ? { ...x, removed: false } : x))}>↩ Put back {f.name}</button>)}</div>}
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

export default function IdeaCard({ i, students = {}, onPlan, onPreview, onGraphic, onCopy, copied, onFreq, onFiles, onHide, onEdit }) {
  const [open, setOpen] = useState(false)
  const [cap, setCap] = useState(false)
  const [picked, setPicked] = useState(i.savedCaption)   // one of the ready-made captions, carried onto the post
  const caption = picked ?? i.caption
  const [chosen, setChosen] = useState(i.savedMedia || [])
  const count = i.people?.length || 0
  const summary = [count ? `${count} ${count === 1 ? 'person' : 'people'}` : '', i.hidden ? `${i.hidden} named only` : '', i.mix || '', i.when || ''].filter(Boolean).join(' · ')
  return (
    <div className="card" style={{ padding: 14, marginBottom: 10, opacity: i.trashed || i.planned || i.freq === 'off' ? 0.55 : 1, borderLeft: `4px solid ${BRANDS[i.brand]?.colour || '#888'}` }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', cursor: 'pointer' }}>
        <span style={{ fontSize: 13, color: 'var(--text-tertiary)', width: 12 }}>{open ? '▾' : '▸'}</span>
        <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{i.icon} {i.title}</div>
        {i.planned && <span style={{ fontSize: 12, color: '#1D9E75' }}>✓ In calendar</span>}
        {!i.planned && !i.trashed && i.freq !== 'off' && <button type="button" className="btn btn-sm btn-primary" title="Choose a week in the Planner" aria-label={`Add ${i.title} to the planner`} onClick={e => { e.stopPropagation(); onPlan(chosen, caption) }} style={{ alignSelf: 'flex-start', fontSize: 17, lineHeight: 1, minWidth: 36 }}>+</button>}
        <button type="button" className="btn btn-sm" title={i.trashed ? 'Put this idea back' : 'Hide this idea (you can put it back)'} aria-label={i.trashed ? `Put back ${i.title}` : `Hide ${i.title}`} onClick={e => { e.stopPropagation(); onHide() }} style={{ alignSelf: 'flex-start' }}>{i.trashed ? '↩ Put back' : '🗑'}</button>
      </div>
      {!open && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4, marginLeft: 20 }}>
        {i.type === 'plan' && onFreq && <button className="btn btn-sm" title="How often this idea comes back: press to change" onClick={onFreq}>{FREQ_LABEL[i.freq] || FREQ_LABEL.monthly}</button>}
        {[summary, !i.slug && !i.event ? fmt(i.date) : ''].filter(Boolean).join(' · ')}
      </div>}
      {open && <>
        {i.groups ? (
          <div style={{ fontSize: 14, marginTop: 6, lineHeight: 1.5 }}>
            {i.groups.map(g => <div key={g.label}><b>{g.icon} {g.label}:</b> {g.names.join(g.ranked ? ' · ' : ', ')}</div>)}
          </div>
        ) : count > 0 && <div style={{ fontSize: 14, marginTop: 6 }}>{i.people.map(p => p.name).join(', ')}</div>}
        {i.hidden > 0 && <div style={{ fontSize: 12, color: '#EF9F27', marginTop: 4 }}>⚠ {i.hidden} without media consent: named as first name + initial only, never in photos or videos ({i.people.filter(p => p.noConsent).map(p => p.name).join(', ')})</div>}
        {i.note && i.own && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>{i.note}</div>}
        {i.link && /^https?:/i.test(i.link) && <a href={i.link} target="_blank" rel="noreferrer" style={{ fontSize: 13, display: 'inline-block', marginTop: 6, overflowWrap: 'anywhere' }}>🔗 {i.link}</a>}
        <IdeaMedia idea={i} chosen={chosen} setChosen={setChosen} students={students} onFiles={onFiles} />
        {cap && <CaptionPicker post={{ idea_key: i.key, brand: i.brand, title: i.title }} event={i.event} value={caption} original={i.caption} onPick={setPicked} />}
        {cap && <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, background: 'var(--bg-secondary)', borderRadius: 8, padding: 10, marginTop: 8 }}>{caption || 'No caption yet.'}</div>}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <button className="btn btn-sm" onClick={() => setCap(c => !c)}>{cap ? 'Hide caption' : '📝 Caption'}</button>
          <button className="btn btn-sm" onClick={() => onPreview(chosen, caption)}>👁 Preview</button>
          {cap && caption && <button className="btn btn-sm" onClick={() => onCopy(caption)}>{copied ? '✓ Copied' : 'Copy caption'}</button>}
          {onEdit && <button className="btn btn-sm" onClick={onEdit}>✏️ Edit</button>}
          <button className="btn btn-sm" onClick={onGraphic}>🎨 Graphic</button>
          {i.type === 'plan' && onFreq && <button className="btn btn-sm" title="How often this idea comes back — press to change" onClick={onFreq}>{FREQ_LABEL[i.freq] || FREQ_LABEL.monthly}</button>}
          {i.planned ? <span style={{ fontSize: 13, color: '#1D9E75', alignSelf: 'center' }}>✓ In calendar</span>
            : i.freq === 'off' ? <span style={{ fontSize: 13, color: 'var(--text-tertiary)', alignSelf: 'center' }}>⏸ Off — press the frequency button to turn it back on</span>
            : <button className="btn btn-sm btn-primary" onClick={() => onPlan(chosen, caption)}>🗓 Add to planner{chosen.length ? ` with ${chosen.length} picture${chosen.length === 1 ? '' : 's'}` : ''}</button>}
        </div>
      </>}
    </div>
  )
}
