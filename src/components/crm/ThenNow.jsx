import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { postName } from '../../lib/postIdeas.js'
import { monthPlan, isThrowback, CLUBS } from '../../lib/yearPlan.js'
import { dbx } from './MediaLibrary.jsx'
import ZoomPhoto from './ZoomPhoto.jsx'

// ⏪ Then and now: students in order of how long they've trained. Open one to look through club pictures
// from when they started and from now, say which ones they're in, and add the pair to a Thursday.
// The app never recognises faces: it only offers pictures from the right time, and the admin says who it is.
const pad = n => String(n).padStart(2, '0')
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const WHY = ['✓ Tagged', 'Name in the file', 'Day they won the belt', null]
const PAGE = 24
export function trainedFor(joined, now = new Date()) {
  const [y, m, d] = joined.split('-').map(Number)
  const months = (now.getFullYear() - y) * 12 + now.getMonth() + 1 - m - (now.getDate() < d ? 1 : 0)
  const yr = Math.floor(months / 12), mo = months % 12
  return [yr ? `${yr} year${yr === 1 ? '' : 's'}` : null, mo ? `${mo} month${mo === 1 ? '' : 's'}` : null].filter(Boolean).join(' ') || 'Just started'
}
const brandOf = s => s.discipline === 'KRBA' ? 'KRBA' : s.is_kr ? 'KR' : 'PKA'
// the next Thursday this club has nothing planned (a reel or story doesn't count), and the plan's own slot for it if it's free
export function nextThursday(posts, brand, from = new Date()) {
  const d = new Date(from); d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7))
  for (let i = 0; i < 60; i++, d.setDate(d.getDate() + 7)) {
    const date = iso(d)
    if (posts.some(p => p.brand === brand && p.post_date === date && (p.format || 'post') === 'post' && p.status !== 'skipped')) continue
    const slot = monthPlan(date.slice(0, 7), brand, 3).find(s => s.date === date && isThrowback(s.key))
    return { date, key: slot && !posts.some(p => p.idea_key === slot.key) ? slot.key : null }
  }
  return null
}

function Pictures({ student, part, chosen, onChoose }) {
  const [items, setItems] = useState(null)
  const [thumbs, setThumbs] = useState({})
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState(null)
  const [error, setError] = useState('')
  async function load(offset) {
    setBusy(true)
    const { data, error: e } = await supabase.rpc('kc_then_now_media', { p_student: student.id, p_part: part, p_offset: offset, p_limit: PAGE })
    setBusy(false)
    if (e) { setError(e.message); setItems(l => l || []); return }
    setItems(l => offset ? [...(l || []), ...data] : data); setMore(data.length === PAGE)
    try {
      for (let i = 0; i < data.length; i += 12) {
        const { thumbs: t } = await dbx('thumbs', { paths: data.slice(i, i + 12).map(x => x.path) })
        setThumbs(m => ({ ...m, ...t }))
      }
    } catch { /* pictures only: the names still show */ }
  }
  useEffect(() => { load(0) }, [student.id, part])
  async function open(it) {
    setView({ ...it })
    try {
      if (it.kind === 'video') { const r = await dbx('link', { path: it.path }); setView(v => v?.id === it.id ? { ...v, video: r.url } : v) }
      else { const r = await dbx('image', { path: it.path }); setView(v => v?.id === it.id ? { ...v, big: r.dataUrl } : v) }
    } catch (e) { setView(v => v?.id === it.id ? { ...v, loadError: e.message } : v) }
  }
  // "This is them": tags the person (nobody already tagged is lost) and uses the picture. Consent for anyone else in it is still to check.
  async function use(it) {
    setBusy(true)
    const { data: now, error: e1 } = await supabase.from('media_items').select('student_ids').eq('id', it.id).single()
    const ids = now?.student_ids || []
    if (!e1 && !ids.includes(student.id)) {
      const { data, error: e2 } = await supabase.from('media_items').update({ student_ids: [...ids, student.id] }).eq('id', it.id).select('id')
      if (e2 || !data?.length) { setBusy(false); return alert('Not saved: ' + (e2?.message || 'no permission')) }
    }
    setBusy(false)
    if (e1) return alert('Not saved: ' + e1.message)
    setItems(l => l.map(x => x.id === it.id ? { ...x, why: 0 } : x))
    onChoose({ ...it, thumb: thumbs[it.path] }); setView(null)
  }
  const label = part === 'then' ? 'Then' : 'Now'
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 15, fontWeight: 700 }}>{label} <span style={{ fontWeight: 400, fontSize: 13, color: 'var(--text-secondary)' }}>{chosen ? `✓ ${fmt(chosen.taken_at)}` : part === 'then' ? 'Club pictures from their first two years. Tap one they’re in.' : 'Recent club pictures. Tap one they’re in.'}</span></div>
      {error && <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 6 }}>Pictures didn’t load: {error}</div>}
      {!items && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '10px 0' }}>Finding pictures…</div>}
      {items && !items.length && !error && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '10px 0' }}>{part === 'then' && !student.joined_date ? 'Add their joining date and the app can look for pictures from then.' : 'No club pictures from that time in the Library.'}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6, marginTop: 8 }}>
        {(items || []).map(it => (
          <button key={it.id} type="button" onClick={() => open(it)} aria-label={`${label} picture, ${fmt(it.taken_at)}`}
            style={{ all: 'unset', cursor: 'pointer', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)', outline: chosen?.id === it.id ? '3px solid #EC4899' : 'none' }}>
            {thumbs[it.path] ? <img src={thumbs[it.path]} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
              : <div style={{ aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>{it.kind === 'video' ? '🎬' : '🖼'}</div>}
            <div style={{ fontSize: 11, padding: '3px 5px', color: it.why < 2 ? '#1D9E75' : 'var(--text-secondary)' }}>{it.kind === 'video' ? '▶ ' : ''}{WHY[it.why] || fmt(it.taken_at)}</div>
          </button>
        ))}
      </div>
      {more && <button className="btn btn-sm" style={{ marginTop: 8 }} disabled={busy} onClick={() => load(items.length)}>{busy ? 'Loading…' : 'More pictures'}</button>}
      {view && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) setView(null) }}>
          <div className="card" style={{ maxWidth: 820, margin: '0 auto', padding: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{fmt(view.taken_at)} · {view.event_name || 'Library'}</div>
              <button className="btn btn-sm" aria-label="Close" onClick={() => setView(null)}>✕</button>
            </div>
            {view.loadError ? <div style={{ padding: 20, color: '#E24B4A' }}>{view.loadError}</div>
              : view.kind === 'video' ? (view.video ? <video src={view.video} controls playsInline style={{ width: '100%', maxHeight: '60vh', borderRadius: 8, background: '#000' }} /> : <div style={{ padding: 40, textAlign: 'center' }}>Loading video…</div>)
              : (view.big || thumbs[view.path]) ? <ZoomPhoto src={view.big || thumbs[view.path]} name={view.event_name || ''} /> : <div style={{ padding: 40, textAlign: 'center' }}>Loading…</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              <button className="btn btn-primary" disabled={busy} onClick={() => use(view)}>{busy ? 'Saving…' : `✓ ${student.first_name} is in this, use it`}</button>
              <button className="btn" onClick={() => setView(null)}>Not in this one</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ThenNow({ club, posts, startOpen = false, onAdd }) {
  const [open, setOpen] = useState(startOpen)
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [find, setFind] = useState('')
  const [show, setShow] = useState(20)
  const [who, setWho] = useState(null)
  const [then, setThen] = useState(null)
  const [now, setNow] = useState(null)
  const [busy, setBusy] = useState(false)
  const top = useRef(null)          // after choosing a picture, back up to the pair and the Add button
  useEffect(() => { if (then || now) top.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [then, now])
  useEffect(() => { if (startOpen) setOpen(true) }, [startOpen])
  useEffect(() => { if (open && !list) supabase.rpc('kc_then_now_list').then(({ data, error: e }) => { if (e) setError(e.message); setList(data || []) }) }, [open])
  const mine = useMemo(() => (list || []).filter(s => club === 'ALL' || brandOf(s) === club), [list, club])
  const words = find.trim().toLowerCase()
  const shown = mine.filter(s => s.consent === 'Yes' && s.joined_date && (!words || `${s.first_name} ${s.last_name}`.toLowerCase().includes(words)))
  const noDate = mine.filter(s => s.consent === 'Yes' && !s.joined_date), noConsent = mine.filter(s => s.consent !== 'Yes').length
  const label = s => postName({ members: s })
  const pick = s => { setWho(s); setThen(null); setNow(null) }
  const slot = who && nextThursday(posts, brandOf(who))
  async function add() {
    setBusy(true)
    const name = label(who), brand = brandOf(who), ids = [then.id, now.id]
    const ok = await onAdd({
      title: `Then and now: ${name}`, brand, post_date: slot.date, idea_key: slot.key, format: 'post',
      caption: `Then and now ⏪ ${name}, ${new Date(then.taken_at).getFullYear()} to ${new Date(now.taken_at).getFullYear()}.\n\nThat’s ${trainedFor(who.joined_date).replace(/ \d+ months?$/, '')} of training. 👏\n\n#Throwback #TeamKodeRed`.replace('#TeamKodeRed', brand === 'PKA' ? '#DerbyPKA' : brand === 'KRBA' ? '#KRBA' : '#TeamKodeRed'),
      media_item_ids: ids, media_options: ids, look_status: 'chosen',
    })
    setBusy(false)
    if (ok) setWho(null)
  }
  return (
    <div className="card" style={{ padding: 12, marginBottom: 14 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center', width: '100%', minHeight: 32, fontSize: 15 }}>
        <b>⏪ Then and now</b><span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>who has trained longest</span><span style={{ marginLeft: 'auto' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && !who && (
        <div style={{ marginTop: 8 }}>
          {!list && <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Loading…</div>}
          {error && <div style={{ fontSize: 14, color: '#E24B4A' }}>The list didn’t load: {error}</div>}
          {list && !error && <>
            <input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a student…" aria-label="Find a student" style={{ width: '100%', fontSize: 16, marginBottom: 6 }} />
            {shown.slice(0, show).map((s, i) => (
              <button key={s.id} type="button" onClick={() => pick(s)} style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '9px 0', borderTop: '1px solid var(--border)' }}>
                {!words && <span style={{ width: 24, textAlign: 'right', fontSize: 13, color: 'var(--text-tertiary)' }}>{i + 1}</span>}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{label(s)}</span>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)' }}>Joined {fmt(s.joined_date)} · {CLUBS.find(c => c[0] === brandOf(s))[1]}{s.pictures ? ` · 📷 ${s.pictures} tagged` : ''}{s.rejoined_at && s.rejoined_at > s.joined_date ? ` · back since ${fmt(s.rejoined_at)}` : ''}</span>
                </span>
                <span style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{trainedFor(s.joined_date).replace(/ years?/, 'y').replace(/ months?/, 'm')}</span>
              </button>
            ))}
            {!shown.length && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '8px 0' }}>No one to show here.</div>}
            {shown.length > show && <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setShow(n => n + 20)}>Show more ({shown.length - show})</button>}
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8 }}>
              {noConsent > 0 && `${noConsent} left out: media consent isn’t Yes. `}
              {noDate.length > 0 && `${noDate.length} have no joining date: ${noDate.map(label).join(', ')}`}
            </div>
          </>}
        </div>
      )}
      {open && who && (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="btn btn-sm" onClick={() => setWho(null)}>◀ List</button>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 16, fontWeight: 700 }}>{label(who)}</div><div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{trainedFor(who.joined_date)}, since {fmt(who.joined_date)}</div></div>
          </div>
          {(then || now) && (
            <div ref={top} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: 'var(--bg-secondary)' }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {[['Then', then], ['Now', now]].map(([l, x]) => (
                  <div key={l} style={{ flex: 1, minWidth: 0 }}>
                    {x?.thumb ? <img src={x.thumb} alt={l} style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8, display: 'block' }} /> : <div style={{ aspectRatio: '1', borderRadius: 8, border: '1.5px dashed var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>{x ? 'Chosen' : 'Choose below'}</div>}
                    <div style={{ fontSize: 13, marginTop: 4 }}><b>{l}</b>{x ? ` ${new Date(x.taken_at).getFullYear()}` : ''}</div>
                  </div>
                ))}
              </div>
              {then && now && slot && <button className="btn btn-primary" style={{ marginTop: 10 }} disabled={busy} onClick={add}>{busy ? 'Adding…' : `Add to Thursday ${new Date(slot.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}</button>}
              {then && now && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 6 }}>It still needs a consent check for anyone else in the pictures before you approve it.</div>}
            </div>
          )}
          <Pictures key={who.id + 'then'} student={who} part="then" chosen={then} onChoose={setThen} />
          <Pictures key={who.id + 'now'} student={who} part="now" chosen={now} onChoose={setNow} />
        </div>
      )}
    </div>
  )
}
