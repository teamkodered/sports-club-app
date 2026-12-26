import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { postName } from '../../lib/postIdeas.js'
import { isAthlete } from '../../lib/athletes.js'
import { suggestMedia, similarFor, offTarget } from '../../lib/postMedia.js'
import { dbx, TagPeople } from './MediaLibrary.jsx'
import BoutResult from './BoutResult.jsx'
import ZoomPhoto from './ZoomPhoto.jsx'
import FinishedPicture, { AddFinished, PosterTile, finishedUrls, liveFiles } from './FinishedPicture.jsx'

// The "look" of a calendar post: 2 Library options + a branded graphic. Admin picks one,
// checks consent on it, then approves. The database refuses approval if the consent check fails.

const thumbCache = {}
const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '')

export default function PostLook({ post, students, onPatch, captionOpen, onCopy, event }) {
  const [items, setItems] = useState({})       // id -> media_items row
  const [thumbs, setThumbs] = useState({})     // path -> dataUrl
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [tagFor, setTagFor] = useState(null)

  const mine = liveFiles(post)                  // graphics you've uploaded to this post
  const [mineSrc, setMineSrc] = useState({})
  useEffect(() => { let on = true; if (mine.length) finishedUrls(mine.map(f => f.path)).then(m => on && setMineSrc(m)); return () => { on = false } }, [mine.map(f => f.path).join(',')])
  const options = post.media_options || []
  const chosen = post.media_item_ids || []
  const ids = [...new Set([...options, ...chosen])]
  // 🏆 Reels: no lost bouts, and TKR / KRBA bouts must be marked as won (the database checks this too)
  const boutStop = it => !it || post.format !== 'reel' ? null
    : it.bout_result === 'loss' ? 'Lost bout: it can’t go in a reel.'
    : (['KR', 'KRBA'].includes(post.brand) || isAthlete(post.brand)) && it.category === 'fight' && it.bout_result !== 'win' ? 'Mark this bout as won before it goes in a reel.' : null
  const usable = it => cleared(it) && !boutStop(it)
  const cleared = it => it && !it.no_socials && it.status === 'checked' && it.consent_ok && (it.student_ids || []).every(id => students[id]?.media_restriction === 'Yes')

  async function loadItems() {
    if (!ids.length) return
    const { data } = await supabase.from('media_items').select('*').in('id', ids)
    const map = Object.fromEntries((data || []).map(r => [r.id, r]))
    // 🥋 a fight clip suggested earlier for a PKA post: swap the suggestions (anything already chosen stays)
    if (post.look_status !== 'approved' && options.some(id => !chosen.includes(id) && offTarget(post, map[id]))) return more()
    setItems(map)
    const need = (data || []).map(r => r.path).filter(p => !thumbCache[p])
    if (need.length) {
      try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need })).thumbs) } catch { /* previews only */ }
    }
    setThumbs({ ...thumbCache })
  }
  useEffect(() => { loadItems() }, [ids.join(',')])

  // A post with no options yet gets them automatically.
  useEffect(() => {
    if (!options.length && (post.use_finished || post.look_status === 'options') && !post.use_graphic) more([])
  }, [post.id])

  async function thumbsFor(paths) {
    const need = paths.filter(p => !thumbCache[p])
    for (let i = 0; i < need.length; i += 20) { try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need.slice(i, i + 20) })).thumbs) } catch { /* compare the rest */ } }
    return thumbCache
  }
  async function more(exclude = options) {
    setBusy(true)
    try {
      const pics = mine.filter(f => f.kind === 'photo').map(f => f.path)
      const wanted = exclude.length && pics.length ? Object.values(await finishedUrls(pics)) : []
      const next = wanted.length ? (await similarFor(supabase, post, wanted, thumbsFor, { exclude: [...exclude, ...chosen] })).map(x => x.id).concat(options.slice(2, 3))
        : await suggestMedia(supabase, post, [...exclude, ...chosen])
      if (next.length) await onPatch({ media_options: next })
      else if (exclude.length) alert('No more matching files in the Library for this post.')
    } catch (e) { alert('Could not get options: ' + e.message) }
    setBusy(false)
  }
  // several pictures per post: tap "Add to post" on each; "Remove from post" takes one off
  const choose = id => {
    const next = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]
    return onPatch({ media_item_ids: next, use_graphic: false, use_finished: !next.length && !!post.use_finished, look_status: next.length || post.use_finished ? 'chosen' : 'options' })
  }
  const chooseGraphic = () => onPatch({ media_item_ids: [], use_graphic: true, use_finished: false, look_status: 'chosen' })

  async function open(it) {
    setViewing({ ...it, big: null, video: null })
    try {
      if (it.kind === 'video') { const r = await dbx('link', { path: it.path }); setViewing(v => v?.id === it.id ? { ...v, video: r.url } : v) }
      else { const r = await dbx('image', { path: it.path }); setViewing(v => v?.id === it.id ? { ...v, big: r.dataUrl } : v) }
    } catch (e) { setViewing(v => v?.id === it.id ? { ...v, loadError: e.message } : v) }
  }
  async function patchItem(it, patch) {
    const { data, error } = await supabase.from('media_items').update({ ...patch, status: 'checked', checked_at: new Date().toISOString() }).eq('id', it.id).select('*')
    if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
    setItems(m => ({ ...m, [it.id]: data[0] }))                 // the database decides consent
    setViewing(v => v?.id === it.id ? { ...v, ...data[0] } : v)
  }

  const Tile = ({ id, label }) => {
    const it = items[id], on = !post.use_finished && chosen.includes(id)
    return (
      <div style={{ width: 88, flexShrink: 0 }}>
        <div onClick={() => it && open(it)} style={{ position: 'relative', width: 88, height: 88, borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)', cursor: 'pointer', outline: on ? '3px solid #1D9E75' : 'none' }}>
          {it && thumbs[it.path] ? <img src={thumbs[it.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 24 }}>{it?.kind === 'video' ? '🎬' : '🖼'}</div>}
          {it?.kind === 'video' && <span style={{ position: 'absolute', bottom: 4, left: 4, fontSize: 14 }}>▶️</span>}
          {it && <span style={{ position: 'absolute', bottom: 4, right: 4, fontSize: 11, background: usable(it) ? '#1D9E75' : it.status === 'checked' ? '#E24B4A' : '#EF9F27', color: '#fff', borderRadius: 10, padding: '0 6px' }}>
            {usable(it) ? '✓' : it.no_socials ? '🚫' : cleared(it) && boutStop(it) ? '🏆?' : it.status === 'checked' ? '⚠' : 'check'}</span>}
          {on && <span style={{ position: 'absolute', top: 4, left: 4, fontSize: 11, fontWeight: 700, background: '#1D9E75', color: '#fff', borderRadius: 10, padding: '0 6px' }}>{chosen.indexOf(id) + 1}</span>}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>{label}{it?.taken_at ? ` · ${fmtDate(it.taken_at)}` : ''}</div>
      </div>
    )
  }

  const approved = post.look_status === 'approved'
  const chosenOk = post.use_graphic || (chosen.length > 0 && chosen.every(id => usable(items[id])))

  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>Look</span>
        {!post.use_finished && <span className={`badge ${approved ? 'badge-green' : post.look_status === 'chosen' ? 'badge-blue' : 'badge-gray'}`} style={{ fontSize: 11 }}>
          {approved ? '✓ Approved' : post.look_status === 'chosen' ? 'Chosen — needs approval' : 'Options ready — add one or more'}
        </span>}
        {busy && <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Finding options…</span>}
      </div>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '4px 4px 4px' }}>
        {chosen.filter(id => !options.includes(id)).map(id => <Tile key={id} id={id} label="Chosen" />)}
        {options.filter(id => !items[id]?.no_socials || chosen.includes(id)).map((id, n) => <Tile key={id} id={id} label={`Option ${n + 1}`} />)}
        {post.use_graphic && <div style={{ width: 88, flexShrink: 0 }}>
          <div style={{ width: 88, height: 88, borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 13, textAlign: 'center', background: 'var(--bg-secondary)', outline: '3px solid #1D9E75' }}><span style={{ fontSize: 26 }}>🎨</span>Branded graphic</div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>Chosen · no people</div>
        </div>}
        {/* what you've uploaded sits next to the Library options, so no choice is lost */}
        {mine.map(f => (
          <div key={f.path} style={{ width: 88, flexShrink: 0 }}>
            <button type="button" disabled={approved} aria-pressed={!!post.use_finished} aria-label={`Use your graphic ${f.name}`} onClick={() => !post.use_finished && onPatch({ use_finished: true, use_graphic: false, look_status: 'chosen' })}
              style={{ width: 88, height: 88, padding: 0, border: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-secondary)', outline: post.use_finished ? '3px solid #1D9E75' : 'none' }}>
              {f.kind === 'photo' && mineSrc[f.path] ? <img src={mineSrc[f.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <span style={{ fontSize: 24 }}>{f.kind === 'video' ? '🎬' : '🖼'}</span>}
            </button>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2 }}>Your graphic</div>
          </div>
        ))}
        {!approved && <PosterTile event={event} folder={post.id} files={post.finished_files} size={88} onAdded={a => onPatch({ finished_files: [...(post.finished_files || []), ...a], use_finished: true, use_graphic: false, finished_checked: false, finished_bout: null, look_status: 'chosen' })} />}
        {!approved && <AddFinished post={post} onPatch={onPatch} label="Upload graphic" tile={88} />}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
        {!approved && <button className="btn btn-sm" disabled={busy} onClick={() => more()}>🔄 {mine.some(f => f.kind === 'photo') ? 'Find similar' : 'New options'}</button>}
        {!approved && !post.use_graphic && <button className="btn btn-sm" onClick={chooseGraphic}>Use the graphic</button>}
        {!post.use_finished && post.look_status === 'chosen' && (
          <button className="btn btn-sm btn-primary" disabled={!chosenOk} title={chosenOk ? '' : 'Check consent on the chosen media first'}
            onClick={() => onPatch({ look_status: 'approved' })}>✓ Approve look</button>
        )}
        {!post.use_finished && post.look_status === 'chosen' && !chosenOk && <span style={{ fontSize: 12, color: '#EF9F27', alignSelf: 'center' }}>{chosen.some(id => cleared(items[id]) && boutStop(items[id])) ? 'A bout in this reel isn’t marked as won yet. Open it to mark it.' : 'Open the chosen media and check who’s in it before approving.'}</span>}
        {!post.use_finished && approved && <button className="btn btn-sm" onClick={() => onPatch({ look_status: 'chosen' })}>Undo approval</button>}
        {!post.use_finished && approved && chosen.map(id => items[id] && (
          <button key={id} className="btn btn-sm" onClick={async () => { try { window.open((await dbx('link', { path: items[id].path })).url, '_blank') } catch (e) { alert(e.message) } }}>⬇ Download</button>
        ))}
      </div>

      {post.use_finished && <FinishedPicture event={event} post={post} students={students} onPatch={onPatch} captionOpen={captionOpen} onCopy={onCopy} />}

      {viewing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) setViewing(null) }}>
          <div className="card" style={{ maxWidth: 820, margin: '0 auto', padding: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <div style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{viewing.event_name || viewing.path}</div>
              <button className="btn btn-sm" onClick={() => setViewing(null)}>✕</button>
            </div>
            {viewing.loadError ? <div style={{ padding: 20, color: '#E24B4A' }}>{viewing.loadError}</div>
              : viewing.kind === 'video' ? (viewing.video ? <video data-bout src={viewing.video} controls muted playsInline style={{ width: '100%', maxHeight: '60vh', borderRadius: 8, background: '#000' }} /> : <div style={{ padding: 40, textAlign: 'center' }}>Loading video…</div>)
              : (viewing.big || thumbs[viewing.path]) ? <ZoomPhoto src={viewing.big || thumbs[viewing.path]} name={viewing.event_name || ''} />
              : <div style={{ padding: 40, textAlign: 'center' }}>Loading…</div>}
            <div style={{ fontSize: 14, marginTop: 8 }}>
              {viewing.status !== 'checked' ? <span style={{ color: '#EF9F27' }}>Consent not checked yet — say who’s in it, or that no one is recognisable.</span>
                : viewing.no_one_identifiable && !(viewing.student_ids || []).length ? <span style={{ color: '#1D9E75' }}>✓ No one recognisable</span>
                : (viewing.student_ids || []).map(id => students[id]).filter(Boolean).map(s => (
                  <span key={s.id} style={{ marginRight: 8, color: s.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>{postName(s)} {s.media_restriction === 'Yes' ? '✓' : '⚠ no consent'}</span>
                ))}
            </div>
            {viewing.no_socials ? <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 4 }}>🚫 Marked Not for socials — it can’t go in a post.</div>
              : viewing.status === 'checked' && !cleared(viewing) && <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 4 }}>⚠ Can’t be used — someone tagged hasn’t got media consent. Press 🔄 New options for others.</div>}
            {boutStop(viewing) && <div style={{ fontSize: 13, color: '#EF9F27', marginTop: 4 }}>🏆 {boutStop(viewing)}</div>}
            <BoutResult item={viewing} onSaved={row => { setItems(m => ({ ...m, [row.id]: { ...m[row.id], ...row } })); setViewing(v => v?.id === row.id ? { ...v, ...row } : v) }} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <button className="btn btn-sm" onClick={() => setTagFor(viewing)}>👤 Tag people</button>
              <button className="btn btn-sm" onClick={() => patchItem(viewing, { no_one_identifiable: true, student_ids: [] })}>🙈 No one recognisable</button>
              {!approved && (!viewing.no_socials || chosen.includes(viewing.id)) && <button className="btn btn-sm btn-primary" onClick={() => { choose(viewing.id); setViewing(null) }}>{chosen.includes(viewing.id) ? 'Remove from post' : '➕ Add to post'}</button>}
            </div>
          </div>
        </div>
      )}
      {tagFor && <TagPeople students={students} count={1} items={[tagFor]} onClose={() => setTagFor(null)}
        onSave={pick => { patchItem(tagFor, { student_ids: [...new Set([...(tagFor.student_ids || []), ...pick])], no_one_identifiable: false }); setTagFor(null) }} />}
    </div>
  )
}
