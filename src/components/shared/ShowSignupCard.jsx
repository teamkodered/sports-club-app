import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { SPONSOR_OPTS, RAFFLE_OPTS, asks, ageOn, trainsAt, money, showDate, isOpen } from '../../lib/shows.js'

// 🎭 Show sign-up (athlete app + parent app): a card when a show is open -> the form, already filled in
// from the app (name, age, where they train, phone). Questions only show to who they're for (bout: active
// squad; leader: Leaders). Brothers / sisters each get their own sign-up. Answers can be changed until it closes.
const SCOLS = 'id, is_kr, in_comp, is_leader, discipline, pka_belt, krba_level, class_schedule, class_time, members(first_name, last_name, date_of_birth)'
const blank = { bout: null, pads: null, leader: null, standard_qty: 0, table_qty: 0, photographer: null, sponsor: null, raffle: null, acknowledged: false }

export default function ShowSignupCard({ studentIds = [] }) {
  const { profile } = useAuth()
  const [events, setEvents] = useState([])
  const [kids, setKids] = useState([])
  const [mine, setMine] = useState({})       // `${event}|${student}` -> signup
  const [open, setOpen] = useState(null)     // event being filled in
  const [who, setWho] = useState(null)       // student id
  const [form, setForm] = useState(blank)
  const [phone, setPhone] = useState('')
  const [editPhone, setEditPhone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  // 🎭 card hidden once everyone's sent; it comes back once a week in the last 6 weeks before the show as a reminder.
  // ✕ hides it for a week. Kept on this phone.
  const hideKey = id => `kc_show_hide_${id}`
  const [hidden, setHidden] = useState(() => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('kc_show_hide_')) o[k.slice(13)] = Number(localStorage.getItem(k)) || 0 } } catch { /* private mode */ } return o })
  const hideFor = (id, days = 7) => { const until = Date.now() + days * 864e5; setHidden(h => ({ ...h, [id]: until })); try { localStorage.setItem(hideKey(id), String(until)) } catch { /* ignore */ } }
  const [toast, setToast] = useState('')
  const ids = studentIds.filter(Boolean)
  const key = ids.join(',')
  // 💬 a show asking for feedback (once it's over)
  const [fbEvents, setFbEvents] = useState([])
  useEffect(() => {
    if (!ids.length) return
    supabase.from('show_events').select('id, name').eq('feedback_open', true).then(({ data, error }) => {
      if (error) return
      setFbEvents((data || []).filter(e => { try { return !localStorage.getItem(`kc_show_fb_${e.id}`) } catch { return true } }))
    })
  }, [key])

  useEffect(() => {
    if (!ids.length) return
    let gone = false
    ;(async () => {
      const { data: evs, error } = await supabase.from('show_events').select('*').eq('status', 'open').order('event_date')
      if (error || gone) return   // not set up yet: show nothing
      const live = (evs || []).filter(isOpen)
      if (!live.length) { setEvents([]); return }
      const [{ data: ss }, { data: su }] = await Promise.all([
        supabase.from('students').select(SCOLS).in('id', ids),
        supabase.from('show_signups').select('*').in('event_id', live.map(e => e.id)).in('student_id', ids),
      ])
      if (gone) return
      setEvents(live); setKids((ss || []).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)))
      setMine(Object.fromEntries((su || []).map(r => [`${r.event_id}|${r.student_id}`, r])))
    })()
    return () => { gone = true }
  }, [key])

  function start(ev, sid) {
    const s = sid || kids[0]?.id
    const had = mine[`${ev.id}|${s}`]
    setOpen(ev); setWho(s); setMsg('')
    setForm(had ? { ...blank, ...had } : blank)
    setPhone(had?.contact_phone || profile?.phone || '')
    setEditPhone(false)
  }
  const fbCards = fbEvents.map(e => (
    <div key={'fb' + e.id} className="card ss-card">
      <div style={{ flex: 1, minWidth: 0 }}><div className="ss-kicker">🎭 {e.name}</div><div className="ss-sub">How was it? A minute of feedback helps us plan the next one.</div></div>
      <a className="btn btn-primary" href={`/show-feedback?e=${e.id}&from=app`}>Give feedback</a>
    </div>
  ))
  if (!events.length || !kids.length) return fbCards.length ? <>{fbCards}</> : null

  const kid = kids.find(k => k.id === who)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const missing = open && kid ? [
    asks(open, 'bout', kid) && form.bout == null && 'bout',
    asks(open, 'pads', kid) && form.pads == null && 'pad work demo',
    asks(open, 'leader', kid) && form.leader == null && 'leader',
    asks(open, 'photographer', kid) && form.photographer == null && 'photographer',
    asks(open, 'sponsor', kid) && !form.sponsor && 'sponsorship',
    asks(open, 'raffle', kid) && !form.raffle && 'raffle prize',
    !phone.trim() && 'contact number',
    !form.acknowledged && 'the tick box',
  ].filter(Boolean) : []

  async function send() {
    if (missing.length) { setMsg('Still to answer: ' + missing.join(', ')); return }
    setBusy(true); setMsg('')
    const row = {
      event_id: open.id, student_id: who, contact_phone: phone.trim(), acknowledged: true,
      bout: asks(open, 'bout', kid) ? form.bout : null, pads: asks(open, 'pads', kid) ? form.pads : null,
      leader: asks(open, 'leader', kid) ? form.leader : null, photographer: asks(open, 'photographer', kid) ? form.photographer : null,
      sponsor: asks(open, 'sponsor', kid) ? form.sponsor : null, raffle: asks(open, 'raffle', kid) ? form.raffle : null,
      standard_qty: form.standard_qty, table_qty: form.table_qty,
    }
    const { data, error } = await supabase.from('show_signups').upsert(row, { onConflict: 'event_id,student_id' }).select()
    setBusy(false)
    if (error || !data?.length) { setMsg("Couldn't send it: " + (error?.message || 'not saved') + ' -- check your signal and try again.'); return }
    setMine(m => ({ ...m, [`${open.id}|${who}`]: data[0] }))
    const next = kids.find(k => k.id !== who && !mine[`${open.id}|${k.id}`])
    if (next) { setMsg(`✓ Sent for ${kid.members?.first_name}. Signing up ${next.members?.first_name} too? Pick them above.`); return }
    // all done: close the form and tuck the card away until the weekly reminder
    setToast(`✓ Sent for ${kid.members?.first_name} -- we'll remind you nearer the show.`)
    hideFor(open.id)
    setOpen(null); setMsg('')
    setTimeout(() => setToast(''), 5000)
  }

  const yn = (k) => (
    <div className="ss-seg">{[[true, 'Yes'], [false, 'No']].map(([v, l]) => <button key={l} type="button" className={form[k] === v ? 'on' : ''} onClick={() => set(k, v)}>{l}</button>)}</div>
  )
  const choice = (k, opts) => (
    <div className="ss-col">{opts.map(([v, l]) => <button key={v} type="button" className={form[k] === v ? 'on' : ''} onClick={() => set(k, v)}>{l}</button>)}</div>
  )
  const step = (k, label, price) => (
    <div className="ss-step">
      <div style={{ flex: 1 }}><b>{label}</b><small>{money(price)} each</small></div>
      <button type="button" aria-label={`One fewer ${label}`} onClick={() => set(k, Math.max(0, form[k] - 1))}>−</button>
      <span>{form[k]}</span>
      <button type="button" aria-label={`One more ${label}`} onClick={() => set(k, Math.min(20, form[k] + 1))}>+</button>
    </div>
  )
  const tickets = form.standard_qty + form.table_qty
  const total = form.standard_qty * Number(open?.price_standard || 0) + form.table_qty * Number(open?.price_table || 0)

  return (
    <>
      {fbCards}
      {toast && <div className="card ss-card"><div className="ss-done" style={{ flex: 1 }}>{toast}</div></div>}
      {events.map(ev => {
        const done = kids.filter(k => mine[`${ev.id}|${k.id}`])
        const allDone = kids.length > 0 && done.length >= kids.length
        const daysTo = ev.event_date ? (new Date(ev.event_date + 'T12:00:00') - Date.now()) / 864e5 : null
        if ((hidden[ev.id] || 0) > Date.now()) return null                         // ✕ hidden for the week
        if (allDone && !(daysTo != null && daysTo <= 42)) return null              // all sent: only as a reminder in the last 6 weeks
        return (
          <div key={ev.id} className="card ss-card">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ss-kicker">🎭 {allDone ? 'Reminder · ' : ''}{ev.name}</div>
              <div className="ss-sub">{[showDate(ev.event_date), ev.doors && `Doors ${ev.doors}`, ev.venue].filter(Boolean).join(' · ')}</div>
              {done.length > 0 && <div className="ss-done">✓ Sent for {done.map(k => k.members?.first_name).join(', ')}</div>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <button type="button" className="btn btn-primary" onClick={() => start(ev)}>{done.length ? 'View / change' : 'Sign up'}</button>
              <button type="button" className="ss-link" style={{ fontSize: 12, color: 'var(--text-tertiary)' }} onClick={() => hideFor(ev.id)}>✕ Hide for a week</button>
            </div>
          </div>
        )
      })}

      {open && kid && (
        <div className="ss-back" onClick={() => setOpen(null)}>
          <div className="ss-sheet" role="dialog" aria-label={`${open.name} sign-up`} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ flex: 1 }}>
                <div className="ss-kicker">EXPRESSION OF INTEREST</div>
                <h2 className="ss-title">{open.name}</h2>
                <div className="ss-sub">{[showDate(open.event_date), open.doors && `Doors ${open.doors}`, open.venue].filter(Boolean).join(' · ')}</div>
                <div className="ss-sub">Standard seat {money(open.price_standard)} · Table seat {money(open.price_table)}{open.info ? ` · ${open.info}` : ''}</div>
              </div>
              <button type="button" className="btn btn-sm" aria-label="Close" onClick={() => setOpen(null)}>✕</button>
            </div>

            <section className="ss-sec">
              <div className="ss-lab">SIGNING UP</div>
              {kids.length > 1 && (
                <div className="ss-seg">{kids.map(k => <button key={k.id} type="button" className={k.id === who ? 'on' : ''} onClick={() => start(open, k.id)}>
                  {k.members?.first_name}{mine[`${open.id}|${k.id}`] ? ' ✓' : ''}</button>)}</div>
              )}
              <div className="ss-grid">
                <span>Name</span><b>{`${kid.members?.first_name || ''} ${kid.members?.last_name || ''}`.trim()}</b>
                <span>Age</span><b>{ageOn(kid.members?.date_of_birth) ?? '—'}</b>
                <span>Trains at</span><b>{trainsAt(kid)}</b>
                <span>Contact</span>
                {editPhone ? <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} aria-label="Contact number" autoFocus />
                  : <b>{phone || 'none saved'} <button type="button" className="ss-link" onClick={() => setEditPhone(true)}>Change</button></b>}
              </div>
            </section>

            <section className="ss-sec">
              <div className="ss-lab">TICKETS</div>
              {step('standard_qty', 'Standard seat', open.price_standard)}
              {step('table_qty', 'Table seat', open.price_table)}
              <div className="ss-total"><span>{tickets} ticket{tickets === 1 ? '' : 's'}</span><b>{money(total)}</b></div>
              <small className="ss-sub">Under 16s must come with an adult.{tickets >= 5 ? ' 5 or more: a coach will be in touch.' : ''}</small>
            </section>

            {(asks(open, 'bout', kid) || asks(open, 'pads', kid) || asks(open, 'leader', kid)) && (
              <section className="ss-sec">
                <div className="ss-lab">TAKING PART ON THE NIGHT</div>
                {asks(open, 'bout', kid) && <div className="ss-q"><b>Would you like a competitive bout?</b>{yn('bout')}</div>}
                {asks(open, 'pads', kid) && <div className="ss-q"><b>Would you like to do a pad work demonstration?</b>{yn('pads')}</div>}
                {asks(open, 'leader', kid) && <div className="ss-q"><b>Would you like to be a leader on the night?</b>{yn('leader')}</div>}
              </section>
            )}

            {(asks(open, 'photographer', kid) || asks(open, 'sponsor', kid) || asks(open, 'raffle', kid)) && (
              <section className="ss-sec">
                <div className="ss-lab">EXTRAS</div>
                {asks(open, 'photographer', kid) && <div className="ss-q"><b>Book a slot with the professional photographer? (extra charge)</b>{yn('photographer')}</div>}
                {asks(open, 'sponsor', kid) && <div className="ss-q"><b>Sponsoring this or other events</b>{choice('sponsor', SPONSOR_OPTS)}</div>}
                {asks(open, 'raffle', kid) && <div className="ss-q"><b>Donating a raffle prize</b>{choice('raffle', RAFFLE_OPTS)}</div>}
              </section>
            )}

            <label className="ss-ack">
              <input type="checkbox" checked={form.acknowledged} onChange={e => set('acknowledged', e.target.checked)} />
              <span>I understand this is an expression of interest -- only payment secures tickets, first come first served.</span>
            </label>
            {msg && <div className={`ss-msg${msg.startsWith('✓') ? ' ok' : ''}`}>{msg}</div>}
            <button type="button" className="btn btn-primary ss-send" disabled={busy} onClick={send}>{busy ? 'Sending…' : mine[`${open.id}|${who}`] ? 'Save changes' : 'Send my interest'}</button>
            {open.closes_on && <small className="ss-sub" style={{ textAlign: 'center' }}>You can change your answers until {showDate(open.closes_on)}.</small>}
          </div>
        </div>
      )}
    </>
  )
}
