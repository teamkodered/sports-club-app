import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { postName } from '../../lib/postIdeas.js'
import BoutsMatcher, { linkBout, linkOrAddBout, PickAthlete, buildMatcher, OpponentPicker } from './BoutsMatcher.jsx'
import { scanBatch } from '../../lib/faceScan.js'
import SortInbox from './SortInbox.jsx'
import BoutResult, { saveResult, resultLabel } from './BoutResult.jsx'

// 📚 Media library: the club's Dropbox photos and videos, browsed and checked here.
// Nothing is copied or changed in Dropbox -- previews come from Dropbox when you look.
// SAFEGUARDING: everything starts "Not checked" and can't be used. Once checked, it's only
// usable if nobody is recognisable, or EVERY tagged person has media consent = Yes now.

export async function dbx(action, body = {}) {
  const { data: sd } = await supabase.auth.getSession()
  const res = await fetch('/.netlify/functions/dropbox-api', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sd?.session?.access_token}` },
    body: JSON.stringify({ action, ...body }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || res.statusText)
  return j
}
const PAGE = 60
const DISCIPLINES = [['KR', 'KR kickboxing', '#FF3B3B'], ['KRBA', 'KRBA boxing', '#2F9BFF'], ['PKA', 'PKA', '#FFD400'], ['F2F', 'F2F', '#39FF88']]
const CATEGORIES = [['fight', '🥊 Fights / comps'], ['sparring', '🤜 Sparring'], ['grading', '🥋 Gradings'], ['training', '💪 Training'], ['event', '🎉 Events'], ['promo', '📣 Promo'], ['other', 'Other']]
const FILTERS = [['inbox', '📥 To sort'], ['events', '📂 By event'], ['unchecked', 'Not checked'], ['nofaces', '🙈 No faces found'], ['usable', '✓ Usable'], ['blocked', '⚠ Can’t use'], ['tomark', '🏆 Bouts to mark'], ['won', '🏆 Won'], ['nosocials', '🚫 Not for socials'], ['shared', '👤 Shared'], ['binned', 'Hidden'], ['all', 'All'], ['dupes', '👯 Duplicates'], ['bouts', '🥊 Bouts → athletes']]
const folderOf = p => { const parts = String(p).split('/'); return parts.slice(0, -1).join('/') || '/' }
const lastPart = p => String(p).split('/').filter(Boolean).pop() || 'Dropbox'
const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'date unknown')

// a coach or past fighter from library_people, in the same shape as a student
export const libPerson = p => ({ id: p.id, lib: true, kind: p.kind, media_restriction: p.media_consent, members: { first_name: p.first_name, last_name: p.last_name, date_of_birth: p.members?.date_of_birth || null } })

export default function MediaLibrary({ students, onUseInGraphic }) {
  const athletes = useMemo(() => Object.fromEntries(Object.entries(students).filter(([, s]) => !s.lib)), [students])   // people with a student record (🥊 Fights need one)
  const [conn, setConn] = useState(null)          // { connected, account } | { error }
  const [folders, setFolders] = useState([])
  const [choosing, setChoosing] = useState(false)
  const [syncing, setSyncing] = useState(null)
  const [filter, setFilter] = useState('unchecked')
  const [year, setYear] = useState('')
  const [disc, setDisc] = useState('')
  const [cat, setCat] = useState('')
  const [eventName, setEventName] = useState('')      // opened from 📂 By event
  const [sortFor, setSortFor] = useState(null)        // ids to sort by hand
  const [kind, setKind] = useState('all')
  // 🔗 /crm?media=<id>,<id>… opens just those files (links from review lists); one id opens the file itself
  const [picked, setPicked] = useState(() => (new URLSearchParams(window.location.search).get('media') || '').split(',').filter(x => /^[0-9a-f-]{36}$/i.test(x)))
  const openedLink = useRef(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const start = useRef(0)                  // first row on screen (hiding files shortens the list, so this isn't always page × PAGE)
  const [hid, setHid] = useState(null)     // the files just hidden / restored, for ↩ Undo
  const [items, setItems] = useState(null)
  const [total, setTotal] = useState(0)
  const [thumbs, setThumbs] = useState({})
  const [selected, setSelected] = useState(new Set())
  const [anchor, setAnchor] = useState(null)        // last ticked: Shift+click (or Range on phones) ticks everything between
  const [rangeMode, setRangeMode] = useState(false)
  // 🔗 /crm?folder=<path> opens a folder; &hidden=1 shows its binned files
  // ▦ pictures or ☰ list with file names; remembered on this device
  const [layout, setLayoutState] = useState(() => { try { return localStorage.getItem('kc_library_view') || 'grid' } catch { return 'grid' } })
  const setLayout = v => { setLayoutState(v); try { localStorage.setItem('kc_library_view', v) } catch { /* fine */ } }
  const [showBin, setShowBin] = useState(() => new URLSearchParams(window.location.search).get('hidden') === '1')
  const [folderView, setFolderView] = useState(() => new URLSearchParams(window.location.search).get('folder') || null) // a folder opened from its 📁 heading: every file in it
  const press = useRef(null)
  const [viewing, setViewing] = useState(null)
  const [tagFor, setTagFor] = useState(null)       // array of item ids to tag
  const [boutFor, setBoutFor] = useState(null)     // video being added to an athlete's 🥊 Fights
  const [oppFor, setOppFor] = useState(null)       // video being added to 👤 Opponents (athletes / team)
  const thumbAsked = useRef(new Set())
  const [scan, setScan] = useState(null)          // { done, left, running }
  const scanStop = useRef(false)

  async function scanLeft() {
    const { count } = await supabase.from('media_items').select('id', { count: 'exact', head: true })
      .eq('kind', 'photo').eq('status', 'unchecked').eq('missing', false).eq('is_duplicate', false).is('faces_checked_at', null)
    return count || 0
  }
  async function runScan() {
    scanStop.current = false
    let done = 0
    setScan({ done, left: await scanLeft(), running: true })
    try {
      while (!scanStop.current) {
        const n = await scanBatch(supabase, dbx, 10)
        if (!n) break
        done += n
        setScan(s => ({ ...s, done, left: Math.max(0, (s?.left || 0) - n) }))
      }
    } catch (e) { alert('Face check stopped: ' + e.message) }
    setScan({ done, left: await scanLeft(), running: false })
    if (filter === 'nofaces') loadItems(0)
  }
  useEffect(() => { if (['unchecked', 'nofaces'].includes(filter) && !scan) scanLeft().then(left => setScan({ done: 0, left, running: false })).catch(() => {}) }, [filter])

  const cleared = it => it.status === 'checked' && it.consent_ok && (it.student_ids || []).every(id => students[id]?.media_restriction === 'Yes')
  const usable = it => cleared(it) && !it.no_socials          // 🚫 Not for socials: never in a post

  async function loadStatus() {
    try { setConn(await dbx('status')) } catch (e) { setConn({ error: e.message }) }
    const { data } = await supabase.from('media_folders').select('*').order('path')
    setFolders(data || [])
  }
  async function loadItems(p = page, from = p * PAGE) {
    start.current = from
    setItems(null); setHid(null)
    if (!picked.length && ['dupes', 'events', 'bouts', 'inbox'].includes(filter)) { setItems([]); setTotal(0); return }
    let q = supabase.from('media_items').select('*', { count: 'exact' }).eq('missing', false).eq('is_duplicate', false)   // each photo / video once
    const f = folderView && showBin ? 'binned' : folderView || picked.length ? 'all' : filter        // an opened folder shows all its files
    if (f === 'unchecked') q = q.eq('status', 'unchecked')
    if (f === 'nofaces') q = q.eq('status', 'unchecked').eq('kind', 'photo').eq('face_count', 0)
    if (f === 'usable') q = q.eq('status', 'checked').eq('consent_ok', true).eq('no_socials', false)
    if (f === 'nosocials') q = q.eq('no_socials', true).neq('status', 'binned')
    if (f === 'tomark') q = q.eq('kind', 'video').eq('category', 'fight').is('bout_result', null).neq('status', 'binned')
    if (f === 'won') q = q.eq('bout_result', 'win').neq('status', 'binned')
    if (f === 'shared') q = q.not('shared_with', 'is', null)
    if (f === 'blocked') q = q.eq('status', 'checked').eq('consent_ok', false)
    if (f === 'binned') q = q.eq('status', 'binned')
    if (f === 'all') q = q.neq('status', 'binned')
    if (kind !== 'all') q = q.eq('kind', kind)
    if (year) q = q.gte('taken_at', `${year}-01-01`).lt('taken_at', `${Number(year) + 1}-01-01`)
    if (disc) q = disc === 'none' ? q.is('discipline', null) : q.eq('discipline', disc)
    if (cat) q = cat === 'none' ? q.is('category', null) : q.eq('category', cat)
    if (eventName) q = eventName === 'No event' ? q.is('event_name', null) : q.eq('event_name', eventName)
    // the search box finds folder / file names, event names and tagged people
    const words = search.replace(/[^\p{L}\p{N} .&'’+-]/gu, ' ').replace(/\s+/g, ' ').trim()
    if (words) {
      const who = words.length < 3 ? [] : Object.values(students).filter(s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.toLowerCase().includes(words.toLowerCase())).map(s => s.id).slice(0, 40)
      // spaces don't matter: "grandslam" finds "Grand Slam" and the other way round
      const loose = [...words.replace(/ /g, '')].map(c => /[\p{L}\p{N}]/u.test(c) ? c : '.').join('[ _-]*')
      q = q.or([`path.imatch."${loose}"`, `event_name.imatch."${loose}"`, ...(who.length ? [`student_ids.ov."{${who.join(',')}}"`] : [])].join(','))
    }
    if (folderView) q = q.like('path', `${folderView.replace(/([\\%_])/g, '\\$1')}/%`)
    if (picked.length) q = q.in('id', picked)
    const { data, count, error } = await q.order('taken_at', { ascending: false, nullsFirst: false }).range(from, from + PAGE - 1)
    if (error) { setItems([]); return }
    setItems(data || []); setTotal(count || 0); setSelected(new Set())
    if (picked.length === 1 && data?.length === 1 && !openedLink.current) { openedLink.current = true; openItem(data[0]) }
  }
  useEffect(() => {
    loadStatus()
    const p = new URLSearchParams(window.location.search).get('dropbox')
    if (p) {
      alert({ connected: '✓ Dropbox connected. Now choose which folders to include.', cancelled: 'Dropbox connection cancelled.', expired: 'That took too long -- press Connect Dropbox again.', failed: 'Dropbox connection failed -- try again.' }[p] || p)
      if (p === 'connected') setChoosing(true)
      window.history.replaceState(window.history.state, '', window.location.pathname)
    }
  }, [])
  useEffect(() => { setPage(0); loadItems(0) }, [filter, kind, year, disc, cat, eventName, folderView, picked, showBin])

  // previews for what's on screen, 25 at a time
  useEffect(() => {
    if (!items?.length) return
    const need = items.map(i => i.path).filter(p => !thumbs[p] && !thumbAsked.current.has(p))
    need.forEach(p => thumbAsked.current.add(p))
    for (let i = 0; i < need.length; i += 25) {
      dbx('thumbs', { paths: need.slice(i, i + 25) }).then(r => setThumbs(t => ({ ...t, ...r.thumbs }))).catch(() => {})
    }
  }, [items])

  async function indexNow() {
    setSyncing({ added: 0 })
    let added = 0
    try {
      for (let i = 0; i < 400; i++) {
        const r = await dbx('sync')
        added += r.added; setSyncing({ added })
        if (!r.more) break
      }
    } catch (e) { alert('Indexing stopped: ' + e.message + '\nWhat was found so far is saved -- press Index again to carry on.') }
    setSyncing(null); loadStatus(); loadItems(0); setPage(0)
  }

  async function patchItems(ids, patchFn) {
    const before = items
    const next = items.map(it => ids.includes(it.id) ? { ...it, ...patchFn(it) } : it)
    setItems(next)
    for (const it of next.filter(x => ids.includes(x.id))) {
      const p = patchFn(before.find(b => b.id === it.id))
      const { data, error } = await supabase.from('media_items').update(p).eq('id', it.id).select('id, consent_ok, shared_with')
      if (error || !data?.length) { alert('Not saved: ' + (error?.message || 'no permission')); loadItems(page); return }
      setItems(list => list.map(x => x.id === it.id ? { ...x, ...data[0] } : x))   // the database decides consent
      setViewing(v => v?.id === it.id ? { ...v, ...data[0] } : v)
    }
    setSelected(new Set())
    if (viewing && ids.includes(viewing.id)) setViewing(v => ({ ...v, ...patchFn(v) }))
  }
  const now = () => new Date().toISOString()
  const markNoOne = ids => patchItems(ids, () => ({ no_one_identifiable: true, student_ids: [], status: 'checked', checked_at: now() }))
  const addPeople = (ids, people) => patchItems(ids, it => ({ student_ids: [...new Set([...(it.student_ids || []), ...people])], no_one_identifiable: false, status: 'checked', checked_at: now() }))
  // 🗑 Hide / Restore: once saved, the files leave the list on screen straight away, with an ↩ Undo
  async function bin(ids, yes) {
    const rows = (items || []).filter(i => ids.includes(i.id))
    const { data, error } = await supabase.from('media_items').update({ status: yes ? 'binned' : 'unchecked' }).in('id', ids).select('id')
    const done = new Set((data || []).map(d => d.id))
    if (error || done.size < ids.length) alert('Not saved: ' + (error?.message || `${ids.length - done.size} of ${ids.length} weren’t changed`))
    if (!done.size) return
    const left = (items || []).filter(i => !done.has(i.id)).length
    setItems(list => (list || []).filter(i => !done.has(i.id)))
    setTotal(t => Math.max(0, t - done.size))
    setSelected(new Set()); setAnchor(null)
    if (!left && total > done.size) await loadItems(page, Math.min(start.current, Math.max(0, total - done.size - PAGE)))   // whole page hidden: bring in the next ones
    setHid({ rows: rows.filter(i => done.has(i.id)), yes })
  }
  // 🏆 bout result saved: show it straight away, on the tile and in the open clip
  function gotResult(rows) {
    const by = Object.fromEntries(rows.map(r => [r.id, r]))
    setItems(list => (list || []).map(i => by[i.id] ? { ...i, ...by[i.id] } : i))
    setViewing(v => v && by[v.id] ? { ...v, ...by[v.id] } : v)
  }
  // 🚫 Not for socials: stays in the Library and can be tagged, but never suggested or approved for a post
  async function setNoSocials(ids, yes) {
    const { data, error } = await supabase.from('media_items').update({ no_socials: yes }).in('id', ids).select('id')
    const done = new Set((data || []).map(d => d.id))
    if (error || done.size < ids.length) alert('Not saved: ' + (error?.message || `${ids.length - done.size} of ${ids.length} weren’t changed`))
    if (!done.size) return
    setItems(list => (list || []).map(i => done.has(i.id) ? { ...i, no_socials: yes } : i))
    setViewing(v => v && done.has(v.id) ? { ...v, no_socials: yes } : v)
    setSelected(new Set())
    if (yes) {
      const { data: posts } = await supabase.from('marketing_posts').select('title, post_date').overlaps('media_item_ids', [...done])
      if (posts?.length) alert(`🚫 Marked. It’s already in ${posts.length === 1 ? 'a post' : posts.length + ' posts'} — take it out there:\n\n${posts.map(p => `• ${fmtDate(p.post_date)} ${p.title || ''}`).join('\n')}`)
    }
  }
  // 👤 Share with athlete: view only, in their app under Media → 📸 My photos. Only a photo with that one
  // athlete tagged; the database stops the share if it's hidden or the tags change.
  const canShare = it => it.kind === 'photo' && it.status !== 'binned' && (it.student_ids || []).length === 1 && !!athletes[it.student_ids[0]]
  async function share(it, yes) {
    const sid = it.student_ids?.[0], name = yes ? postName(athletes[sid]) : ''
    if (yes) {
      const { data: s } = await supabase.from('students').select('members(auth_id)').eq('id', sid).maybeSingle()
      const n = it.face_count
      const faces = n >= 2 ? `⚠ ${n} faces were found in this photo.\n\n` : n == null || n < 0 ? '⚠ Faces haven’t been counted in this photo.\n\n' : ''
      if (!confirm(`${faces}Is it only ${name} in this photo?\n\nLook for anyone in the background too. OK shares it with ${name}, to view only, in their app under Media.${s?.members?.auth_id ? '' : `\n\n${name} has no app login yet, so they’ll see it once they do.`}`)) return
    }
    const { data, error } = await supabase.from('media_items').update({ shared_with: yes ? sid : null }).eq('id', it.id).select('id, shared_with')
    if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
    setItems(list => (list || []).map(x => x.id === it.id ? { ...x, ...data[0] } : x))
    setViewing(v => v?.id === it.id ? { ...v, ...data[0] } : v)
  }
  async function undoHide() {
    const { rows } = hid
    setHid(null)
    for (const st of new Set(rows.map(i => i.status))) {
      const { error } = await supabase.from('media_items').update({ status: st }).in('id', rows.filter(i => i.status === st).map(i => i.id))
      if (error) alert('Not undone: ' + error.message)
    }
    loadItems(page, start.current)
  }

  async function openItem(it) {
    setViewing({ ...it, big: null, video: null })
    try {
      if (it.kind === 'video') { const r = await dbx('link', { path: it.path }); setViewing(v => v?.id === it.id ? { ...v, video: r.url } : v) }
      else { const r = await dbx('image', { path: it.path }); setViewing(v => v?.id === it.id ? { ...v, big: r.dataUrl } : v) }
    } catch (e) { setViewing(v => v?.id === it.id ? { ...v, loadError: e.message } : v) }
  }

  // ticking: a plain tick toggles one; Shift+click (computer), Range mode or press-and-hold (phone)
  // ticks every file between the last one ticked and this one
  function tick(it, range) {
    const order = (items || []).map(x => x.id)
    if (range && anchor && order.includes(anchor) && anchor !== it.id) {
      const [a, b] = [order.indexOf(anchor), order.indexOf(it.id)].sort((x, y) => x - y)
      setSelected(sel => { const n = new Set(sel); order.slice(a, b + 1).forEach(id => n.add(id)); return n })
    } else setSelected(sel => { const n = new Set(sel); n.has(it.id) ? n.delete(it.id) : n.add(it.id); return n })
    setAnchor(it.id)
  }
  const holdStart = it => { press.current = setTimeout(() => { press.current = 'held'; tick(it, true); navigator.vibrate?.(30) }, 500) }
  const holdEnd = () => { if (press.current && press.current !== 'held') clearTimeout(press.current) }

  // group the page by folder (event)
  const groups = useMemo(() => {
    const g = []
    ;(items || []).forEach(it => {
      const f = it.event_name || lastPart(folderOf(it.path))
      if (!g.length || g[g.length - 1][0] !== f) g.push([f, []])
      g[g.length - 1][1].push(it)
    })
    return g
  }, [items])

  // ── not connected ──
  if (!conn) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Checking Dropbox…</div>
  if (conn.error || !conn.connected) return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 6 }}>📚 Media library</div>
      <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 12 }}>
        Connect the club Dropbox to browse old photos and videos here and use them in posts. The app reads your included folders and never deletes anything. The only thing it ever changes is 📥 To sort, which moves files from <b>Club Media/_Inbox</b> into folders inside <b>Club Media</b> when you press Sort.
      </div>
      {conn.error && <div style={{ fontSize: 13, color: '#E24B4A', marginBottom: 10 }}>{/supabase_media|relation|does not exist/i.test(conn.error) ? 'Run supabase_media_library.sql first.' : conn.error}</div>}
      <button className="btn btn-primary" onClick={async () => { try { window.location.href = (await dbx('connect')).url } catch (e) { alert(e.message) } }}>Connect Dropbox</button>
    </div>
  )

  const included = folders.filter(f => f.included)
  return (
    <div>
      <div className="card" style={{ padding: 12, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200, fontSize: 13, color: 'var(--text-secondary)' }}>
          📦 Dropbox: <b style={{ color: 'var(--text)' }}>{conn.account}</b> · reads included folders, sorts only inside Club Media · {included.length} {included.length === 1 ? 'folder' : 'folders'} included
          {included.some(f => !f.done) && ' · indexing not finished'}
        </div>
        <button className="btn btn-sm" onClick={() => setChoosing(true)}>📁 Folders</button>
        <button className="btn btn-sm" title="Unlink this Dropbox account (e.g. to connect a different one). Nothing in Dropbox changes."
          onClick={async () => { if (!confirm(`Disconnect ${conn.account}?\n\nThe library stops reaching Dropbox until you connect again. Your checks and tags are kept. Nothing in Dropbox changes.`)) return
            try { await dbx('disconnect'); loadStatus() } catch (e) { alert(e.message) } }}>Disconnect</button>
        <button className="btn btn-sm btn-primary" disabled={!!syncing || !included.length} onClick={indexNow}>{syncing ? `Indexing… ${syncing.added.toLocaleString()} found` : '🔄 Index now'}</button>
      </div>
      {included.length === 0 && <div className="card" style={{ padding: 16, marginBottom: 10, color: 'var(--text-secondary)' }}>Press 📁 Folders and include the folders with club photos and videos (not personal ones). Then press 🔄 Index now.</div>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {FILTERS.map(([k, l]) => <button key={k} className={`btn btn-sm${filter === k && !(k !== 'events' && eventName) ? ' btn-primary' : ''}`} onClick={() => { setPicked([]); setEventName(''); setFilter(k) }}>{l}</button>)}
        <select value={kind} onChange={e => setKind(e.target.value)} style={{ fontSize: 14 }}>
          <option value="all">Photos + videos</option><option value="photo">Photos</option><option value="video">Videos</option>
        </select>
        <select value={year} onChange={e => setYear(e.target.value)} style={{ fontSize: 14 }}>
          <option value="">Any year</option>
          {Array.from({ length: new Date().getFullYear() - 2004 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={disc} onChange={e => setDisc(e.target.value)} style={{ fontSize: 14 }}>
          <option value="">All clubs</option>
          {DISCIPLINES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          <option value="none">Not sorted</option>
        </select>
        <select value={cat} onChange={e => setCat(e.target.value)} style={{ fontSize: 14 }}>
          <option value="">All types</option>
          {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          <option value="none">Not sorted</option>
        </select>
        <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { setPage(0); loadItems(0) } }}
          placeholder="Search a person, event or file name…" style={{ fontSize: 14, padding: '6px 8px', minWidth: 170, flex: 1 }} />
        <button className="btn btn-sm" onClick={() => { setPage(0); loadItems(0) }}>Search</button>
        {!['dupes', 'events', 'inbox', 'bouts'].includes(filter) && (
          <button className="btn btn-sm" onClick={() => setLayout(layout === 'list' ? 'grid' : 'list')}>{layout === 'list' ? '▦ Pictures' : '☰ List'}</button>
        )}
      </div>
      {picked.length > 0 && (
        <div className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1 }}>🔗 {picked.length === 1 ? 'The file from your link' : `The ${picked.length} files from your link`} — tap one to play or open it</b>
          <button className="btn btn-sm" onClick={() => setPicked([])}>◀ Whole Library</button>
        </div>
      )}
      {eventName && (
        <div className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1 }}>📂 {eventName}</b>
          <button className="btn btn-sm" onClick={() => { setEventName(''); setFilter('events') }}>◀ All events</button>
        </div>
      )}
      {['unchecked', 'nofaces'].includes(filter) && scan && (
        <div className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220, fontSize: 13 }}>
            🔍 <b>Face check</b> — {scan.running ? `checking… ${scan.done.toLocaleString()} done, ${scan.left.toLocaleString()} to go` : scan.left ? `${scan.left.toLocaleString()} photos not checked for faces yet` : 'all photos checked for faces'}
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Only counts faces — it never works out who anyone is. Keep this tab open while it runs; you can stop any time and carry on later.</div>
          </div>
          {scan.running ? <button className="btn btn-sm" onClick={() => { scanStop.current = true }}>Stop</button>
            : scan.left > 0 && <button className="btn btn-sm btn-primary" onClick={runScan}>Start face check</button>}
        </div>
      )}
      {filter === 'nofaces' && <div style={{ fontSize: 12, color: '#EF9F27', marginBottom: 8 }}>No faces were found in these photos. <b>Look at each one</b> — tiny or turned-away faces can be missed — then tick the ones where no one can be recognised and press 🙈 No one recognisable.</div>}
      {filter === 'unchecked' && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 8 }}>Tick photos from the same occasion, then tag who’s in them (or “No one recognisable”). Nothing can be used until it’s checked.</div>}

      {selected.size > 0 && (
        <div className="card" style={{ position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 5, padding: 10, marginBottom: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', borderColor: '#EC4899' }}>
          <b style={{ fontSize: 14 }}>{selected.size} ticked</b>
          <button className="btn btn-sm" onClick={() => setTagFor([...selected])}>👤 Tag people</button>
          <button className="btn btn-sm" onClick={() => markNoOne([...selected])}>🙈 No one recognisable</button>
          <button className="btn btn-sm" onClick={() => setSortFor([...selected])}>🏷 Sort</button>
          {(() => { const all = (items || []).filter(i => selected.has(i.id)).every(i => i.no_socials)
            return <button className="btn btn-sm" onClick={() => setNoSocials([...selected], !all)}>{all ? '✓ OK for socials' : '🚫 Not for socials'}</button> })()}
          {(() => { const picks = (items || []).filter(i => selected.has(i.id)), bouts = picks.length > 0 && picks.every(i => i.kind === 'video' && i.category === 'fight')
            return bouts && [['win', '🏆 Won'], ['loss', 'Lost']].map(([k, l]) => <button key={k} className="btn btn-sm" onClick={async () => { gotResult(await saveResult(picks.map(i => i.id), { bout_result: k, ...(k === 'loss' ? { win_at: null } : {}) })); setSelected(new Set()) }}>{l}</button>) })()}
          {filter === 'binned' || (folderView && showBin) ? <button className="btn btn-sm" onClick={() => bin([...selected], false)}>Restore</button>
            : <button className="btn btn-sm" onClick={() => bin([...selected], true)}>🗑 Hide</button>}
          <button className="btn btn-sm" onClick={() => { setSelected(new Set()); setAnchor(null); setRangeMode(false) }}>Untick</button>
          <button className={rangeMode ? 'btn btn-sm btn-primary' : 'btn btn-sm'} onClick={() => setRangeMode(r => !r)} title="Tick one, turn this on, then tick another: everything between is ticked too (Shift+click on a computer, or press and hold on a phone)">⇔ Range{rangeMode ? ' on' : ''}</button>
        </div>
      )}

      {folderView && (
        <div className="card" style={{ padding: 10, marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, fontSize: 14 }}>📂 <b>{lastPart(folderView)}</b> <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{folderView} · {total.toLocaleString()} {showBin ? 'hidden files' : 'files'}</span></div>
          <button className={`btn btn-sm${showBin ? ' btn-primary' : ''}`} onClick={() => setShowBin(!showBin)}>{showBin ? '👁 Show the rest' : '🗑 Show hidden'}</button>
          <button className="btn btn-sm" onClick={() => { const up = folderOf(folderView); setFolderView(up.split('/').filter(Boolean).length < 2 ? null : up) }}>⬆ Up a folder</button>
          <button className="btn btn-sm" onClick={() => setFolderView(null)}>✕ Close folder</button>
        </div>
      )}
      {filter === 'events' && !eventName ? <EventsView year={year} disc={disc} cat={cat} onOpen={name => { setEventName(name); setFilter('all') }} />
        : filter === 'inbox' ? <SortInbox onOpen={openItem} />
        : filter === 'dupes' ? <DuplicatesReport /> : filter === 'bouts' ? <BoutsMatcher students={athletes} onOpen={openItem} /> : items === null ? <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Loading…</div>
        : items.length === 0 ? <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Nothing here.</div>
        : groups.map(([name, list]) => (
          <div key={name + list[0].id} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' }}>
              <div style={{ fontWeight: 700, fontSize: 14, flex: 1, cursor: folderView ? 'default' : 'pointer' }} title={folderView ? '' : 'Open this folder'}
                onClick={() => { if (!folderView) { setPicked([]); setFolderView(folderOf(list[0].path)); window.scrollTo(0, 0) } }}>📁 {name}{!folderView && <span style={{ color: 'var(--text-tertiary)' }}> ›</span>} <span style={{ fontWeight: 400, color: 'var(--text-tertiary)', fontSize: 12 }}>{fmtDate(list[0].taken_at)}</span></div>
              <button className="btn btn-sm" onClick={() => setSelected(s => { const n = new Set(s); const all = list.every(i => n.has(i.id)); list.forEach(i => all ? n.delete(i.id) : n.add(i.id)); return n })}>Tick all {list.length}</button>
            </div>
            {layout === 'list' && list.map(it => {
              const on = selected.has(it.id), who = (it.student_ids || []).map(id => students[id]).filter(Boolean).map(postName)
              return (
                <div key={it.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderBottom: '1px solid var(--border)', background: on ? 'rgba(236,72,153,0.12)' : 'transparent' }}>
                  <button aria-label={on ? 'Untick' : 'Tick'} onClick={e => tick(it, e.shiftKey || rangeMode)}
                    style={{ width: 28, height: 28, marginTop: 14, flexShrink: 0, borderRadius: 14, border: '2px solid var(--border-strong)', background: on ? '#EC4899' : 'transparent', color: '#fff', fontSize: 14, padding: 0 }}>{on ? '✓' : ''}</button>
                  <div onClick={() => openItem(it)} style={{ position: 'relative', width: 84, height: 60, flexShrink: 0, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-secondary)', cursor: 'pointer' }}>
                    {thumbs[it.path] ? <img src={thumbs[it.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 22 }}>{it.kind === 'video' ? '🎬' : '🖼'}</div>}
                    {it.kind === 'video' && <span style={{ position: 'absolute', bottom: 2, left: 3, fontSize: 12 }}>▶️</span>}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div onClick={() => openItem(it)} style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere', cursor: 'pointer' }}>{lastPart(it.path)}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {[fmtDate(it.taken_at), it.discipline === 'KR' ? 'TKR' : it.discipline, CATEGORIES.find(c => c[0] === it.category)?.[1], it.size ? `${Math.max(1, Math.round(it.size / 1e6))} MB` : null].filter(Boolean).join(' · ')}
                      {it.no_socials && ' · 🚫 Not for socials'}
                    </div>
                    {who.length > 0 && <div style={{ fontSize: 12, marginTop: 2 }}>👤 {who.join(', ')}</div>}
                    <BoutResult item={it} compact onSaved={row => gotResult([row])} />
                  </div>
                </div>
              )
            })}
            {layout !== 'list' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6 }}>
              {list.map(it => {
                const on = selected.has(it.id), ok = cleared(it)
                return (
                  <div key={it.id} style={{ position: 'relative', aspectRatio: '1', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-secondary)', outline: on ? '3px solid #EC4899' : 'none', cursor: 'pointer' }}
                    onClick={e => {
                      if (press.current === 'held') { press.current = null; return }
                      if (e.shiftKey || (rangeMode && selected.size)) { e.preventDefault(); tick(it, true); return }
                      openItem(it)
                    }}
                    onTouchStart={() => holdStart(it)} onTouchEnd={holdEnd} onTouchMove={holdEnd} onContextMenu={e => e.preventDefault()}>
                    {thumbs[it.path] ? <img src={thumbs[it.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 26 }}>{it.kind === 'video' ? '🎬' : '🖼'}</div>}
                    {it.kind === 'video' && <span style={{ position: 'absolute', bottom: 4, left: 4, fontSize: 14 }}>▶️</span>}
                    {it.status === 'unchecked' && it.face_count != null && it.face_count >= 0 && <span style={{ position: 'absolute', bottom: 4, left: 4, fontSize: 11, background: 'rgba(0,0,0,0.6)', color: '#fff', borderRadius: 10, padding: '0 6px' }}>{it.face_count ? `👤 ${it.face_count}` : 'no faces'}</span>}
                    {it.status === 'checked' && <span style={{ position: 'absolute', bottom: 4, right: 4, fontSize: 12, background: ok ? '#1D9E75' : '#E24B4A', color: '#fff', borderRadius: 10, padding: '0 6px' }}>{ok ? '✓' : '⚠'}</span>}
                    {it.shared_with && <span title="Shared with the athlete" style={{ position: 'absolute', top: it.no_socials ? 30 : 4, right: 4, fontSize: 13, background: '#185fa5', borderRadius: 10, padding: '0 4px' }}>👤</span>}
                    {it.bout_result && <span title={resultLabel(it.bout_result)[1]} style={{ position: 'absolute', bottom: 4, left: it.kind === 'video' ? 28 : 4, fontSize: 11, fontWeight: 700, background: resultLabel(it.bout_result)[2], color: '#fff', borderRadius: 10, padding: '0 6px' }}>{it.bout_result === 'win' ? '🏆' : it.bout_result === 'loss' ? 'Lost' : '?'}</span>}
                    {it.no_socials && <span title="Not for socials" style={{ position: 'absolute', top: 4, right: 4, fontSize: 13, background: 'rgba(0,0,0,0.6)', borderRadius: 10, padding: '0 4px' }}>🚫</span>}
                    <button onClick={e => { e.stopPropagation(); tick(it, e.shiftKey || rangeMode) }}
                      style={{ position: 'absolute', top: 4, left: 4, width: 28, height: 28, borderRadius: 14, border: '2px solid #fff', background: on ? '#EC4899' : 'rgba(0,0,0,0.35)', color: '#fff', fontSize: 14, padding: 0 }}>{on ? '✓' : ''}</button>
                  </div>
                )
              })}
            </div>}
          </div>
        ))}

      {!['dupes', 'events', 'inbox', 'bouts'].includes(filter) && total > PAGE && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', margin: '12px 0' }}>
          <button className="btn btn-sm" disabled={start.current === 0} onClick={() => { const p = Math.max(0, page - 1); setPage(p); loadItems(p, Math.max(0, start.current - PAGE)); window.scrollTo(0, 0) }}>◀ Newer</button>
          <span style={{ fontSize: 13 }}>{start.current + 1}–{Math.min(total, start.current + (items?.length || PAGE))} of {total.toLocaleString()}</span>
          <button className="btn btn-sm" disabled={!items || start.current + items.length >= total} onClick={() => { setPage(page + 1); loadItems(page + 1, start.current + items.length); window.scrollTo(0, 0) }}>Older ▶</button>
        </div>
      )}

      {hid && (
        <div className="card" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))', zIndex: 900, padding: '8px 12px', display: 'flex', gap: 10, alignItems: 'center', boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}>
          <span style={{ fontSize: 14 }}>{hid.yes ? '🗑' : '✓'} {hid.rows.length} {hid.yes ? 'hidden' : 'restored'}</span>
          <button className="btn btn-sm" onClick={undoHide}>↩ Undo</button>
          <button className="btn btn-sm" onClick={() => setHid(null)}>✕</button>
        </div>
      )}

      {viewing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) setViewing(null) }}>
          <div className="card" style={{ maxWidth: 820, margin: '0 auto', padding: 14 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <div style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{viewing.path}</div>
              <button className="btn btn-sm" onClick={() => setViewing(null)}>✕</button>
            </div>
            {viewing.loadError ? <div style={{ padding: 20, color: '#E24B4A' }}>{viewing.loadError}</div>
              : viewing.kind === 'video' ? (viewing.video ? <video data-bout src={viewing.video} controls playsInline style={{ width: '100%', maxHeight: '60vh', borderRadius: 8, background: '#000' }} /> : <div style={{ padding: 40, textAlign: 'center' }}>Loading video…</div>)
              : (viewing.big || thumbs[viewing.path]) ? <img src={viewing.big || thumbs[viewing.path]} alt="" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 8, background: '#000' }} />
              : <div style={{ padding: 40, textAlign: 'center' }}>Loading…</div>}
            <div style={{ fontSize: 14, marginTop: 8 }}>
              {fmtDate(viewing.taken_at)} · {viewing.event_name || lastPart(folderOf(viewing.path))}
              {viewing.discipline && <> · {viewing.discipline}</>}{viewing.category && <> · {CATEGORIES.find(c => c[0] === viewing.category)?.[1] || viewing.category}</>}
              <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => setSortFor([viewing.id])}>🏷 Sort</button>
            </div>
            <div style={{ fontSize: 14, marginTop: 4 }}>
              {viewing.status === 'unchecked' ? <span style={{ color: '#EF9F27' }}>Not checked yet — can’t be used{(viewing.student_ids || []).length > 0 && ` · tagged so far: ${viewing.student_ids.map(id => students[id]).filter(Boolean).map(postName).join(', ')}`}</span>
                : viewing.no_one_identifiable && !(viewing.student_ids || []).length ? 'No one recognisable'
                : (viewing.student_ids || []).map(id => students[id]).filter(Boolean).map(s => (
                  <span key={s.id} style={{ marginRight: 8, color: s.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>{postName(s)} {s.media_restriction === 'Yes' ? '✓' : '⚠ no consent'}</span>
                ))}
            </div>
            {viewing.shared_with && <div style={{ fontSize: 13, color: '#4A9EE0', marginTop: 4 }}>👤 Shared with {students[viewing.shared_with] ? postName(students[viewing.shared_with]) : 'the athlete'} — view only, in their app.</div>}
            {viewing.no_socials && <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 4 }}>🚫 Not for socials — kept in the Library, never used in a post.</div>}
            {viewing.status === 'checked' && !cleared(viewing) && (() => {
              const tagged = viewing.student_ids || []
              const noConsent = tagged.map(id => students[id]).filter(s => s && s.media_restriction !== 'Yes')
              const unknown = tagged.filter(id => !students[id]).length
              const why = [
                noConsent.length && `no media consent: ${noConsent.map(s => postName(s)).join(', ')}`,
                unknown && `${unknown} tagged ${unknown === 1 ? 'person is' : 'people are'} no longer in the app`,
              ].filter(Boolean).join(' · ')
              return <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 4 }}>⚠ Can’t be used — {why || 'consent was changed since it was tagged; it updates the next time the tags are edited'}</div>
            })()}
            <BoutResult item={viewing} onSaved={row => gotResult([row])} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <button className="btn btn-sm" onClick={() => setTagFor([viewing.id])}>👤 Tag people</button>
              <button className="btn btn-sm" onClick={() => markNoOne([viewing.id])}>🙈 No one recognisable</button>
              {(viewing.student_ids || []).length > 0 && <button className="btn btn-sm" onClick={() => patchItems([viewing.id], () => ({ student_ids: [], no_one_identifiable: false, status: 'unchecked' }))}>Clear tags</button>}
              {usable(viewing) && viewing.kind === 'photo' && viewing.big && (
                <button className="btn btn-sm btn-primary" onClick={() => { onUseInGraphic(viewing.big, (viewing.student_ids || []).map(id => students[id]).filter(Boolean).map(postName)); setViewing(null) }}>🎨 Use in graphic</button>
              )}
              {cleared(viewing) && <button className="btn btn-sm" onClick={async () => { try { window.open((await dbx('link', { path: viewing.path })).url, '_blank') } catch (e) { alert(e.message) } }}>⬇ Original</button>}
              {viewing.kind === 'video' && <button className="btn btn-sm" onClick={() => setBoutFor(viewing)}>🥊 Add to athlete’s Fights</button>}
              {viewing.kind === 'video' && <button className="btn btn-sm" onClick={() => setOppFor(viewing)}>👤 Add to Opponents</button>}
              {viewing.shared_with ? <button className="btn btn-sm" onClick={() => share(viewing, false)}>👤 Stop sharing</button>
                : canShare(viewing) && <button className="btn btn-sm" onClick={() => share(viewing, true)}>👤 Share with athlete</button>}
              <button className="btn btn-sm" onClick={() => setNoSocials([viewing.id], !viewing.no_socials)}>{viewing.no_socials ? '✓ OK for socials' : '🚫 Not for socials'}</button>
              <button className="btn btn-sm" onClick={() => { bin([viewing.id], viewing.status !== 'binned'); setViewing(null) }}>{viewing.status === 'binned' ? 'Restore' : '🗑 Hide'}</button>
            </div>
          </div>
        </div>
      )}

      {sortFor && <SortItems count={sortFor.length} first={items?.find(i => i.id === sortFor[0])} onClose={() => setSortFor(null)}
        onSave={patch => { patchItems(sortFor, () => ({ ...patch, sorted_by_hand: true })); setSortFor(null) }} />}
      {tagFor && <TagPeople students={students} count={tagFor.length} items={(items || []).filter(i => tagFor.includes(i.id))} onClose={() => setTagFor(null)}
        onSave={async ids => {
          const forIds = tagFor
          setTagFor(null)
          await addPeople(forIds, ids)
          // fight videos: the athletes tagged go straight into their 🥊 Fights (linked from Dropbox, nothing copied)
          const fights = (items || []).filter(it => forIds.includes(it.id) && it.kind === 'video' && it.category === 'fight')
          let added = 0
          const own = ids.filter(id => !students[id]?.lib)   // coaches / past fighters without a student record have no Fights page
          try { if (own.length) for (const it of fights) added += await linkOrAddBout(it, own) }
          catch (e) { alert('Tagged, but not added to Fights: ' + e.message) }
          if (added) alert(`✓ Tagged and added to ${added === 1 ? 'the athlete’s' : 'the athletes’'} 🥊 Fights.`)
        }} />}
      {oppFor && <OpponentPicker students={athletes} item={oppFor} onClose={() => setOppFor(null)} />}
      {boutFor && <PickAthlete students={athletes} title="Add this video to whose 🥊 Fights?" onClose={() => setBoutFor(null)}
        onPick={async id => { const it = boutFor; setBoutFor(null)
          try { await linkBout(it, [id]); alert('✓ Added. They can watch it in their 🥊 Fights (played from Dropbox, nothing copied).') }
          catch (e) { alert(/duplicate|unique/i.test(e.message) ? 'This video is already in someone’s Fights -- add more athletes in 🥊 Bouts → athletes.' : 'Not added: ' + e.message) } }} />}
      {choosing && <FolderChooser folders={folders} onClose={() => { setChoosing(false); loadStatus() }} />}
    </div>
  )
}

// 📂 Years -> events (from folder names), with what's left to check in each
function EventsView({ year, disc, cat, onOpen }) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => {
    supabase.rpc('kc_media_events').then(({ data, error }) => {
      if (error) setErr(/does not exist|function/i.test(error.message) ? 'Run supabase_media_sorting.sql first.' : error.message)
      else setRows(data || [])
    })
  }, [])
  if (err) return <div className="card" style={{ padding: 16, color: '#E24B4A' }}>{err}</div>
  if (!rows) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Loading events…</div>
  const list = rows.filter(r => (!year || String(r.yr) === String(year)) && (!disc || (disc === 'none' ? !r.discipline : r.discipline === disc)) && (!cat || (cat === 'none' ? !r.category : r.category === cat)))
  if (!list.length) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>No events match.</div>
  const byYear = {}
  list.forEach(r => { (byYear[r.yr || 'Date unknown'] ||= []).push(r) })
  return Object.entries(byYear).sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(([y, evs]) => (
    <div key={y} style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 16, fontWeight: 800, margin: '6px 0' }}>{y} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-tertiary)' }}>{evs.length} {evs.length === 1 ? 'event' : 'events'}</span></div>
      {evs.map(r => {
        const d = DISCIPLINES.find(x => x[0] === r.discipline)
        return (
          <div key={r.event_name} className="card" onClick={() => onOpen(r.event_name)} style={{ padding: 10, marginBottom: 6, cursor: 'pointer', borderLeft: `4px solid ${d?.[2] || 'var(--border)'}` }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <div style={{ fontSize: 15, fontWeight: 700, flex: 1, minWidth: 0 }}>{r.event_name}</div>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{r.first_taken ? new Date(r.first_taken).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : ''}</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {r.photos ? `🖼 ${r.photos} ` : ''}{r.videos ? `🎬 ${r.videos} ` : ''}
              {r.discipline ? ` · ${r.discipline}` : ''}{r.category ? ` · ${CATEGORIES.find(c => c[0] === r.category)?.[1] || r.category}` : ''}
              {r.unchecked > 0 ? <span style={{ color: '#EF9F27' }}> · {r.unchecked} to check</span> : <span style={{ color: '#1D9E75' }}> · all checked</span>}
              {r.usable > 0 && <span style={{ color: '#1D9E75' }}> · ✓ {r.usable} usable</span>}
            </div>
          </div>
        )
      })}
    </div>
  ))
}

// 🏷 Sort ticked items by hand (club, type, event name). Auto-sorting then leaves them alone.
function SortItems({ count, first, onSave, onClose }) {
  const [d, setD] = useState(first?.discipline || '')
  const [c, setC] = useState(first?.category || '')
  const [ev, setEv] = useState(first?.event_name || '')
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1001, background: 'rgba(0,0,0,0.7)', padding: 12, overflowY: 'auto' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" style={{ maxWidth: 460, margin: '40px auto', padding: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>🏷 Sort {count} {count === 1 ? 'item' : 'items'}</div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Club</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {DISCIPLINES.map(([k, l, col]) => <button key={k} className="btn btn-sm" onClick={() => setD(d === k ? '' : k)}
            style={{ borderColor: col, background: d === k ? col : 'transparent', color: d === k ? '#000' : 'var(--text)', fontWeight: 600 }}>{l}</button>)}
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Type</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {CATEGORIES.map(([k, l]) => <button key={k} className={`btn btn-sm${c === k ? ' btn-primary' : ''}`} onClick={() => setC(c === k ? '' : k)}>{l}</button>)}
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Event name</div>
        <input value={ev} onChange={e => setEv(e.target.value)} placeholder="e.g. WAKO Europeans 2019" style={{ width: '100%', fontSize: 16, padding: '9px 10px' }} />
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 6 }}>Only changes how the app groups them — nothing moves in Dropbox.</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn btn-primary" onClick={() => onSave({ discipline: d || null, category: c || null, event_name: ev.trim() || null })}>Save</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

// 👯 Identical files (same Dropbox fingerprint) in more than one place. Read-only: it only lists them,
// with a suggested copy to keep, so the extra copies can be removed in Dropbox later.
function DuplicatesReport() {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState(null)
  const [open, setOpen] = useState(null)
  const [limit, setLimit] = useState(50)
  useEffect(() => {
    supabase.rpc('kc_media_duplicate_report').then(({ data, error }) => {
      if (error) setErr(/does not exist|function/i.test(error.message) ? 'Run supabase_media_duplicates.sql first, then press 🔄 Index now.' : error.message)
      else setRows(data || [])
    })
  }, [])
  const mb = b => (b / 1048576 >= 1024 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB')
  if (err) return <div className="card" style={{ padding: 16, color: '#E24B4A' }}>{err}</div>
  if (!rows) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Finding duplicates…</div>
  const extra = rows.reduce((t, r) => t + r.copies - 1, 0)
  const wasted = rows.reduce((t, r) => t + (r.file_size || 0) * (r.copies - 1), 0)
  function csv() {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Set', 'Action', 'Dropbox path', 'Size MB', 'Type'].map(q).join(',')]
    rows.forEach((r, i) => {
      lines.push([i + 1, 'KEEP', r.keep_path, ((r.file_size || 0) / 1048576).toFixed(1), r.kind].map(q).join(','))
      r.other_paths.forEach(p => lines.push([i + 1, 'extra copy', p, ((r.file_size || 0) / 1048576).toFixed(1), r.kind].map(q).join(',')))
    })
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = `dropbox-duplicates-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  if (!rows.length) return <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>No duplicates found. (If you've just run the SQL, press 🔄 Index now first so every file gets its fingerprint.)</div>
  return (
    <div>
      <div className="card" style={{ padding: 14, marginBottom: 10 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>👯 {rows.length.toLocaleString()} files have copies — {extra.toLocaleString()} extra {extra === 1 ? 'copy' : 'copies'}, {mb(wasted)}</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
          Identical files (same Dropbox fingerprint), whatever their name or folder. The library already shows each one only once, and tags on any copy are kept.
          <b> Nothing has been deleted.</b> “Keep” is a suggestion — the best-named copy, not in a backup / old / copy folder.
        </div>
        <button className="btn btn-sm btn-primary" style={{ marginTop: 10 }} onClick={csv}>⬇ Download full list (spreadsheet)</button>
      </div>
      {rows.slice(0, limit).map(r => (
        <div key={r.content_hash} className="card" style={{ padding: 10, marginBottom: 6, cursor: 'pointer' }} onClick={() => setOpen(open === r.content_hash ? null : r.content_hash)}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>{r.kind === 'video' ? '🎬' : '🖼'}</span>
            <div style={{ flex: 1, minWidth: 0, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.keep_path.split('/').pop()}</div>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{r.copies} copies · {mb((r.file_size || 0) * (r.copies - 1))}</span>
          </div>
          {open === r.content_hash && (
            <div style={{ fontSize: 13, marginTop: 8, wordBreak: 'break-all' }}>
              <div style={{ color: '#1D9E75' }}>✓ Keep: {r.keep_path}</div>
              {r.other_paths.map(p => <div key={p} style={{ color: 'var(--text-secondary)', marginTop: 2 }}>• Extra copy: {p}</div>)}
            </div>
          )}
        </div>
      ))}
      {rows.length > limit && <button className="btn btn-sm" onClick={() => setLimit(l => l + 100)}>Show more ({(rows.length - limit).toLocaleString()} left — or download the full list)</button>}
    </div>
  )
}

export function TagPeople({ students, count, items = [], onSave, onClose }) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState([])
  const hints = usePeopleHints(students, items)
  const list = Object.values(students)
  const nameOf = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
  const [, bump] = useState(0)
  const nameCount = useMemo(() => list.reduce((m, s) => (m[nameOf(s)] = (m[nameOf(s)] || 0) + 1, m), {}), [list.length])
  // two people with the same name (e.g. Duane Reid and Duane Reid Jnr): show the birth year to tell them apart
  const label = s => nameOf(s) + (s.lib ? (s.kind === 'coach' ? ' · coach' : ' · past fighter') : '') + (nameCount[nameOf(s)] > 1 && s.members?.date_of_birth ? ` (b. ${String(s.members.date_of_birth).slice(0, 4)})` : '')
  // switch media consent on the student's own record (the profile shows the same value)
  async function toggleConsent(st, e) {
    e?.stopPropagation()
    const to = st.media_restriction === 'Yes' ? 'No' : 'Yes'
    if (!confirm(`Change ${label(st)}'s media consent to ${to === 'Yes' ? 'YES (photos and videos can be used)' : 'NO (never used)'}?\n\nThis updates their ${st.lib ? 'Library' : 'student'} record. Only change it if you have their (or their parent's) up-to-date answer.`)) return
    const { data, error } = st.lib
      ? await supabase.from('library_people').update({ media_consent: to }).eq('id', st.id).select('id, media_restriction:media_consent')
      : await supabase.from('students').update({ media_restriction: to }).eq('id', st.id).select('id, media_restriction')
    if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
    st.media_restriction = data[0].media_restriction
    bump(n => n + 1)
  }
  const ConsentBtn = ({ st }) => (
    <span role="button" title="Tap to change media consent on their record" onClick={e => toggleConsent(st, e)}
      style={{ marginLeft: 6, fontSize: 12, padding: '1px 7px', borderRadius: 10, cursor: 'pointer', border: '1px solid', borderColor: st.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A', color: st.media_restriction === 'Yes' ? '#1D9E75' : '#E24B4A' }}>
      {st.media_restriction === 'Yes' ? '✓ media consent' : 'no media consent'} ⇄
    </span>
  )
  // someone who isn't a student: a past fighter, added once and taggable from then on
  async function addPast() {
    const [first, ...rest] = q.trim().replace(/\s+/g, ' ').split(' ')
    if (!confirm(`Add “${q.trim()}” as a past fighter?\n\nThey can then be tagged and found in the Library. They are not added to your students or member numbers. Media consent starts as No.`)) return
    const { data, error } = await supabase.from('library_people').insert({ first_name: first, last_name: rest.join(' '), kind: 'past' }).select('*')
    if (error || !data?.length) return alert('Not added: ' + (error?.message || 'no permission'))
    students[data[0].id] = libPerson(data[0])
    setPicked(p => [...p, data[0].id]); setQ('')
  }
  const matches = q.trim().length < 2 ? [] : list.filter(s => nameOf(s).toLowerCase().includes(q.trim().toLowerCase()) && !picked.includes(s.id)).slice(0, 8)
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1001, background: 'rgba(0,0,0,0.7)', padding: 12, overflowY: 'auto' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" style={{ maxWidth: 460, margin: '40px auto', padding: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Who can be recognised? <span style={{ fontWeight: 400, fontSize: 13, color: 'var(--text-secondary)' }}>({count} {count === 1 ? 'item' : 'items'})</span></div>
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Type a name…" style={{ width: '100%', fontSize: 16, padding: '9px 10px' }} />
        {matches.map(s => (
          <button key={s.id} className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 4, fontSize: 15 }} onClick={() => { setPicked(p => [...p, s.id]); setQ('') }}>
            {label(s)}<ConsentBtn st={s} />
          </button>
        ))}
        {q.trim().length > 2 && !list.some(s => nameOf(s).toLowerCase() === q.trim().toLowerCase()) && (
          <button className="btn" style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 4, fontSize: 14 }} onClick={addPast}>➕ Add “{q.trim()}” as a past fighter</button>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {picked.map(id => { const s = students[id]; return (
            <span key={id} className={`badge ${s.media_restriction === 'Yes' ? 'badge-green' : 'badge-red'}`} style={{ fontSize: 13, padding: '5px 8px', cursor: 'pointer' }} onClick={() => setPicked(p => p.filter(x => x !== id))}>
              {label(s)} {s.media_restriction === 'Yes' ? '✓' : '⚠'} ✕<ConsentBtn st={s} />
            </span>
          ) })}
        </div>
        {hints?.groups?.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 4 }}>Suggestions — only tick people you can actually see:</div>
            {hints.groups.map(g => (
              <div key={g.label} style={{ marginBottom: 6 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{g.label}
                  {g.ids.length > 1 && <button className="btn btn-sm" style={{ marginLeft: 6, fontSize: 11, padding: '1px 6px' }} onClick={() => setPicked(p => [...new Set([...p, ...g.ids])])}>add all {g.ids.length}</button>}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 3 }}>
                  {g.ids.filter(id => !picked.includes(id)).map(id => (
                    <button key={id} className="btn btn-sm" style={{ fontSize: 13 }} onClick={() => setPicked(p => [...p, id])}>
                      + {label(students[id])}{students[id]?.media_restriction !== 'Yes' ? ' ⚠' : ''}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {hints === null && items.length > 0 && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8 }}>Looking for who was training then…</div>}
        {picked.some(id => students[id]?.media_restriction !== 'Yes') && <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 8 }}>Anyone without media consent makes these unusable — that’s still worth recording, so they’re never posted by mistake.</div>}
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8 }}>People are added to what’s already tagged. Students and coaches are already here. For someone who isn’t, such as an old fighter, type their name and add them.</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn btn-primary" disabled={!picked.length} onClick={() => onSave(picked)}>Save</button>
          <button className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

function FolderChooser({ folders, onClose }) {
  const [path, setPath] = useState('')
  const [subs, setSubs] = useState(null)
  const [rows, setRows] = useState(folders)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setSubs(null)
    dbx('folders', { path }).then(r => setSubs(r.folders)).catch(e => { alert(e.message); setSubs([]) })
  }, [path])
  const low = p => p.toLowerCase()
  const rowFor = p => rows.find(r => low(r.path) === low(p))
  const under = (p, parent) => low(p).startsWith(low(parent) + '/')
  // the nearest folder above (or this one) with a setting decides: included or left out
  function stateOf(p) {
    const own = rowFor(p)
    if (own) return own.included ? 'included' : (rows.some(r => r.included && under(p, r.path)) ? 'left_out' : 'none')
    const above = rows.filter(r => under(p, r.path)).sort((a, b) => b.path.length - a.path.length)[0]
    return above?.included ? 'inherited' : 'none'
  }
  async function forgetIndexed(p) {
    // removes the library's index entries only -- nothing in Dropbox changes
    const esc = p.replace(/[%_]/g, '')
    await supabase.from('media_items').delete().ilike('path', `${esc}/%`)
  }
  async function setRow(p, name, included) {
    const ex = rowFor(p)
    const q = ex ? supabase.from('media_folders').update({ included, cursor: null, done: false, file_count: 0 }).eq('id', ex.id)
      : supabase.from('media_folders').insert({ path: p, name, included })
    const { data, error } = await q.select()
    if (error || !data?.length) { alert('Not saved: ' + (error?.message || 'no permission')); return false }
    setRows(list => ex ? list.map(x => x.id === ex.id ? data[0] : x) : [...list, data[0]])
    return true
  }
  async function act(f) {
    const st = stateOf(f.path)
    setBusy(true)
    if (st === 'none') await setRow(f.path, f.name, true)
    else if (st === 'included' || st === 'inherited') {
      const msg = st === 'included'
        ? `Stop including "${f.name}"?\n\nIts photos and videos are taken out of the library (any tags on them are lost). Nothing in Dropbox changes.`
        : `Leave out "${f.name}"?\n\nIt won't be shown or indexed, and anything already found in it is taken out of the library. Nothing in Dropbox changes.`
      if (confirm(msg) && await setRow(f.path, f.name, false)) await forgetIndexed(f.path)
    } else if (st === 'left_out') {
      // put it back: remove the "leave out" and re-walk the included folder above so its files come back
      const ex = rowFor(f.path)
      await supabase.from('media_folders').delete().eq('id', ex.id)
      const parent = rows.filter(r => r.included && under(f.path, r.path)).sort((a, b) => b.path.length - a.path.length)[0]
      if (parent) await supabase.from('media_folders').update({ cursor: null, done: false }).eq('id', parent.id)
      setRows(list => list.filter(x => x.id !== ex.id).map(x => x.id === parent?.id ? { ...x, cursor: null, done: false } : x))
      alert('Put back. Press 🔄 Index now to bring its photos in.')
    }
    setBusy(false)
  }
  const crumbs = path.split('/').filter(Boolean)
  const BTN = { none: ['+ Include', ''], included: ['✓ Included', ' btn-primary'], inherited: ['Leave out', ''], left_out: ['🚫 Left out', ''] }
  const included = rows.filter(r => r.included), leftOut = rows.filter(r => !r.included && rows.some(x => x.included && under(r.path, x.path)))
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1001, background: 'rgba(0,0,0,0.7)', padding: 12, overflowY: 'auto' }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="card" style={{ maxWidth: 560, margin: '30px auto', padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
          <div style={{ fontWeight: 700, flex: 1 }}>📁 Folders to include</div>
          <button className="btn btn-sm btn-primary" onClick={onClose}>Done</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 8 }}>
          Only folders you include are ever shown or indexed — everything else stays private. Including a folder includes its subfolders too; open it and press <b>Leave out</b> on any private subfolder.
        </div>
        <div style={{ fontSize: 14, marginBottom: 8, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <a style={{ cursor: 'pointer', color: '#378ADD' }} onClick={() => setPath('')}>Dropbox</a>
          {crumbs.map((c, i) => <span key={i}> › <a style={{ cursor: 'pointer', color: '#378ADD' }} onClick={() => setPath('/' + crumbs.slice(0, i + 1).join('/'))}>{c}</a></span>)}
        </div>
        {subs === null ? <div style={{ color: 'var(--text-secondary)', padding: 10 }}>Loading…</div>
          : subs.length === 0 ? <div style={{ color: 'var(--text-secondary)', padding: 10 }}>No folders inside this one.</div>
          : subs.map(f => {
            const st = stateOf(f.path)
            return (
              <div key={f.path} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid var(--border)', opacity: st === 'left_out' ? 0.6 : 1 }}>
                <a style={{ flex: 1, cursor: 'pointer', fontSize: 15 }} onClick={() => setPath(f.path)}>
                  📁 {f.name} ›{st === 'inherited' && <span style={{ fontSize: 12, color: '#1D9E75' }}> included</span>}
                </a>
                <button className={`btn btn-sm${BTN[st][1]}`} disabled={busy} onClick={() => act(f)}>{BTN[st][0]}</button>
              </div>
            )
          })}
        {(included.length > 0 || leftOut.length > 0) && (
          <div style={{ marginTop: 12, fontSize: 13 }}>
            {included.length > 0 && <div><b>Included:</b> {included.map(f => f.path).join(', ')}</div>}
            {leftOut.length > 0 && <div style={{ marginTop: 4 }}><b>Left out:</b> {leftOut.map(f => f.path).join(', ')}</div>}
          </div>
        )}
      </div>
    </div>
  )
}

// 👥 Who might be in these photos/videos -- from data the club already has, never from faces:
// names in the folder / file name, who was on the register when it was taken, and the grading list that day.
function usePeopleHints(students, items) {
  const [hints, setHints] = useState(null)
  const key = items.map(i => i.id).join(',')
  useEffect(() => {
    let live = true
    ;(async () => {
      const groups = []
      const named = new Set()
      if (Object.keys(students).length) {
        const suggest = buildMatcher(students)
        items.forEach(it => suggest(it.path).forEach(id => named.add(id)))
      }
      if (named.size) groups.push({ label: '📛 Named in the folder / file name', ids: [...named] })
      const days = [...new Set(items.map(i => i.taken_at && String(i.taken_at).slice(0, 10)).filter(Boolean))]
      if (days.length === 1) {
        const day = days[0]
        const mins = items.filter(i => i.taken_at).map(i => { const d = new Date(i.taken_at); return d.getUTCHours() * 60 + d.getUTCMinutes() })
        const [{ data: att }, { data: gr }, { data: ch }] = await Promise.all([
          supabase.from('attendance').select('student_id, classes(name, start_time, end_time)').eq('session_date', day).eq('present', true),
          supabase.from('grading_expressions').select('student_id').eq('grading_date', day),
          supabase.from('points_log').select('student_id').eq('point_type', 'Class Champ').gte('awarded_at', day).lte('awarded_at', day + 'T23:59:59'),
        ])
        // 🏅 who was given the Class Champ belt on the register that day
        const champs = [...new Set((ch || []).map(c => c.student_id))].filter(id => students[id])
        if (champs.length) groups.push({ label: '🏅 Class Champ winners that day', ids: champs })
        const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0) }
        const byClass = {}, sameDay = new Set()
        ;(att || []).forEach(a => {
          if (!students[a.student_id]) return
          const c = a.classes
          // camera times can be an hour out (summer time), so allow an hour either side of the class
          const during = c?.start_time && mins.some(m => m >= toMin(c.start_time) - 60 && m <= toMin(c.end_time || c.start_time) + 60)
          if (during) (byClass[c.name] ||= new Set()).add(a.student_id)
          else sameDay.add(a.student_id)
        })
        Object.entries(byClass).forEach(([name, ids]) => groups.push({ label: `🕒 In ${name} when this was taken`, ids: [...ids] }))
        const grading = (gr || []).map(g => g.student_id).filter(id => students[id])
        if (grading.length) groups.push({ label: '🥋 On the grading list that day', ids: [...new Set(grading)] })
        const inClass = new Set(Object.values(byClass).flatMap(s => [...s]))
        const rest = [...sameDay].filter(id => !inClass.has(id))
        if (rest.length) groups.push({ label: '📅 Trained that day', ids: rest })
      }
      if (live) setHints({ groups })
    })().catch(() => live && setHints({ groups: [] }))
    return () => { live = false }
  }, [key, Object.keys(students).length])
  return hints
}
