import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabasePublic as supabase } from '../../lib/supabasePublic.js'

// 🎭 Show feedback (public link, also opened from the athlete / parent apps): /show-feedback?e=<show id>
// Anonymous unless they add a name. One reply per phone (remembered on the device).
export const FAVOURITES = ['Demo bouts', 'Pad demos', 'Pad competition', 'Competitive bouts']
const RATING = ['Poor', 'Satisfactory', 'Good', 'Very good', 'Excellent']
const day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long' }) : ''

export default function ShowFeedback() {
  const [sp] = useSearchParams()
  const id = sp.get('e')
  const [ev, setEv] = useState(undefined)
  const [f, setF] = useState({ enjoyed: null, come_again: null, day_ok: null, time_ok: null, food_ok: null, sponsor: null, take_part: null, favourite: null, venue_rating: null, comments: '', name: '', contact: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const sentKey = `kc_show_fb_${id}`
  const [sent, setSent] = useState(() => { try { return !!localStorage.getItem(sentKey) } catch { return false } })

  useEffect(() => {
    if (!id) { setEv(null); return }
    supabase.from('show_events').select('id, name, event_date, doors, venue, feedback_open').eq('id', id).maybeSingle().then(({ data }) => setEv(data || null))
  }, [id])
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))

  const Q = [
    ['enjoyed', `Did you enjoy the ${ev?.name || 'show'}?`],
    ['come_again', 'Would you come to our future shows?'],
    ['day_ok', `Do you think ${day(ev?.event_date) || 'that day'} is a good day to hold the event?`],
    ['time_ok', `Was the time${ev?.doors ? ` (${ev.doors})` : ''} suitable?`],
    ['food_ok', 'Chip cobs -- did you enjoy the food?'],
  ]
  const missing = [...Q.filter(([k]) => f[k] == null).map(([, l]) => l), f.take_part == null && 'taking part in the next show', f.sponsor == null && 'sponsoring',
    !f.favourite && 'favourite section', !f.venue_rating && 'the venue'].filter(Boolean)

  async function send() {
    if (missing.length) { setErr(`Please answer: ${missing.length} question${missing.length === 1 ? '' : 's'} left (marked *)`); return }
    setBusy(true); setErr('')
    const { error } = await supabase.from('show_feedback').insert({ event_id: id, ...f, comments: f.comments.trim() || null, name: f.name.trim() || null, contact: f.contact.trim() || null })
    setBusy(false)
    if (error) { setErr("Couldn't send it -- check your signal and try again."); return }
    try { localStorage.setItem(sentKey, '1') } catch { /* */ }
    setSent(true); window.scrollTo(0, 0)
  }

  // opened from the athlete / parent app -> a way back without closing the app
  const fromApp = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('from') === 'app'
  const goBack = () => { if (window.history.length > 1) window.history.back(); else window.location.href = '/' }
  const wrap = c => <div className="sf-page"><div className="sf-wrap">
    {fromApp && <button type="button" className="sf-back" onClick={goBack}>← Back to the app</button>}
    {c}</div></div>
  if (ev === undefined) return wrap(<div className="card"><p>Loading…</p></div>)
  if (!ev) return wrap(<div className="card"><p>This feedback form can't be found.</p></div>)
  if (sent) return wrap(<div className="card sf-head"><h1>Thank you! 💪❤️</h1><p>We value your feedback and we can't wait to see you all next year.</p></div>)
  if (!ev.feedback_open) return wrap(<div className="card sf-head"><h1>{ev.name}</h1><p>Feedback for this show is closed. Thank you!</p></div>)

  const yn = k => (
    <div className="sf-seg">{[[true, 'Yes'], [false, 'No']].map(([v, l]) => <button key={l} type="button" className={f[k] === v ? 'on' : ''} aria-pressed={f[k] === v} onClick={() => set(k, v)}>{l}</button>)}</div>
  )
  return wrap(<>
    <div className="card sf-head">
      <img src="/kr-logo.png" alt="KR" className="sf-logo" />
      <h1>{ev.name} -- feedback</h1>
      <p>We'd really appreciate a minute of your time -- we welcome your honest feedback! It's anonymous unless you add your name at the end.</p>
    </div>
    {Q.map(([k, l]) => <div key={k} className="card sf-q"><b>{l} <i>*</i></b>{yn(k)}</div>)}
    <div className="card sf-q"><b>Would you / your child like to take part in our next show? <i>*</i></b>
      <div className="sf-seg">{[['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']].map(([v, l]) => <button key={v} type="button" className={f.take_part === v ? 'on' : ''} aria-pressed={f.take_part === v} onClick={() => set('take_part', v)}>{l}</button>)}</div>
      {(f.take_part === 'yes' || f.take_part === 'maybe') && <small>Brilliant -- add your name at the end so we can get you involved.</small>}
    </div>
    <div className="card sf-q"><b>Would you like to sponsor the event next year? <i>*</i></b>
      <div className="sf-col">{[[true, 'Yes'], [false, 'No']].map(([v, l]) => <button key={l} type="button" className={f.sponsor === v ? 'on' : ''} aria-pressed={f.sponsor === v} onClick={() => set('sponsor', v)}>{l}</button>)}</div>
      {f.sponsor === true && <small>Brilliant -- add your name at the end so we can get you involved.</small>}
    </div>
    <div className="card sf-q"><b>What was your favourite section of the evening? <i>*</i></b>
      <div className="sf-col">{FAVOURITES.map(o => <button key={o} type="button" className={f.favourite === o ? 'on' : ''} aria-pressed={f.favourite === o} onClick={() => set('favourite', o)}>{o}</button>)}</div>
    </div>
    <div className="card sf-q"><b>What did you think of the venue? <i>*</i></b>
      <div className="sf-col">{RATING.map((l, i) => [l, i]).reverse().map(([l, i]) => <button key={l} type="button" className={f.venue_rating === i + 1 ? 'on' : ''} aria-pressed={f.venue_rating === i + 1} onClick={() => set('venue_rating', i + 1)}>{i + 1} · {l}</button>)}</div>
    </div>
    <div className="card sf-q"><label htmlFor="sf-c"><b>Comments and / or suggestions…</b></label>
      <textarea id="sf-c" rows={4} value={f.comments} onChange={e => set('comments', e.target.value)} /></div>
    <div className="card sf-q"><b>Name and contact number (optional)</b>
      <input aria-label="Name" placeholder="Name" value={f.name} onChange={e => set('name', e.target.value)} />
      <input aria-label="Contact number" placeholder="Contact number" type="tel" value={f.contact} onChange={e => set('contact', e.target.value)} /></div>
    {err && <div className="sf-err">{err}</div>}
    <button type="button" className="btn btn-primary sf-send" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send feedback'}</button>
  </>)
}
