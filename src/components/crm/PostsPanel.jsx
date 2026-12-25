import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { loadPostIdeas, postName, consentOk, BRANDS, FREQS } from '../../lib/postIdeas.js'
import PostGraphic from './PostGraphic.jsx'
import MediaLibrary, { libPerson } from './MediaLibrary.jsx'
import PostLook from './PostLook.jsx'
import PostPreview from './PostPreview.jsx'
import IdeaCard from './IdeaCard.jsx'
import PostPlanner from './PostPlanner.jsx'
import ThenNow from './ThenNow.jsx'
import { CLUBS, nextSlot, throwbackDay } from '../../lib/yearPlan.js'

// 📸 Admin: post ideas from real club events, a content calendar, and photos coaches send in.
const CHANNELS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['website', 'Website'], ['tiktok', 'TikTok']]
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const fmt = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '')
const mondayOf = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x) }

function copyText(t) {
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(() => {}, () => prompt('Copy:', t))
  else prompt('Copy:', t)
}

const VIEWS = [['planner', '🗓 Planner'], ['ideas', '💡 Ideas'], ['calendar', '📅 Calendar'], ['moments', '📷 Moments'], ['library', '📚 Library']]
export default function PostsPanel() {
  const [view, setView] = useState(() => /[?&](dropbox|media|folder)=/.test(window.location.search) ? 'library' : 'planner')
  // which club's posts are on screen (PKA first); remembered on this device
  const [club, setClubState] = useState(() => { try { return localStorage.getItem('kc_posts_club') || 'PKA' } catch { return 'PKA' } })
  const setClub = c => { setClubState(c); try { localStorage.setItem('kc_posts_club', c) } catch { /* fine */ } }
  const inClub = brand => club === 'ALL' || brand === club
  const [openPost, setOpenPost] = useState(null)
  const [thenNow, setThenNow] = useState(false)          // come from a throwback in the planner
  const [missingSql, setMissingSql] = useState(false)
  const [days, setDays] = useState(30)
  const [ideas, setIdeas] = useState(null)
  // 📋 content-plan idea frequency: press to go weekly → every 2 weeks → monthly → every 3 months → off
  async function cycleFreq(idea) {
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
    loadPosts(); loadMoments(); loadIdeas()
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
  async function planIdea(idea, mediaIds = []) {
    const row = { title: idea.title, caption: idea.caption, brand: idea.brand, idea_key: idea.key,
      post_date: idea.slug === 'throwback' ? throwbackDay(posts, idea.brand) : idea.slug === 'progression' ? nextSlot(posts, idea.brand, 'then-now')?.date || iso(new Date()) : iso(new Date()), notes: idea.note || null,
      ...(mediaIds.length ? { media_item_ids: mediaIds, media_options: mediaIds, look_status: 'chosen' } : {}) }
    const { data, error } = await supabase.from('marketing_posts').insert(row).select()
    if (error || !data?.length) return alert('Could not add to the calendar: ' + (error?.message || 'no permission'))
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date)))
    setIdeas(list => list.map(i => i.key === idea.key ? { ...i, planned: true } : i))
    if (['throwback', 'progression'].includes(idea.slug)) alert(`Added for ${fmt(data[0].post_date)}.`)
  }
  async function addPost(extra = {}) {
    const { data, error } = await supabase.from('marketing_posts').insert({ title: 'New post', post_date: iso(new Date()), brand: club === 'ALL' ? 'KR' : club, ...extra }).select()
    if (error || !data?.length) return alert('Could not add: ' + (error?.message || 'no permission'))
    setPosts(p => [...p, data[0]].sort((a, b) => a.post_date.localeCompare(b.post_date)))
    setView('calendar'); setOpenCap(data[0].id)
  }
  // suggestions from the year plan; ones already there are left alone
  async function addPlanned(rows) {
    const { data, error } = await supabase.from('marketing_posts').upsert(rows, { onConflict: 'idea_key', ignoreDuplicates: true }).select()
    if (error) return alert('Could not add: ' + error.message)
    if ((data || []).length < rows.length) loadPosts()
    else setPosts(p => [...p, ...data].sort((a, b) => a.post_date.localeCompare(b.post_date)))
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
  async function deletePost(p) {
    if (!confirm(`Delete "${p.title}" from the calendar?${p.finished_files?.length ? '\n\nIt has a finished picture on it, which will no longer show in the app. Press Cancel and use Skip to keep it.' : ''}`)) return
    setPosts(list => list.filter(x => x.id !== p.id))
    const { error } = await supabase.from('marketing_posts').delete().eq('id', p.id)
    if (error) { alert('Could not delete: ' + error.message); loadPosts() }
    if (p.idea_key) setIdeas(list => list?.map(i => i.key === p.idea_key ? { ...i, planned: false } : i))
  }
  function toggleChannel(p, ch) {
    const channels = p.channels?.includes(ch) ? p.channels.filter(c => c !== ch) : [...(p.channels || []), ch]
    updatePost(p.id, { channels, status: channels.length ? 'posted' : (p.status === 'posted' ? 'planned' : p.status) })
  }
  async function setMomentStatus(m, status) {
    setMoments(list => list.map(x => x.id === m.id ? { ...x, status } : x))
    const { data, error } = await supabase.from('moments').update({ status }).eq('id', m.id).select()
    if (error || !data?.length) { alert('Not saved: ' + (error?.message || 'no permission')); loadMoments() }
  }

  const weeks = useMemo(() => {
    const cutoff = iso(new Date(Date.now() - 28 * 864e5))
    const g = {}
    posts.filter(p => p.post_date >= cutoff && inClub(p.brand)).forEach(p => { (g[mondayOf(p.post_date)] ||= []).push(p) })
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b))
  }, [posts, club])
  const thisMonday = mondayOf(iso(new Date()))

  if (missingSql) return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>📸 Posts</div>
      <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Run <b>supabase_marketing_posts.sql</b> in the Supabase SQL editor, then open this tab again.</div>
    </div>
  )

  const newMoments = moments.filter(m => m.status === 'new').length
  const shownIdeas = (ideas || []).filter(i => (showPlanned || !i.planned) && inClub(i.brand))
  const otherIdeas = (ideas || []).filter(i => (showPlanned || !i.planned) && !inClub(i.brand)).length

  const postCard = p => (
    <div key={p.id} className="card" style={{ padding: 12, marginBottom: 8, borderLeft: `4px solid ${BRANDS[p.brand]?.colour || '#888'}`, opacity: p.status === 'skipped' ? 0.5 : 1 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <select aria-label="Type of post" value={p.format || 'post'} onChange={e => updatePost(p.id, { format: e.target.value })} style={{ fontSize: 14 }}>
          <option value="post">Post</option><option value="story">Story</option><option value="reel">Reel</option>
        </select>
        <input type="date" value={p.post_date} onChange={e => e.target.value && updatePost(p.id, { post_date: e.target.value })} style={{ fontSize: 14 }} />
        <input value={p.title} onChange={e => setPosts(l => l.map(x => x.id === p.id ? { ...x, title: e.target.value } : x))}
          onBlur={e => updatePost(p.id, { title: e.target.value.trim() || 'Post' })} style={{ flex: 1, minWidth: 160, fontSize: 15, fontWeight: 600 }} />
        <span className={`badge ${p.status === 'posted' ? 'badge-green' : p.status === 'skipped' ? 'badge-gray' : 'badge-amber'}`} style={{ fontSize: 11 }}>
          {p.status === 'posted' ? 'Posted' : p.status === 'skipped' ? 'Skipped' : 'Planned'}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        {CHANNELS.map(([k, l]) => {
          const on = p.channels?.includes(k)
          return <button key={k} className="btn btn-sm" onClick={() => toggleChannel(p, k)}
            style={{ background: on ? '#1D9E75' : 'transparent', color: on ? '#fff' : 'var(--text)', borderColor: on ? '#1D9E75' : 'var(--border-strong)' }}>{on ? '✓ ' : ''}{l}</button>
        })}
      </div>
      {openCap === p.id && (
        <textarea rows={6} defaultValue={p.caption || ''} placeholder="Caption…" onBlur={e => updatePost(p.id, { caption: e.target.value })}
          style={{ width: '100%', fontSize: 14, marginTop: 8, resize: 'vertical' }} />
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <button className="btn btn-sm" onClick={() => setOpenCap(openCap === p.id ? null : p.id)}>{openCap === p.id ? 'Done' : '📝 Caption'}</button>
        {openCap === p.id && p.caption && <button className="btn btn-sm" onClick={() => { copyText(p.caption); flash(p.id) }}>{copied === p.id ? '✓ Copied' : 'Copy caption'}</button>}
        {!p.use_finished && <button className="btn btn-sm" onClick={() => setPreview({ ...p, headline: p.title, showNames: false })}>👁 Preview</button>}
        <button className="btn btn-sm" onClick={() => setGraphic({ brand: p.brand || 'KR', headline: p.title, showNames: false })}>🎨 Graphic</button>
        {p.status !== 'posted' && <button className="btn btn-sm" onClick={() => updatePost(p.id, { status: p.status === 'skipped' ? 'planned' : 'skipped' })}>{p.status === 'skipped' ? 'Un-skip' : 'Skip'}</button>}
        <button className="btn btn-sm btn-danger" onClick={() => deletePost(p)}>Delete</button>
      </div>
      {p.notes && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 6, whiteSpace: 'pre-wrap' }}>{p.notes}</div>}
      {p.status !== 'skipped' && 'look_status' in p && (
        <PostLook post={p} students={students} onPatch={patch => updatePost(p.id, patch)} captionOpen={openCap === p.id} onCopy={copyText}
          onGraphic={() => setGraphic({ brand: p.brand || 'KR', headline: p.title, showNames: false })} />
      )}
    </div>
  )
  const at = Math.max(0, VIEWS.findIndex(v => v[0] === view)), nextView = VIEWS[(at + 1) % VIEWS.length]
  const opened = openPost && posts.find(p => p.id === openPost)

  return (
    <div>
      {/* always one line: Blank graphic stays on the right whichever page is showing */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
        <div style={{ fontSize: 18, fontWeight: 800, fontStyle: 'italic', marginRight: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>📸 Posts</div>
        {/* one button: each press moves to the next page */}
        <button className="btn btn-primary" onClick={() => { setThenNow(false); setView(nextView[0]) }} aria-label={`${VIEWS[at][1]}. Press for ${nextView[1]}`} style={{ flex: '0 1 190px', minWidth: 0, padding: '7px 8px', justifyContent: 'space-between', whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span>{VIEWS[at][1]}</span><span aria-hidden="true" style={{ fontSize: 12, opacity: 0.6, marginLeft: 3 }}>▶</span>
        </button>
        <button className="btn btn-sm" style={{ whiteSpace: 'nowrap', flexShrink: 0, marginLeft: 'auto' }} onClick={() => setGraphic({})}>🎨 Blank graphic</button>
      </div>
      {newMoments > 0 && view !== 'moments' && <button className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => setView('moments')}>📷 {newMoments} new from coaches</button>}

      {['planner', 'ideas', 'calendar'].includes(view) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {[...CLUBS, ['ALL', 'All clubs']].map(([k, l]) => (
            <button key={k} className="btn" onClick={() => setClub(k)} aria-pressed={club === k}
              style={{ fontWeight: 700, borderBottom: `4px solid ${k === 'ALL' ? '#888' : BRANDS[k].colour}`, opacity: club === k ? 1 : 0.6, background: club === k ? 'var(--bg-secondary)' : 'transparent' }}>{l}</button>
          ))}
        </div>
      )}

      {view === 'planner' && <PostPlanner club={club} posts={posts} ideas={ideas} onAdd={addPlanned} onOpen={setOpenPost} onNew={newPost} onThenNow={() => { setThenNow(true); setView('ideas') }} />}

      {view === 'ideas' && (
        <div>
          <ThenNow club={club} posts={posts} startOpen={thenNow} onAdd={addThenNow} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: 13 }}>
            From the last
            <select value={days} onChange={e => { const d = Number(e.target.value); setDays(d); loadIdeas(d) }} style={{ fontSize: 14 }}>
              <option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}><input type="checkbox" checked={showPlanned} onChange={e => setShowPlanned(e.target.checked)} /> Show ones already in the calendar</label>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>
            Photos and videos only ever show people with media consent. Anyone without it is named as first name + initial only; under-18s always first name + initial. Ages, venues and schools are never added. Tap an idea to open it.
          </div>
          {ideas === null && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Finding things to post…</div>}
          {otherIdeas > 0 && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>{otherIdeas} more under the other clubs. <button className="btn btn-sm" onClick={() => setClub('ALL')}>Show all clubs</button></div>}
          {ideas && shownIdeas.length === 0 && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Nothing new in this period. Try a longer period, or add your own post in the Calendar.</div>}
          {shownIdeas.filter(i => i.type !== 'plan').map(i => (
            <IdeaCard key={i.key} i={i} students={students} onFreq={() => cycleFreq(i)} copied={copied === i.key}
              onPlan={ids => planIdea(i, ids)}
              onCopy={() => { copyText(i.caption); flash(i.key) }}
              onPreview={ids => setPreview({ brand: i.brand, title: i.title, headline: i.headline, subline: i.subline, caption: i.caption, media_item_ids: ids, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' && !i.groups })}
              onGraphic={() => setGraphic({ brand: i.brand, headline: i.headline, subline: i.subline, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' })} />
          ))}
          {shownIdeas.some(i => i.type === 'plan') && (
            <div style={{ fontSize: 15, fontWeight: 700, margin: '18px 0 4px' }}>📋 From the content plan
              <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-tertiary)', marginLeft: 8 }}>Aim for ⅓ promote · ⅓ interact · ⅓ share</span>
            </div>
          )}
          {shownIdeas.filter(i => i.type === 'plan').map(i => (
            <IdeaCard key={i.key} i={i} students={students} onFreq={() => cycleFreq(i)} copied={copied === i.key}
              onPlan={ids => planIdea(i, ids)}
              onCopy={() => { copyText(i.caption); flash(i.key) }}
              onPreview={ids => setPreview({ brand: i.brand, title: i.title, headline: i.headline, subline: i.subline, caption: i.caption, media_item_ids: ids, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' && !i.groups })}
              onGraphic={() => setGraphic({ brand: i.brand, headline: i.headline, subline: i.subline, names: i.people.map(p => p.name).join('\n'), showNames: i.type !== 'record' })} />
          ))}
        </div>
      )}

      {view === 'calendar' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <button className="btn btn-sm btn-primary" onClick={() => addPost()}>+ Add post</button>
            <span style={{ fontSize: 12, color: 'var(--text-tertiary)', alignSelf: 'center' }}>Tick where it's gone out — it then shows as Posted.</span>
          </div>
          {weeks.length === 0 && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Nothing planned yet. Add ideas from 💡 Ideas, or press + Add post.</div>}
          {weeks.map(([wk, list]) => (
            <div key={wk} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: wk === thisMonday ? '#EC4899' : 'var(--text-secondary)', margin: '4px 0 6px' }}>
                {wk === thisMonday ? 'This week' : `Week of ${fmt(wk)}`}
              </div>
              {list.map(postCard)}
            </div>
          ))}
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
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.6)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) setOpenPost(null) }}>
          <div style={{ maxWidth: 640, margin: '4vh auto 0' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}><button className="btn btn-sm btn-primary" onClick={() => setOpenPost(null)}>✓ Done</button></div>
            {postCard(opened)}
          </div>
        </div>
      )}
      {preview && <PostPreview post={preview} onClose={() => setPreview(null)} />}
      {graphic && <PostGraphic initial={graphic} moments={usableMoments} onClose={() => setGraphic(null)} />}
    </div>
  )
}
