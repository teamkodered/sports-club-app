import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { loadPostIdeas, postName, consentOk, BRANDS, FREQS } from '../../lib/postIdeas.js'
import PostGraphic from './PostGraphic.jsx'
import MediaLibrary, { libPerson } from './MediaLibrary.jsx'
import PostLook from './PostLook.jsx'
import PostPreview from './PostPreview.jsx'
import IdeaCard from './IdeaCard.jsx'
import PostPlanner, { warmPlanner } from './PostPlanner.jsx'
import ThenNow from './ThenNow.jsx'
import AddIdea from './AddIdea.jsx'
import ClubShare from './ClubShare.jsx'
import Help from '../shared/Help.jsx'
import { copyPoster } from './FinishedPicture.jsx'
import { eventOf } from '../../lib/clubEvents.js'
import CaptionPicker from './CaptionPicker.jsx'
import PostMonth from './PostMonth.jsx'
import WeekPicker from './WeekPicker.jsx'
import Popup from '../shared/Popup.jsx'
import { CLUBS, shiftMonth } from '../../lib/yearPlan.js'
import { ATHLETES, athleteOf, isAthlete, isTest } from '../../lib/athletes.js'

// 📸 Admin: post ideas from real club events, a content calendar, and photos coaches send in.
const CHANNELS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['website', 'Website'], ['tiktok', 'TikTok']]
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fmt = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')

function copyText(t) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(() => {}, () => prompt('Copy:', t))
  else prompt('Copy:', t)
}

const VIEWS = [['ideas', '💡 Ideas'], ['planner', '🗓 Planner'], ['calendar', '📅 Calendar'], ['moments', '📷 Moments'], ['library', '📚 Library']]
export default function PostsPanel() {
  const [view, setViewState] = useState(() => {
    if (/[?&](dropbox|media|folder)=/.test(window.location.search)) return 'library'
    try { const v = localStorage.getItem('kc_posts_view'); if (VIEWS.some(x => x[0] === v)) return v } catch { /* fine */ }
    return 'calendar'
  })
  // opens on the page used last, on this device
  // the page button sits in a different place on each page, so the page is scrolled to keep it under your finger
  const toggle = useRef(null), wasAt = useRef(null), touch = useRef(null)
  useLayoutEffect(() => {
    if (wasAt.current != null && toggle.current) window.scrollBy(0, toggle.current.getBoundingClientRect().top - wasAt.current)
    wasAt.current = null
  }, [view])
  const setView = v => { if (v !== view) wasAt.current = toggle.current?.getBoundingClientRect().top ?? null; setViewState(v); setPlacing(null); setFocus(null); setDayOpen(false); try { localStorage.setItem('kc_posts_view', v) } catch { /* fine */ } }
  const [placing, setPlacing] = useState(null)           // an idea waiting for its day: { idea, ids, day, ym }
  const [adding, setAdding] = useState(null)             // { idea } while your own idea's form is open
  const root = useRef(null)
  const [showHidden, setShowHidden] = useState(false)
  const [focus, setFocus] = useState(null)               // the post just added, shown in the planner
  const [dayOpen, setDayOpen] = useState(false)          // 📅 the pressed day, over the calendar
  const [calDay, setCalDay] = useState(null)
  const [calYm, setCalYm] = useState(null)
  // which club's posts are on screen (PKA first); remembered on this device
  const [club, setClubState] = useState(() => { try { const c = localStorage.getItem('kc_posts_club'); return c === 'ALL' || CLUBS.some(x => x[0] === c) || isAthlete(c) ? c : 'PKA' } catch { return 'PKA' } })
  const athlete = athleteOf(club)                       // the Athlete tab opens on the athlete used last
  const setClub = c => { setClubState(c); try { localStorage.setItem('kc_posts_club', c); if (isAthlete(c)) localStorage.setItem('kc_posts_athlete', c) } catch { /* fine */ } }
  const openAthlete = () => { if (athlete) return; let c = null; try { c = localStorage.getItem('kc_posts_athlete') } catch { /* fine */ } setClub(isAthlete(c) ? c : ATHLETES[0].code) }
  const inClub = brand => club === 'ALL' ? !isAthlete(brand) : brand === club
  const [openPost, setOpenPost] = useState(null)
  const [thenNow, setThenNow] = useState(false)          // come from a throwback in the planner
  const [missingSql, setMissingSql] = useState(false)
  const [days, setDays] = useState(30)
  const [ideas, setIdeas] = useState(null)
  // 📋 content-plan idea frequency: press to go weekly → every 2 weeks → monthly → every 3 months → off
  async function cycleFreq(idea) {
    if (idea.own) {
      const all = ['once', ...FREQS], to = all[(all.indexOf(idea.freq) + 1) % all.length]
      const { data, error } = await supabase.from('post_ideas').update({ freq: to }).eq('id', idea.id).select('id')
      if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
      try { setIdeas(await loadPostIdeas(days)) } catch { /* keep the list */ }
      return
    }
    const next = FREQS[(FREQS.indexOf(idea.freq || 'monthly') + 1) % FREQS.length]
    const { data: cur } = await supabase.from('settings').select('value').eq('key', 'plan_frequency').maybeSingle()
    const value = { ...(cur?.value || {}), [idea.slug]: next }
    const { error } = await supabase.from('settings').upsert({ key: 'plan_frequency', value }, { onConflict: 'key' })
    if (error) return alert('Not saved: ' + error.message)
    try { setIdeas(await loadPostIdeas(days)) } catch { /* keep the list */ }
  }
  const [showPlanned, setShowPlanned] = useState(false)
  const [posts, setPosts] = useState([])
  const [moments, setMoments] = useState([])
  const [students, setStudents] = useState({})
  const [graphic, setGraphic] = useState(null)
  const [preview, setPreview] = useState(null)
  const [openCap, setOpenCap] = useState(null)
  const [copied, setCopied] = useState('')
  const [openClub, setOpenClub] = useState(null)       // the post whose 📣 Club options are open
  const [showChamps, setShowChamps] = useState(false)
  const [showPast, setShowPast] = useState(false)      // past notices on 💡 Ideas
  const [capRev, setCapRev] = useState(0)              // a caption was picked: show it in the box

  async function loadPosts() {
    const { data, error } = await supabase.from('marketing_posts').select('*').order('post_date', { ascending: true })
    if (error) { setMissingSql(true); return }
    setPosts(data || [])
  }
  async function loadMoments() {
    const { data, error } = await supabase.from('moments').select('*').order('created_at', { ascending: false }).limit(100)
    if (error) return
    const paths = (data || []).map(m => m.photo_path)
    const { data: urls } = paths.length ? await supabase.storage.from('moments').createSignedUrls(paths, 3600) : { data: [] }
    const byPath = Object.fromEntries((urls || []).map(u => [u.path, u.signedUrl]))
    setMoments((data || []).map(m => ({ ...m, url: byPath[m.photo_path] })))
  }
  async function loadIdeas(d = days) {
    setIdeas(null)
    try { setIdeas(await loadPostIdeas(d)) } catch (e) { console.error(e); setIdeas([]) }
  }
  useEffect(() => {
    loadPosts(); loadMoments(); loadIdeas(); warmPlanner()
    fetchAll(() => supabase.from('students').select('id, media_restriction, members(first_name, last_name, date_of_birth)').order('id'))
      .then(async ({ data }) => {
        // coaches without a student record and past fighters can be tagged in the Library too (lib: true = not a student)
        const { data: lib } = await supabase.from('library_people').select('*, members(date_of_birth)')
        setStudents(Object.fromEntries([...(data || []).map(s => [s.id, s]), ...(lib || []).map(p => [p.id, libPerson(p)])]))
      })
  }, [])

  const usableMoments = moments.filter(m => m.consent_ok && m.url)
  const flash = k => { setCopied(k); setTimeout(() => setCopied(''), 1500) }

  // ── calendar actions (all show on screen straight away) ──
  function chooseDay(idea, ids = [], caption = idea.caption) {
    setView('planner'); setPlacing({ idea, ids, caption }); requestAnimationFrame(() => root.current?.scrollIntoView({ block: 'start' }))
  }
  // 📌 a post about a notice or calendar event gets the notice's picture straight away
  async function addPosters(list) {
    for (const p of list) {
      const ev = eventOf(p.idea_key, events)
      if (!ev?.poster || p.finished_files?.length || p.media_item_ids?.length) continue
      const added = await copyPoster(ev, p.id)
      if (added.length) await updatePost(p.id, { finished_files: added, use_finished: true, use_graphic: false, look_status: 'chosen' })
    }
  }
  async function planIdea({ idea, ids, day, caption }) {
    const files = (idea.files || []).filter(f => !f.removed && !f.used)
    const row = { title: idea.title, caption, brand: idea.brand, idea_key: idea.key, post_date: day, notes: [idea.note, idea.link].filter(Boolean).join('\n') || null,
      ...(ids.length ? { media_item_ids: ids, media_options: ids, look_status: 'chosen' } : {}),
      ...(files.length ? { finished_files: files, use_finished: true, look_status: 'chosen' } : {}) }
    const { data, error } = await supabase.from('marketing_posts').insert(row).select()
    if (error || !data?.length) return alert('Could not add to the calendar: ' + (error?.message || 'no permission'))
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date)))
    setIdeas(list => list.map(i => i.key === idea.key ? { ...i, planned: true } : i))
    if (files.length || idea.savedCaption || idea.savedMedia?.length) saveIdeaState(idea, { files: (idea.files || []).map(f => files.includes(f) ? { ...f, used: true } : f), caption: null, media_ids: null })
    // stay in the planner, on the month it went in
    setPlacing(null); setFocus({ id: data[0].id, day, ym: day.slice(0, 7) })
    addPosters(data)
    if (idea.blank) loadPostIdeas(days).then(setIdeas, () => {})      // offer the month after
  }
  // hide / put back, and graphics uploaded to an idea
  async function saveIdeaState(idea, patch) {
    const { data, error } = await supabase.from('post_idea_state').upsert({ idea_key: idea.stateKey, hidden: idea.trashed, files: idea.files || [], ...patch, updated_at: new Date().toISOString() }, { onConflict: 'idea_key' }).select()
    if (error || !data?.length) return alert('Not saved: ' + (error?.message || 'no permission'))
    setIdeas(list => list?.map(i => i.stateKey === idea.stateKey ? { ...i, trashed: data[0].hidden, files: data[0].files, savedCaption: data[0].caption, savedMedia: data[0].media_ids || [] } : i))
  }
  async function addPost(extra = {}) {
    const { data, error } = await supabase.from('marketing_posts').insert({ title: 'New post', post_date: iso(new Date()), brand: club === 'ALL' ? 'KR' : club, ...extra }).select()
    if (error || !data?.length) return alert('Could not add: ' + (error?.message || 'no permission'))
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date)))
    setView('calendar'); showDay(data[0].post_date); setOpenCap(data[0].id)
  }
  function showDay(d) { setCalDay(d); setCalYm(d.slice(0, 7)); setDayOpen(true) }
  // suggestions from the year plan; ones already there are left alone
  async function addPlanned(rows) {
    const { data, error } = await supabase.from('marketing_posts').upsert(rows, { onConflict: 'idea_key', ignoreDuplicates: true }).select()
    if (error) return alert('Could not add: ' + error.message)
    if ((data || []).length < rows.length) await loadPosts()
    else setPosts(p => [...p, ...data].sort((a, b) => a.post_date.localeCompare(b.post_date)))
    addPosters(data || [])
  }
  async function addThenNow(row) {
    const { data, error } = await supabase.from('marketing_posts').insert(row).select()
    if (error || !data?.length) { alert('Could not add: ' + (error?.message || 'no permission')); return false }
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date))); setOpenPost(data[0].id)
    return true
  }
  async function newPost(brand, post_date) {
    const { data, error } = await supabase.from('marketing_posts').insert({ title: 'New post', post_date, brand }).select()
    if (error || !data?.length) return alert('Could not add: ' + (error?.message || 'no permission'))
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date))); setOpenPost(data[0].id)
  }
  async function updatePost(id, patch) {
    setPosts(p => p.map(x => x.id === id ? { ...x, ...patch } : x))
    const { data, error } = await supabase.from('marketing_posts').update(patch).eq('id', id).select()
    if (error || !data?.length) { alert('Not saved: ' + (error?.message || 'no permission')); return loadPosts() }
    // the database can take an approval off or ask for a re-check
    const { look_status, finished_files, finished_checked, finished_people, finished_bout, use_finished } = data[0]
    if (finished_files) setPosts(p => p.map(x => x.id === id ? { ...x, look_status, finished_files, finished_checked, finished_people, finished_bout, use_finished } : x))
  }
  // ↩ taken off the calendar = back to Ideas, with its caption and pictures
  async function backToIdeas(p) {
    const files = (p.finished_files || []).map(({ used, ...f }) => f), media = p.media_item_ids || []
    if (p.title === 'New post' && !p.caption && !files.length && !media.length) return true        // an empty one
    if (/:belts$/.test(p.idea_key || '') && /\[winners/i.test(p.caption || '') && !files.length && !media.length) return true   // the blank belt-winners post is always under Class Champs
    const slug = p.idea_key?.startsWith('plan:') ? p.idea_key.split(':')[1] : null
    const idea = (ideas || []).find(i => i.key === p.idea_key || (slug && i.slug === slug))
    let key = idea?.stateKey, before = idea?.files || []
    if (!key) {
      const { data, error } = await supabase.from('post_ideas').insert({ brand: CLUBS.some(c => c[0] === p.brand) || isAthlete(p.brand) ? p.brand : 'KR', title: p.title, note: p.notes || null, caption: p.caption || null, freq: 'once' }).select()
      if (error || !data?.length) { alert('It wasn’t moved, so it’s still in the calendar: ' + (error?.message || 'no permission')); return false }
      key = `plan:own-${data[0].id}`
    }
    const { error } = await supabase.from('post_idea_state').upsert({ idea_key: key, hidden: false, caption: p.caption && p.caption !== idea?.caption ? p.caption : null, media_ids: media.length ? media : null,
      files: [...before.filter(f => !files.some(x => x.path === f.path)), ...files], updated_at: new Date().toISOString() }, { onConflict: 'idea_key' })
    if (error) { alert('It wasn’t moved, so it’s still in the calendar: ' + error.message); return false }
    return true
  }
  async function deletePost(p) {
    if (!confirm(`Take “${p.title}” off the calendar?\n\nIt goes back to Ideas with its caption and pictures.`)) return
    if (!(await backToIdeas(p))) return
    const { error } = await supabase.from('marketing_posts').delete().eq('id', p.id)
    if (error) alert('Could not take it off: ' + error.message)
    else { setPosts(list => list.filter(x => x.id !== p.id)); setOpenPost(null) }
    try { setIdeas(await loadPostIdeas(days)) } catch { /* it shows next time */ }
  }
  function toggleChannel(p, ch) {
    const channels = p.channels?.includes(ch) ? p.channels.filter(c => c !== ch) : [...(p.channels || []), ch]
    updatePost(p.id, { channels, status: channels.some(c => c !== 'club') ? 'posted' : (p.status === 'posted' ? 'planned' : p.status) })
  }
  async function setMomentStatus(m, status) {
    setMoments(list => list.map(x => x.id === m.id ? { ...x, status } : x))
    const { data, error } = await supabase.from('moments').update({ status }).eq('id', m.id).select()
    if (error || !data?.length) { alert('Not saved: ' + (error?.message || 'no permission')); loadMoments() }
  }

  // 📅 the calendar opens on today, or the next day with something still to go out
  const clubPosts = useMemo(() => posts.filter(p => inClub(p.brand)), [posts, club])
  const today = iso(new Date())
  const nextDue = clubPosts.find(p => p.post_date >= today && !['posted', 'skipped'].includes(p.status))?.post_date || today
  const day = calDay || nextDue, ym = calYm || day.slice(0, 7)
  const overdue = clubPosts.filter(p => p.post_date < today && p.status === 'planned' && !p.channels?.includes('club'))

  if (missingSql) return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>📸 Posts</div>
      <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Run <b>supabase_marketing_posts.sql</b> in the Supabase SQL editor, then open this tab again.</div>
    </div>
  )

  const newMoments = moments.filter(m => m.status === 'new').length
  const hiddenIdeas = (ideas || []).filter(i => i.trashed && inClub(i.brand)).length
  const shownIdeas = (ideas || []).filter(i => (showHidden || !i.trashed) && (showPlanned || !i.planned) && inClub(i.brand))
  const ideaCard = i => (
    <IdeaCard key={i.key} i={i} students={students} onFreq={() => cycleFreq(i)} copied={copied === i.key}
      onPlan={(ids, caption) => chooseDay(i, ids, caption)} onFiles={files => saveIdeaState(i, { files })} onHide={() => saveIdeaState(i, { hidden: !i.trashed })} onEdit={i.own ? () => setAdding({ idea: i }) : null}
      onCopy={caption => { copyText(caption); flash(i.key) }}
      onPreview={(ids, caption) => setPreview({ brand: i.brand, title: i.title, headline: i.headline, subline: i.subline, caption, media_item_ids: ids, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' && !i.groups })}
      onGraphic={() => setGraphic({ brand: i.brand, headline: i.headline, subline: i.subline, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' })} />
  )

  const events = (ideas || []).filter(i => i.event).map(i => i.event)
  // 🏅 a belt-winners post added early: the real names, once there are some
  const winnersFor = p => {
    const m = /\[winners[^\]]*\]/i.test(p.caption || '') && p.idea_key?.match(/^year:(\d{4}-\d{2}):(\w+):belts$/)
    const real = m && (ideas || []).find(i => i.key === `champs:${shiftMonth(m[1], -1)}:${m[2]}`)
    return real ? { names: real.caption.split(/\n\n+/)[1], n: real.people.length } : null
  }
  const postCard = p => (
    <div key={p.id} className="card" style={{ padding: 12, marginBottom: 8, borderLeft: `4px solid ${BRANDS[p.brand]?.colour || '#888'}`, opacity: p.status === 'skipped' ? 0.5 : 1 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <select aria-label="Type of post" value={p.format || 'post'} onChange={e => updatePost(p.id, { format: e.target.value })} style={{ fontSize: 14 }}>
          <option value="post">Post</option><option value="story">Story</option><option value="reel">Reel</option>
        </select>
        <input type="date" value={p.post_date} onChange={e => { if (e.target.value) { updatePost(p.id, { post_date: e.target.value }); if (view === 'calendar') showDay(e.target.value) } }} style={{ fontSize: 14 }} />
        <input value={p.title} onChange={e => setPosts(l => l.map(x => x.id === p.id ? { ...x, title: e.target.value } : x))}
          onBlur={e => updatePost(p.id, { title: e.target.value.trim() || 'Post' })} style={{ flex: 1, minWidth: 160, fontSize: 15, fontWeight: 600 }} />
        <span className={`badge ${p.status === 'posted' ? 'badge-green' : p.status === 'skipped' ? 'badge-gray' : 'badge-amber'}`} style={{ fontSize: 11 }}>
          {p.status === 'posted' ? 'Posted' : p.status === 'skipped' ? 'Skipped' : 'Planned'}
        </span>
      </div>
      {isTest(p.brand) && <div style={{ fontSize: 13, color: '#EF9F27', marginTop: 8 }}>🧪 Test post: it can’t be ticked as posted or shared in the club.</div>}
      {!isTest(p.brand) && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
        {CHANNELS.map(([k, l]) => {
          const on = p.channels?.includes(k)
          return <button key={k} className="btn btn-sm" onClick={() => toggleChannel(p, k)}
            style={{ padding: '6px 7px', background: on ? '#1D9E75' : 'transparent', color: on ? '#fff' : 'var(--text)', borderColor: on ? '#1D9E75' : 'var(--border-strong)' }}>{on ? '✓ ' : ''}{l}</button>
        })}
        <button className="btn btn-sm" aria-expanded={openClub === p.id} onClick={() => setOpenClub(openClub === p.id ? null : p.id)}
          style={{ padding: '6px 7px', ...(p.channels?.includes('club') ? { background: '#1D9E75', color: '#fff', borderColor: '#1D9E75' } : { borderColor: 'var(--border-strong)' }) }}>{p.channels?.includes('club') ? '✓ ' : ''}Club</button>
      </div>}
      {winnersFor(p) && <button className="btn btn-sm btn-primary" style={{ marginTop: 8 }} onClick={() => { updatePost(p.id, { caption: p.caption.replace(/\[winners[^\]]*\]/i, winnersFor(p).names) }); setCapRev(n => n + 1) }}>🏅 Put the winners in ({winnersFor(p).n})</button>}
      {openClub === p.id && !isTest(p.brand) && <ClubShare post={p} done={!!p.channels?.includes('club')} onDone={() => toggleChannel(p, 'club')} />}
      {openCap === p.id && <>
        <CaptionPicker post={p} event={eventOf(p.idea_key, events)} value={p.caption} original={(ideas || []).find(i => i.key === p.idea_key)?.caption} onPick={c => { updatePost(p.id, { caption: c }); setCapRev(n => n + 1) }} />
        <textarea key={capRev} rows={6} defaultValue={p.caption || ''} placeholder="Caption…" onBlur={e => updatePost(p.id, { caption: e.target.value })}
          style={{ width: '100%', fontSize: 14, marginTop: 8, resize: 'vertical' }} />
      </>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <button className="btn btn-sm" onClick={() => setOpenCap(openCap === p.id ? null : p.id)}>{openCap === p.id ? 'Done' : '📝 Caption'}</button>
        {openCap === p.id && p.caption && <button className="btn btn-sm" onClick={() => { copyText(p.caption); flash(p.id) }}>{copied === p.id ? '✓ Copied' : 'Copy caption'}</button>}
        {!p.use_finished && <button className="btn btn-sm" onClick={() => setPreview({ ...p, headline: p.title, showNames: false })}>👁 Preview</button>}
        <button className="btn btn-sm" onClick={() => setGraphic({ brand: p.brand || 'KR', headline: p.title, showNames: false })}>🎨 Graphic</button>
        {p.status !== 'posted' && <button className="btn btn-sm" onClick={() => updatePost(p.id, { status: p.status === 'skipped' ? 'planned' : 'skipped' })}>{p.status === 'skipped' ? 'Un-skip' : 'Skip'}</button>}
        <button className="btn btn-sm btn-danger" onClick={() => deletePost(p)}>Delete</button>
        {p.notes && <Help label="Notes on this post">{p.notes}</Help>}
      </div>
      {p.status !== 'skipped' && 'look_status' in p && (
        <PostLook post={p} event={eventOf(p.idea_key, events)} students={students} onPatch={patch => updatePost(p.id, patch)} captionOpen={openCap === p.id} onCopy={copyText} />
      )}
    </div>
  )
  const at = Math.max(0, VIEWS.findIndex(v => v[0] === view)), nextView = VIEWS[(at + 1) % VIEWS.length]
  const opened = openPost && posts.find(p => p.id === openPost)

  const step = n => { setThenNow(false); setView(VIEWS[(at + n + VIEWS.length) % VIEWS.length][0]) }
  // 👆 swipe left / right for the next / previous page. Not while something is open, or when the swipe is sliding a row of pictures or the planner.
  function swipeStart(e) {
    const t = e.touches[0]
    touch.current = null
    if (e.touches.length > 1 || openPost || dayOpen || graphic || preview || adding || placing || t.clientX < 44 || t.clientX > innerWidth - 28) return
    if (e.target.closest('input, select, textarea, video, [role=dialog]')) return
    let box = null
    for (let n = e.target; n && n !== root.current; n = n.parentElement) {
      const c = getComputedStyle(n)
      if (c.position === 'fixed') return
      if (!box && n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(c.overflowX)) box = n
    }
    touch.current = { x: t.clientX, y: t.clientY, at: Date.now(), left: !box || box.scrollLeft <= 2, right: !box || box.scrollLeft + box.clientWidth >= box.scrollWidth - 2 }
  }
  function swipeEnd(e) {
    const s = touch.current, t = e.changedTouches[0]
    touch.current = null
    if (!s || !t || Date.now() - s.at > 700) return
    const dx = t.clientX - s.x, dy = t.clientY - s.y
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
    if (dx < 0 ? s.right : s.left) step(dx < 0 ? 1 : -1)
  }
  // the page button and Blank graphic, just above what they change
  const toolbar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
      <button ref={toggle} className="btn btn-primary" onClick={() => step(1)} aria-label={`${VIEWS[at][1]}. Press for ${nextView[1]}`} style={{ flex: 1, minWidth: 0, minHeight: 42, padding: '7px 14px', justifyContent: 'space-between', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        <span>{VIEWS[at][1]}</span><span aria-hidden="true" style={{ fontSize: 12, opacity: 0.6, marginLeft: 3 }}>▶</span>
      </button>
      <button className="btn" style={{ whiteSpace: 'nowrap', flexShrink: 0, minHeight: 42 }} onClick={() => setGraphic(athlete ? { brand: club } : {})}>🎨 Blank graphic</button>
    </div>
  )

  return (
    // always a full screen tall, so going to a shorter page doesn't make the phone jump
    <div ref={root} onTouchStart={swipeStart} onTouchEnd={swipeEnd} onTouchCancel={() => { touch.current = null }} style={{ minHeight: '100vh', scrollMarginTop: 70 }}>
      {newMoments > 0 && view !== 'moments' && <button className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => setView('moments')}>📷 {newMoments} new from coaches</button>}

      {['planner', 'ideas', 'calendar'].includes(view) && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: athlete ? 8 : 14 }}>
          {[...CLUBS, ['ATHLETE', 'Athlete'], ['ALL', 'All clubs']].map(([k, l]) => {
            const on = k === 'ATHLETE' ? !!athlete : club === k
            return <button key={k} className="btn" onClick={() => k === 'ATHLETE' ? openAthlete() : setClub(k)} aria-pressed={on}
              style={{ fontWeight: 700, padding: '8px 10px', whiteSpace: 'nowrap', borderBottom: `4px solid ${k === 'ALL' ? '#888' : k === 'ATHLETE' ? '#A855F7' : BRANDS[k].colour}`, opacity: on ? 1 : 0.6, background: on ? 'var(--bg-secondary)' : 'transparent' }}>{l}</button>
          })}
        </div>
      )}
      {athlete && ['planner', 'ideas', 'calendar'].includes(view) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {ATHLETES.map(a => <button key={a.code} className="btn" onClick={() => setClub(a.code)} aria-pressed={club === a.code} style={club === a.code ? { background: '#A855F722', borderColor: '#A855F7', fontWeight: 700 } : undefined}>{a.first}{a.test ? ' 🧪' : ''}</button>)}
          {athlete.test && <span style={{ fontSize: 13, color: '#EF9F27', flex: '1 1 150px' }}>🧪 For testing only. Don’t post anything from here.</span>}
        </div>
      )}

      {toolbar}
      {view === 'planner' && placing && <WeekPicker idea={placing.idea} posts={posts} onAdd={day => planIdea({ ...placing, day })} onCancel={() => setView('ideas')} />}
      {view === 'planner' && !placing && <PostPlanner focus={focus} club={club} posts={posts} ideas={ideas} onAdd={addPlanned} onOpen={setOpenPost} onNew={newPost} onThenNow={() => { setThenNow(true); setView('ideas') }} />}

      {view === 'ideas' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12, fontSize: 13 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 0', minWidth: 130 }}><input type="checkbox" checked={showPlanned} onChange={e => setShowPlanned(e.target.checked)} /> Show ones already in the calendar</label>
            <button className="btn btn-primary" style={{ whiteSpace: 'nowrap', order: 1 }} onClick={() => setAdding({})}>+ Add idea</button>
            <Help label="About ideas">{'Tap an idea to open it, or press + to choose its week. Aim for ⅓ promote, ⅓ interact and ⅓ share.\n\nPhotos and videos only ever show people with media consent. Anyone without it is named as first name + initial only, and under-18s always are. Ages, venues and schools are never added to posts about people.'}</Help>
          </div>
          <ThenNow club={club} posts={posts} startOpen={thenNow} onAdd={addThenNow} />
          {ideas === null && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Finding things to post…</div>}
          {shownIdeas.some(i => i.own) && <div style={{ fontSize: 15, fontWeight: 700, margin: '6px 0 6px' }}>✨ Your ideas</div>}
          {shownIdeas.filter(i => i.own).map(ideaCard)}
          {ideas && !athlete && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '18px 0 8px' }}>
            <span style={{ fontSize: 15, fontWeight: 700, flex: 1 }}>🏅 Club news</span>
            <select aria-label="How far back to look for club news" value={days} onChange={e => { const d = Number(e.target.value); setDays(d); loadIdeas(d) }} style={{ fontSize: 14 }}>
              <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option>
            </select>
            <Help label="About club news">{'How far back the app looks for things worth posting: Class Champ belts, gradings, awards, wins, PBs, session milestones and new adult members. Birthdays are always the week ahead.\n\nIt doesn’t change your ideas, the calendar or anything else on this page.'}</Help>
          </div>}
          {ideas && !athlete && !shownIdeas.some(i => i.type !== 'plan' && !i.event) && <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 10 }}>Nothing new in this time. Try looking further back.</div>}
          {shownIdeas.some(i => i.type === 'champs') && (
            <div className="card" style={{ padding: 0, marginBottom: 10, borderLeft: `4px solid ${BRANDS.PKA.colour}` }}>
              <button type="button" aria-expanded={showChamps} onClick={() => setShowChamps(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: 14, border: 0, background: 'none', color: 'var(--text)', font: 'inherit', fontSize: 16, fontWeight: 700, textAlign: 'left', cursor: 'pointer' }}>
                <span style={{ flex: 1 }}>🏅 Class Champ belt winners</span>
                <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-secondary)' }}>{shownIdeas.filter(i => i.type === 'champs').length}</span>
                <span aria-hidden="true" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{showChamps ? '▲' : '▼'}</span>
              </button>
              {showChamps && <div style={{ padding: '0 8px 2px' }}>{shownIdeas.filter(i => i.type === 'champs').map(ideaCard)}</div>}
            </div>
          )}
          {shownIdeas.filter(i => !['plan', 'champs'].includes(i.type) && !i.event).map(ideaCard)}
          {shownIdeas.some(i => i.event && !i.past) && <div style={{ fontSize: 15, fontWeight: 700, margin: '18px 0 6px' }}>📅 Coming up: calendar and notices</div>}
          {shownIdeas.filter(i => i.event && !i.past).map(ideaCard)}
          {shownIdeas.some(i => i.past) && <button className="btn btn-sm" aria-expanded={showPast} style={{ margin: '4px 0 10px' }} onClick={() => setShowPast(v => !v)}>📌 {showPast ? 'Hide' : 'Show'} past notices to run again ({shownIdeas.filter(i => i.past).length})</button>}
          {showPast && shownIdeas.filter(i => i.past).map(ideaCard)}
          {shownIdeas.some(i => i.type === 'plan' && !i.own) && <div style={{ height: 8 }} />}
          {shownIdeas.filter(i => i.type === 'plan' && !i.own).map(ideaCard)}
          {hiddenIdeas > 0 && <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setShowHidden(v => !v)}>{showHidden ? 'Hide them again' : `🗑 Show ${hiddenIdeas} hidden ${hiddenIdeas === 1 ? 'idea' : 'ideas'}`}</button>}
        </div>
      )}

      {view === 'calendar' && (
        <div>
          <PostMonth ym={ym} onMonth={setCalYm} posts={clubPosts} day={dayOpen ? day : null} onDay={showDay} />
          {overdue.length > 0 && <button className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => showDay(overdue.at(-1).post_date)}>⏰ {overdue.length} past {overdue.length === 1 ? 'post isn’t' : 'posts aren’t'} ticked as posted</button>}
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Press a day to open it. Tick where a post has gone out, and it shows as Posted. The app doesn't post for you.</div>
          {dayOpen && <Popup label="Posts on this day" onClose={() => setDayOpen(false)}>
            <div>
              <div className="card" style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '10px 12px', marginBottom: 8 }}>
                <div style={{ fontSize: 16, fontWeight: 700, flex: 1 }}>{new Date(day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
                <button className="btn btn-sm" onClick={() => addPost({ post_date: day })}>+ Add post</button>
                <button className="btn btn-sm btn-primary" onClick={() => setDayOpen(false)}>✓ Done</button>
              </div>
              {!clubPosts.some(p => p.post_date === day) && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '4px 4px 12px' }}>Nothing on this day.</div>}
              {clubPosts.filter(p => p.post_date === day).map(postCard)}
            </div>
          </Popup>}
        </div>
      )}

      {view === 'moments' && (
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Photos coaches send from the Dashboard. A photo is only usable when everyone tagged in it has media consent = Yes (checked by the database).
          </div>
          {moments.length === 0 && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>No moments yet. Coaches can send photos from their Dashboard (📸 Send a moment).</div>}
          {moments.map(m => {
            const names = (m.student_ids || []).map(id => students[id]).filter(Boolean)
            const missing = names.filter(s => !consentOk(s))
            return (
              <div key={m.id} className="card" style={{ padding: 12, marginBottom: 8, display: 'flex', gap: 12, opacity: m.status === 'new' ? 1 : 0.6 }}>
                {m.url ? <img src={m.url} alt="" style={{ width: 110, height: 110, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }} /> : <div style={{ width: 110, height: 110, background: 'var(--bg-secondary)', borderRadius: 8 }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{m.caption || 'No caption'}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    From {m.submitter_name || 'a coach'} · {fmt(m.created_at.slice(0, 10))}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>
                    {m.no_one_identifiable && !names.length ? 'No one recognisable' : names.map(s => postName(s)).join(', ') || '—'}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4, color: m.consent_ok ? '#1D9E75' : '#E24B4A', fontWeight: 600 }}>
                    {m.consent_ok ? '✓ Media consent OK' : `⚠ Can't be used — ${missing.length ? missing.map(s => postName(s)).join(', ') + ' without consent' : 'consent missing'}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    {m.consent_ok && m.url && <button className="btn btn-sm" onClick={() => setGraphic({ photo: m.url, headline: m.caption || '', names: names.map(s => postName(s)).join('\n'), showNames: names.length > 0 })}>🎨 Use in graphic</button>}
                    {m.consent_ok && m.url && <a className="btn btn-sm" href={m.url} target="_blank" rel="noreferrer" download>⬇ Photo</a>}
                    {m.consent_ok && <button className="btn btn-sm" onClick={() => { addPost({ title: m.caption || 'Moment', moment_id: m.id }); setMomentStatus(m, 'used') }}>📅 Add to calendar</button>}
                    {m.status === 'new'
                      ? <button className="btn btn-sm" onClick={() => setMomentStatus(m, 'not_used')}>Not using</button>
                      : <button className="btn btn-sm" onClick={() => setMomentStatus(m, 'new')}>Back to new</button>}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {view === 'library' && <MediaLibrary students={students}
        onUseInGraphic={(dataUrl, names) => setGraphic({ photo: dataUrl, names: names.join('\n'), showNames: names.length > 0 })} />}

      {opened && (
        <Popup label={opened.title} onClose={() => setOpenPost(null)}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}><button className="btn btn-sm btn-primary" onClick={() => setOpenPost(null)}>✓ Done</button></div>
          {postCard(opened)}
        </Popup>
      )}
      {adding && <AddIdea club={club} idea={adding.idea} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); loadIdeas() }} />}
      {preview && <PostPreview post={preview} onClose={() => setPreview(null)} />}
      {graphic && <PostGraphic initial={graphic} moments={usableMoments} onClose={() => setGraphic(null)} />}
    </div>
  )
}
