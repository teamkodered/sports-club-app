import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { shownFor, MONTHS, KEY_DATES, monthPlan, isThenNow, isDated, isClubPush, isAdvert, clubPushes, dayTaken, iconFor, needsFilling, firstMonday, defaultPerWeek } from '../../lib/yearPlan.js'
import { athleteOf } from '../../lib/athletes.js'
import { BRANDS } from '../../lib/postIdeas.js'
import { eventPosts } from '../../lib/clubEvents.js'
import { TAGS, captionsFor } from '../../lib/captions.js'
import Help from '../shared/Help.jsx'
import CaptionPicker from './CaptionPicker.jsx'
import { dbx } from './MediaLibrary.jsx'
import { finishedUrls, liveFiles } from './FinishedPicture.jsx'

// 🗓 Month planner: one section per club. Dashed cards are suggestions from the year plan;
// nothing is saved until they're added. Solid cards are real calendar posts.
const pad = n => String(n).padStart(2, '0')
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const mondayOf = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x) }
const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return iso(new Date(y, m - 1 + n, 1, 12)).slice(0, 7) }
const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })
const short = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
// week 1 is the one with the month's first Monday, the same as the plan
const weekLabel = (ym, wk) => {
  const n = Math.round((new Date(wk + 'T12:00:00') - new Date(`${ym}-${pad(firstMonday(ym))}T12:00:00`)) / 6048e5) + 1
  return n < 1 ? `Start of the month · week of ${short(wk)}` : `Week ${n} · ${short(wk)}`
}
const FORMAT = { story: 'Story', reel: 'Reel' }
const cache = {}
let held = []          // holidays, fetched when Posts opens so the planner doesn't move as it loads
export async function warmPlanner() {
  const { data } = await supabase.from('holidays').select('name, start_date, end_date').is('student_id', null).is('class_id', null)
  if (data) held = data
  return held
}

const PLAN_CSS = `
.plan-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.plan-cols { --w: calc((100% - 38px) / 2); display: grid; grid-template-columns: var(--w) var(--w) var(--w); gap: 8px; padding-bottom: 6px; }
@media (min-width: 900px) { .plan-cols { --w: calc((100% - 16px) / 3); } }
`

export function stageOf(p) {
  if (p.status === 'posted') return ['Posted', '#1D9E75']
  if (p.status === 'skipped') return ['Skipped', '#888']
  if (needsFilling(p)) return ['Fill the [gaps]', '#EF9F27']
  if (p.look_status === 'approved') return ['Approved', '#1D9E75']
  if (p.look_status === 'chosen') return ['Approve the look', '#4A9EE0']
  return ['Choose a picture', '#EF9F27']
}

export default function PostPlanner({ club, posts, ideas, onAdd, onOpen, onNew, onThenNow, focus }) {
  const today = iso(new Date())
  // late in the month the next month is what needs planning
  const [ym, setYm] = useState(() => focus?.ym || (new Date().getDate() >= 20 ? shift(today.slice(0, 7), 1) : today.slice(0, 7)))
  const added = useRef(null)                         // the post just put in: outlined, and scrolled to
  useEffect(() => { added.current?.scrollIntoView({ block: 'center' }) }, [])
  const [perWeek, setPerWeek] = useState(defaultPerWeek)
  const [holidays, setHolidays] = useState(held)
  const [thumbs, setThumbs] = useState({ ...cache })      // media id -> picture
  const [peek, setPeek] = useState(null)
  const [busy, setBusy] = useState(false)
  const m = Number(ym.slice(5))
  const label = new Date(ym + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const clubs = shownFor(club), athlete = athleteOf(club)

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'club_post_plan').maybeSingle()
      .then(({ data }) => data?.value?.per_week && setPerWeek({ ...defaultPerWeek, ...data.value.per_week }))
    warmPlanner().then(setHolidays)
  }, [])
  async function changePerWeek(c, n) {
    const before = perWeek, next = { ...perWeek, [c]: n }
    setPerWeek(next)
    const { error } = await supabase.from('settings').upsert({ key: 'club_post_plan', value: { per_week: next } }, { onConflict: 'key' })
    if (error) { setPerWeek(before); alert('Not saved: ' + error.message) }
  }

  const monthPosts = useMemo(() => posts.filter(p => p.post_date.startsWith(ym) && clubs.some(c => c[0] === p.brand)), [posts, ym, club])
  // pictures already chosen for this month's posts
  const wanted = monthPosts.map(p => p.media_item_ids?.[0]).filter(Boolean)
  useEffect(() => {
    const need = [...new Set(wanted)].filter(id => !cache[id])
    if (!need.length) return
    let on = true
    ;(async () => {
      try {
        const { data } = await supabase.from('media_items').select('id, path').in('id', need)
        const paths = (data || []).map(r => r.path)
        const t = {}
        for (let i = 0; i < paths.length; i += 20) Object.assign(t, (await dbx('thumbs', { paths: paths.slice(i, i + 20) })).thumbs)
        ;(data || []).forEach(r => { if (t[r.path]) cache[r.id] = t[r.path] })
        if (on) setThumbs({ ...cache })
      } catch { /* pictures only */ }
    })()
    return () => { on = false }
  }, [wanted.join(',')])

  // …and the finished pictures
  const [done, setDone] = useState({})
  const firstDone = p => p.use_finished ? liveFiles(p).find(f => f.kind === 'photo')?.path : null
  const donePaths = monthPosts.map(firstDone).filter(Boolean)
  useEffect(() => { let on = true; if (donePaths.length) finishedUrls(donePaths).then(m => on && setDone(m)); return () => { on = false } }, [donePaths.join(',')])

  const taken = useMemo(() => new Set(posts.map(p => p.idea_key).filter(Boolean)), [posts])
  const events = useMemo(() => (ideas || []).filter(i => i.event && !i.trashed).map(i => i.event), [ideas])
  const planFor = c => [...eventPosts(events, ym, c, TAGS[c]), ...monthPlan(ym, c, perWeek[c] ?? 1, ideas || [])].filter(s => !taken.has(s.key) && !(s.event && s.key.endsWith(':28') && taken.has(s.key.slice(0, -3))) && s.date >= today && !(/:advert$/.test(s.key) && monthPosts.some(p => p.brand === c && p.post_date === s.date && isAdvert(p.idea_key, p.title))) && !(isDated(s.key) && dayTaken(posts, c, s.date)))
  // every week has something for the Club column: a grading, course or show if there is one, otherwise a push to share
  const suggestionsFor = c => {
    const list = planFor(c), week = d => mondayOf(d)
    const pushed = new Set([...list.filter(s => isClubPush(s.key)).map(s => week(s.date)), ...monthPosts.filter(p => p.brand === c && isClubPush(p.idea_key, p.channels)).map(p => week(p.post_date))])
    return [...list, ...clubPushes(ym, c, x => captionsFor(x).styles[1]?.[1] || '').filter(s => s.date >= today && !taken.has(s.key) && !pushed.has(week(s.date)))]
  }
  const row = (c, s) => ({ title: s.title, caption: s.caption, brand: c, idea_key: s.key, post_date: s.date, format: s.format, notes: s.note || null })
  async function add(c, list) { setBusy(true); await onAdd(list.map(s => row(c, s))); setBusy(false) }

  const dates = [
    ...(KEY_DATES[ym] || []),
    ...[...new Map(holidays.filter(h => h.start_date.slice(0, 7) <= ym && h.end_date.slice(0, 7) >= ym)
      .map(h => [`${h.start_date}${h.end_date}`, `${short(h.start_date)}${h.end_date !== h.start_date ? ` to ${short(h.end_date)}` : ''}: ${h.name}`])).values()],
  ]

  const card = (c, { post, sug: s }) => {
                    const x = post || s, pic = post && (post.use_finished ? done[firstDone(post)] : thumbs[post.media_item_ids?.[0]])
                    const [st, sc] = post ? stageOf(post) : ['Suggested', 'var(--text-tertiary)']
                    return (
                      <button key={post?.id || s.key} ref={post && post.id === focus?.id ? added : undefined} onClick={() => post ? onOpen(post.id) : setPeek({ club: c, s })}
                        style={{ textAlign: 'left', font: 'inherit', color: 'var(--text)', cursor: 'pointer', padding: 0, borderRadius: 10, overflow: 'hidden', background: post ? 'var(--bg-secondary)' : 'transparent',
                          border: post && post.id === focus?.id ? '2px solid #1D9E75' : post ? `1px solid var(--border)` : '1.5px dashed var(--border-strong)', opacity: post?.status === 'skipped' ? 0.5 : 1, display: 'flex', flexDirection: 'column' }}>
                        {pic && <img src={pic} alt="" style={{ width: '100%', height: 96, objectFit: 'cover', display: 'block' }} />}
                        <span style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{day(x.post_date || x.date)}{FORMAT[x.format] ? ` · ${FORMAT[x.format]}` : ''}</span>
                          <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, flex: 1 }}>{post ? iconFor(post) : s.icon} {x.title}</span>
                          <span style={{ fontSize: 12, fontWeight: 600, color: sc }}>{st}</span>
                        </span>
                      </button>
                    )
  }

  return (
    <div>
      <style>{PLAN_CSS}</style>
      {focus?.day && <div role="status" style={{ fontSize: 14, fontWeight: 600, color: '#1D9E75', marginBottom: 10 }}>✓ Added to {day(focus.day)} {short(focus.day).split(' ')[1]}. Press it to finish the picture and caption.</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <button className="btn btn-sm" aria-label="Month before" onClick={() => setYm(shift(ym, -1))}>◀</button>
        <div style={{ fontSize: 17, fontWeight: 800, minWidth: 134, textAlign: 'center', whiteSpace: 'nowrap' }}>{label}</div>
        <button className="btn btn-sm" aria-label="Month after" onClick={() => setYm(shift(ym, 1))}>▶</button>
        <div style={{ flex: '1 1 60px', minWidth: 0, fontSize: 13, lineHeight: 1.25 }}><span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>Theme</span><b>{athlete ? athlete.theme : MONTHS[m].theme}</b></div>
        <Help label="About the planner">{`Dashed cards are suggestions: tap one to read it and add it. Normal posts are on the left, ${athlete ? 'sponsor posts' : 'adverts'} in the middle, and things to push in the club on the right (slide across).\n\nNothing goes on social media from here.`}</Help>
      </div>
      {dates.length > 0 && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>📅 {dates.join(' · ')}</div>}

      {clubs.map(([c, name]) => {
        const colour = BRANDS[c].colour
        const sug = suggestionsFor(c)
        const real = monthPosts.filter(p => p.brand === c)
        const free = sug.filter(s => !s.filler && !real.some(p => p.post_date === s.date && isClubPush(p.idea_key, p.channels) === isClubPush(s.key) && (p.format || 'post') === s.format))   // 'Add all' leaves days that already have a post
        const cards = [...real.map(p => ({ date: p.post_date, post: p })), ...sug.map(s => ({ date: s.date, sug: s }))].sort((a, b) => a.date.localeCompare(b.date))
        const weeks = Object.entries(cards.reduce((g, x) => { (g[mondayOf(x.date)] ||= []).push(x); return g }, {}))
        return (
          <section key={c} style={{ marginBottom: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', borderBottom: `3px solid ${colour}`, paddingBottom: 6, marginBottom: 8 }}>
              {/* the club's name only when more than one is showing */}
              {clubs.length > 1 && <span style={{ fontSize: 17, fontWeight: 800, flexBasis: '100%' }}>{name}</span>}
              <select aria-label={`${name} posts a week`} value={perWeek[c] ?? 1} onChange={e => changePerWeek(c, Number(e.target.value))} style={{ fontSize: 14 }}>
                <option value={1}>About 1 a week</option><option value={2}>About 2 a week</option><option value={3}>3 a week + stories</option>
              </select>
              <button className="btn btn-sm" onClick={() => onNew(c, ym === today.slice(0, 7) ? today : `${ym}-${pad(firstMonday(ym))}`)}>+ Post</button>
              {free.length > 0 && <button className="btn btn-sm btn-primary" disabled={busy} title="Skips days that already have a post" onClick={() => add(c, free)}>{busy ? 'Adding…' : `Add ${free.length} to free days`}</button>}
            </div>
            {weeks.length === 0 && <div style={{ fontSize: 14, color: 'var(--text-secondary)', padding: '8px 0' }}>Nothing planned for this month.</div>}
            {/* posts | adverts | club. On a phone the club cards' edges show, so you know to slide */}
            {weeks.length > 0 && <div className="plan-scroll">
              <div className="plan-cols">
                {['Posts', athlete ? 'Sponsors' : 'Adverts', 'Club'].map(h => <div key={h} style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{h}</div>)}
                {weeks.map(([wk, list]) => {
                  const col = x => isClubPush(x.post?.idea_key || x.sug?.key, x.post?.channels) ? 2 : isAdvert(x.post?.idea_key || x.sug?.key, (x.post || x.sug).title) ? 1 : 0
                  return <Fragment key={wk}>
                    <div style={{ gridColumn: '1 / -1', fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', marginTop: 4 }}>{weekLabel(ym, wk)}</div>
                    {[0, 1, 2].map(n => <div key={n} style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>{list.filter(x => col(x) === n).map(x => card(c, x))}</div>)}
                  </Fragment>
                })}
              </div>
            </div>}
          </section>
        )
      })}

      {peek && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.6)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) setPeek(null) }}>
          <div className="card" style={{ maxWidth: 520, margin: '6vh auto 0', padding: 16 }}>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{shownFor(peek.club)[0][1]} · {day(peek.s.date)} {label}{FORMAT[peek.s.format] ? ` · ${FORMAT[peek.s.format]}` : ''}</div>
            <div style={{ fontSize: 17, fontWeight: 700, margin: '4px 0 10px' }}>{peek.s.icon} {peek.s.title}</div>
            <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', background: 'var(--bg-secondary)', borderRadius: 8, padding: 10 }}>{peek.s.caption}</div>
            <CaptionPicker key={peek.s.key} post={{ idea_key: peek.s.key, brand: peek.club, title: peek.s.title, post_date: peek.s.date }} event={peek.s.event} value={peek.s.caption} original={peek.first ?? peek.s.caption} onPick={c => setPeek(p => ({ ...p, first: p.first ?? p.s.caption, s: { ...p.s, caption: c } }))} />
            {peek.s.note && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>{peek.s.note}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-sm btn-primary" disabled={busy} onClick={async () => { await add(peek.club, [peek.s]); setPeek(null) }}>Add to the calendar</button>
              {isThenNow(peek.s.key) && <button className="btn btn-sm" onClick={onThenNow}>⏪ Choose who</button>}
              <button className="btn btn-sm" onClick={() => setPeek(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
