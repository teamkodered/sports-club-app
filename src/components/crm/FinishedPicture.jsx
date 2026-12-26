import { isAthlete } from '../../lib/athletes.js'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { postName } from '../../lib/postIdeas.js'
import { TagPeople } from './MediaLibrary.jsx'
import ZoomPhoto from './ZoomPhoto.jsx'
import { datedPoster } from '../../lib/posterDate.js'

// 🖼 A finished picture (or short video) kept on the post, ready to save and share. Admins only, stored privately.
// Someone has to say who's in it before it can be approved; the database checks consent as well.
const BUCKET = 'post-media'
const MAX = 50 * 1024 * 1024
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }
export const liveFiles = p => (p?.finished_files || []).filter(f => !f.removed)
const urls = {}                                                      // path -> { url, at }
export async function finishedUrls(paths) {
  const need = paths.filter(p => !urls[p] || Date.now() - urls[p].at > 50 * 60e3)
  if (need.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600)
    ;(data || []).forEach(r => { if (r.signedUrl) urls[r.path] = { url: r.signedUrl, at: Date.now() } })
  }
  return Object.fromEntries(paths.filter(p => urls[p]).map(p => [p, urls[p].url]))
}

export function UploadButton({ folder, onAdded, label, primary, tile }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  async function pick(e) {
    const files = [...e.target.files]; e.target.value = ''
    if (!files.length) return
    const bad = files.find(f => !TYPES[f.type])
    if (bad) return alert(`“${bad.name}” can’t be added. Use a JPG, PNG or WebP picture, or an MP4 or MOV video.`)
    const big = files.find(f => f.size > MAX)
    if (big) return alert(`“${big.name}” is ${Math.round(big.size / 1048576)} MB. The most it can be is 50 MB.`)
    setBusy(true)
    const added = []
    for (const f of files) {
      const path = `${folder}/${Date.now()}-${added.length}.${TYPES[f.type]}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, f, { contentType: f.type })
      if (error) { alert(`“${f.name}” wasn’t added: ${error.message}`); break }
      added.push({ path, name: f.name, kind: f.type.startsWith('video') ? 'video' : 'photo' })
    }
    if (added.length) await onAdded(added)
    setBusy(false)
  }
  return <>
    <input ref={input} type="file" multiple accept={Object.keys(TYPES).join(',')} onChange={pick} style={{ display: 'none' }} aria-label="Graphic to upload" />
    {tile ? <button type="button" disabled={busy} onClick={() => input.current.click()} style={{ width: tile, height: tile, flexShrink: 0, font: 'inherit', fontSize: 13, color: 'var(--text)', borderRadius: 8, cursor: 'pointer', border: '1.5px dashed var(--border-strong)', background: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 4 }}>
        <span style={{ fontSize: 24 }} aria-hidden="true">{busy ? '⏳' : '⬆️'}</span>{busy ? 'Adding…' : label}</button>
      : <button className={`btn btn-sm${primary ? ' btn-primary' : ''}`} disabled={busy} onClick={() => input.current.click()}>{busy ? 'Adding…' : label}</button>}
  </>
}
// a notice's poster, copied into the posts' own storage so it can be used like any other graphic
export async function copyPoster({ poster, stamp, date, title }, folder) {
  try {
    const dated = stamp && date
    const blob = dated ? await datedPoster(poster, date) : await (await fetch(poster)).blob()
    if (!TYPES[blob.type]) throw new Error('it isn’t a JPG, PNG or WebP')
    const path = `${folder}/${Date.now()}-poster.${TYPES[blob.type]}`
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type })
    if (error) throw error
    return [{ path, name: `${title} poster.${TYPES[blob.type]}`, kind: 'photo', poster, ...(dated ? { date } : {}) }]
  } catch (e) { alert('The poster wasn’t added: ' + e.message); return [] }
}
export function PosterTile({ event, folder, files, size, onAdded }) {
  const [busy, setBusy] = useState(false)
  if (!event?.poster || (files || []).some(f => f.poster === event.poster && !f.removed && (!event.stamp || f.date === event.date))) return null
  return (
    <button type="button" disabled={busy} aria-label="Use the notice poster" onClick={async () => { setBusy(true); const a = await copyPoster(event, folder); if (a.length) await onAdded(a); setBusy(false) }}
      style={{ position: 'relative', width: size, height: size, flexShrink: 0, padding: 0, border: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: 'var(--bg-secondary)', font: 'inherit' }}>
      <img src={event.poster} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, fontSize: 11, padding: '3px 2px', background: 'rgba(0,0,0,0.75)', color: '#fff' }}>{busy ? 'Adding…' : event.posterFrom ? 'Old poster' : event.stamp && event.date ? 'With the date' : 'Use poster'}</span>
    </button>
  )
}
export function AddFinished({ post, onPatch, label = '➕ Add finished picture', tile }) {
  return <UploadButton folder={post.id} label={label} tile={tile} onAdded={added => onPatch({ finished_files: [...(post.finished_files || []), ...added], use_finished: true, use_graphic: false, finished_checked: false, finished_bout: null, look_status: 'chosen' })} />
}

export default function FinishedPicture({ post, students, onPatch, captionOpen, onCopy, event }) {
  const files = liveFiles(post), gone = (post.finished_files || []).filter(f => f.removed)
  const [src, setSrc] = useState({})
  const [failed, setFailed] = useState(false)
  const [blobs, setBlobs] = useState({})
  const [tagging, setTagging] = useState(false)
  const [copied, setCopied] = useState(false)
  const people = (post.finished_people || []).map(id => students[id] || { id, unknown: true })
  const noConsent = people.filter(s => s.media_restriction !== 'Yes')
  const checked = post.finished_checked, reel = post.format === 'reel'
  const askBout = reel && (['KR', 'KRBA'].includes(post.brand) || isAthlete(post.brand))
  const why = !files.length ? 'Add a picture first.'
    : !checked ? 'Say who’s in it, or that no one is recognisable.'
    : noConsent.length ? 'Someone in it hasn’t got media consent, so it can’t be used.'
    : reel && post.finished_bout === 'loss' ? 'Lost bout: it can’t go in a reel.'
    : askBout && !post.finished_bout ? 'Say if there’s a bout in this reel.' : null
  const approved = post.look_status === 'approved'

  useEffect(() => {
    let on = true
    const paths = files.map(f => f.path)
    if (!paths.length) return
    finishedUrls(paths).then(async m => {
      if (!on) return
      setSrc(m); setFailed(paths.some(p => !m[p]))
      // phones: have the picture ready so "Save picture" can open the share sheet (Save Image)
      if (!navigator.canShare || !matchMedia('(pointer: coarse)').matches) return
      for (const f of files) if (f.kind === 'photo' && m[f.path]) {
        try { const b = await (await fetch(m[f.path])).blob(); if (on) setBlobs(x => ({ ...x, [f.path]: b })) } catch { /* the download still works */ }
      }
    })
    return () => { on = false }
  }, [files.map(f => f.path).join(',')])

  async function save(f) {
    const b = blobs[f.path]
    if (b) {
      const file = new File([b], f.name, { type: b.type })
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return } catch (e) { if (e.name === 'AbortError') return }
      }
    }
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(f.path, 600, { download: f.name })
    if (error) return alert('Couldn’t get the picture: ' + error.message)
    const a = document.createElement('a'); a.href = data.signedUrl; a.download = f.name; document.body.appendChild(a); a.click(); a.remove()
  }
  const setRemoved = (f, removed) => onPatch({ finished_files: post.finished_files.map(x => x.path === f.path ? { ...x, removed } : x) })
  const remove = f => confirm(`Take “${f.name}” off this post?\n\nThe file is kept, and you can put it back.`) && setRemoved(f, true)

  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>Your graphic</span>
        <span className={`badge ${approved ? 'badge-green' : 'badge-blue'}`} style={{ fontSize: 11 }}>{approved ? '✓ Approved' : 'Needs approval'}</span>
      </div>
      {files.map(f => (
        <div key={f.path} style={{ marginBottom: 10, maxWidth: 480 }}>
          {!src[f.path] ? <div style={{ padding: 30, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)', background: 'var(--bg-secondary)', borderRadius: 8 }}>{failed ? 'The picture couldn’t be opened. Refresh to try again.' : 'Loading…'}</div>
            : f.kind === 'video' ? <video src={src[f.path]} controls playsInline preload="metadata" style={{ width: '100%', maxHeight: '60vh', borderRadius: 8, background: '#000' }} />
            : <ZoomPhoto src={src[f.path]} name={f.name} />}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
            <button className="btn btn-sm btn-primary" disabled={!approved} title={approved ? '' : 'Approve it first'} onClick={() => save(f)}>⬇ Save {f.kind === 'video' ? 'video' : 'picture'}</button>
            <button className="btn btn-sm" onClick={() => remove(f)}>Take off</button>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)', overflowWrap: 'anywhere' }}>{f.name}</span>
          </div>
          {f.poster && !approved && (f.date ? event?.date && event.date !== f.date : true) && <div style={{ fontSize: 13, color: '#EF9F27', marginTop: 6 }}>{f.date ? '⚠ The date has changed in the calendar. Take this one off, then press the poster marked “With the date”.' : '⚠ Check the date and price printed on this poster before you approve it.'}</div>}
        </div>
      ))}
      {!captionOpen && post.caption && files.length > 0 && (
        <div style={{ maxWidth: 480, marginBottom: 10 }}>
          <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', background: 'var(--bg-secondary)', borderRadius: 8, padding: 10 }}>{post.caption}</div>
          <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => { onCopy(post.caption); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? '✓ Copied' : 'Copy caption'}</button>
        </div>
      )}
      {files.length > 0 && <div style={{ fontSize: 14 }}>
        {!checked ? <span style={{ color: '#EF9F27' }}>Who’s in it?{people.length ? ` Tagged before: ${people.map(s => s.unknown ? 'someone' : postName(s)).join(', ')}.` : ''}</span>
          : !people.length ? <span style={{ color: '#1D9E75' }}>✓ No one recognisable</span>
          : people.map(s => <span key={s.id} style={{ marginRight: 8, color: s.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>{s.unknown ? 'Someone no longer listed' : postName(s)} {s.media_restriction === 'Yes' ? '✓' : '⚠ no consent'}</span>)}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          <button className="btn btn-sm" onClick={() => setTagging(true)}>👤 Tag people</button>
          {!checked && people.length > 0 && <button className="btn btn-sm" onClick={() => onPatch({ finished_checked: true })}>✓ Still just them</button>}
          <button className="btn btn-sm" onClick={() => onPatch({ finished_people: [], finished_checked: true })}>🙈 No one recognisable</button>
        </div>
        {reel && (askBout || post.finished_bout) && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Bout in it?</span>
            {[['none', 'No bout', '#1D9E75'], ['win', '🏆 Won', '#1D9E75'], ['loss', 'Lost', '#E24B4A']].map(([k, l, c]) => (
              <button key={k} className="btn btn-sm" aria-pressed={post.finished_bout === k} onClick={() => onPatch({ finished_bout: k })}
                style={post.finished_bout === k ? { background: c, borderColor: c, color: '#fff' } : undefined}>{l}</button>
            ))}
          </div>
        )}
      </div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
        {approved ? <button className="btn btn-sm" onClick={() => onPatch({ look_status: 'chosen' })}>Undo approval</button>
          : <button className="btn btn-sm btn-primary" disabled={!!why} onClick={() => onPatch({ look_status: 'approved' })}>✓ Approve</button>}
        <AddFinished post={post} onPatch={onPatch} label={files.length ? '➕ Add another' : '⬆ Upload a graphic'} />
        <button className="btn btn-sm" onClick={() => onPatch({ use_finished: false, look_status: post.media_item_ids?.length ? 'chosen' : 'options' })}>Use Library pictures instead</button>
        {!approved && why && <span style={{ fontSize: 12, color: '#EF9F27' }}>{why}</span>}
      </div>
      {gone.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8, fontSize: 12, color: 'var(--text-tertiary)' }}>Taken off:
        {gone.map(f => <button key={f.path} className="btn btn-sm" style={{ fontSize: 12 }} onClick={() => setRemoved(f, false)}>↩ Put back {f.name}</button>)}</div>}
      {tagging && <TagPeople students={students} count={files.length} onClose={() => setTagging(false)}
        onSave={ids => { setTagging(false); onPatch({ finished_people: [...new Set([...(post.finished_people || []), ...ids])], finished_checked: true }) }} />}
    </div>
  )
}
