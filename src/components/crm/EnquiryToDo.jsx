import { useMemo, useRef, useState } from 'react'
import { personaliseEnquiry, whatsappHref } from './EnquiryTemplates.jsx'
import WaIcon from '../shared/WaIcon.jsx'

// 📋 To do today: exactly who needs chasing, in order, with one-tap actions. Sending from here marks them
// contacted, logs it and sets the next follow-up -- the stage lists underneath stay as they are.
const DAY = 864e5
const today = () => new Date().toISOString().slice(0, 10)
const addDays = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10)
const ageDays = iso => iso ? (Date.now() - new Date(iso).getTime()) / DAY : 0
export function speedBadge(e) {
  if (e.status !== 'not_started') return null
  const h = (Date.now() - new Date(e.created_at || (e.enquiry_date + 'T09:00:00')).getTime()) / 36e5
  const label = h < 1 ? 'New · now' : h < 24 ? `New · ${Math.round(h)}h` : `New · ${Math.floor(h / 24)}d`
  return { label, colour: h < 24 ? '#1D9E75' : h < 48 ? '#EF9F27' : '#E24B4A' }
}
// the template that suits each reason (by name), with a fallback message if there's no such template
const SUGGEST = {
  new: [/first/i, "Hi {name}, thanks for getting in touch with KR Centre! When would suit {who} to come in for a free intro session?"],
  follow: [/follow/i, "Hi {name}, just following up on your enquiry with KR Centre -- would you like to book a free intro session?"],
  trial: [/reminder|trial/i, "Hi {name}, just a reminder of {who}'s intro session: {intro_details}. See you there!"],
  noshow: [/rebook|missed/i, "Hi {name}, sorry we missed you at the intro session -- would you like to rebook for another day?"],
  join: [/join|review|starter/i, "Hi {name}, great to see {who} at the intro session! Would you like to get {them} signed up?"],
  cold: [/follow/i, "Hi {name}, just checking in one last time -- let us know if you'd still like to try a session at KR Centre."],
  welcome: [/welcome|new starter/i, "Hi {name}, welcome to KR Centre! We're really pleased {who_is} joining us. Any questions at all, just message us here."],
}
// which point of contact this is
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th')
const stepOf = (why, e) => ({ new: '1st contact', follow: `${ord((e.contact_count || 0) + 1)} contact · follow-up`, trial: 'Trial reminder', noshow: 'Rebook the trial',
  join: 'Ready to join?', cold: `${ord((e.contact_count || 0) + 1)} contact · last try`, welcome: 'Welcome message (joined)' })[why]

export default function EnquiryToDo({ enquiries, templates = [], classes = [], onContact, onPatch, onNotInterested, onWaitingList, onOpen }) {
  const [menuFor, setMenuFor] = useState(null)   // 💤 held: the small menu for this enquiry
  const holdRef = useRef(null)
  const [open, setOpen] = useState(false)   // starts folded -- the count shows on the bar
  const groups = useMemo(() => {
    const t = today(), tm = addDays(1)
    const intro = e => String(e.intro_date || '').slice(0, 10)
    const due = e => e.next_follow_up ? e.next_follow_up <= t : ageDays(e.last_contacted_at || e.updated_at) >= 3
    const snoozed = e => e.next_follow_up && e.next_follow_up > t
    const g = [
      ['new', '🆕 New -- not contacted yet', enquiries.filter(e => e.status === 'not_started' && !snoozed(e)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))],
      ['trial', '📅 Trial today / tomorrow -- send a reminder', enquiries.filter(e => e.status === 'trial_booked' && (intro(e) === t || intro(e) === tm))],
      ['noshow', "❓ Trial date passed -- didn't attend?", enquiries.filter(e => e.status === 'trial_booked' && intro(e) && intro(e) < t && !snoozed(e))],
      ['follow', '🔁 Follow-ups due', enquiries.filter(e => e.status === 'contacted' && (e.contact_count || 0) < 3 && due(e))],
      ['join', '✅ Attended -- not joined yet', enquiries.filter(e => e.status === 'attended' && due(e))],
      ['cold', '🧊 Going cold -- 3 tries, no reply', enquiries.filter(e => e.status === 'contacted' && (e.contact_count || 0) >= 3 && due(e))],
      ['welcome', '🎉 Joined -- send a welcome message', enquiries.filter(e => e.status === 'joined' && !e.welcome_sent_at && ageDays(e.updated_at) <= 14)],
    ]
    return g.filter(([, , list]) => list.length)
  }, [enquiries])
  const total = groups.reduce((n, [, , l]) => n + l.length, 0)
  const textFor = (e, why) => {
    const [re, fallback] = SUGGEST[why]
    const tpl = templates.find(t => (t.kind || 'enquiry') === 'enquiry' && re.test(t.label || ''))
    return { label: tpl?.label || 'Suggested message', text: personaliseEnquiry(tpl?.body || fallback, e, classes) }
  }
  const btn = { minHeight: 44, padding: '0 4px', fontSize: 20, lineHeight: 1, width: '100%', justifyContent: 'center', boxSizing: 'border-box', whiteSpace: 'nowrap' }
  // a button slot that's always there (greyed if there's no number) so the columns line up
  const cell = (ok, el, label) => ok ? el : <span className="btn btn-sm" aria-disabled="true" style={{ ...btn, opacity: 0.3, pointerEvents: 'none' }}>{label}</span>
  // welcome messages don't count as chasing: they just mark the welcome as sent
  const send = (e, why, kind, label) => why === 'welcome'
    ? onPatch(e, { welcome_sent_at: new Date().toISOString() }, kind, `Welcome message${label ? ` (${label})` : ''}`)
    : onContact(e, kind, label ? `${({ whatsapp: 'WhatsApp', text: 'Text' })[kind] || ''}: ${label} · ${stepOf(why, e)}` : stepOf(why, e))
  return (
    <div className="card" style={{ marginBottom: 14, padding: 12, borderLeft: '3px solid #EF9F27' }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', padding: 0, color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
        <b style={{ flex: 1, textAlign: 'left', fontSize: 15 }}>📋 To do today</b>
        <span style={{ fontSize: 13, fontWeight: 700, color: total ? '#EF9F27' : '#1D9E75' }}>{total ? `${total} to chase` : '✓ all done'}</span>
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && groups.map(([why, title, list]) => (
        <div key={why} style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>{title} ({list.length})</div>
          {list.slice(0, 15).map(e => {
            const sb = speedBadge(e), msg = textFor(e, why)
            return (
              <div key={e.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border)' }}>
                <button type="button" onClick={() => onOpen?.(e)} style={{ width: '100%', background: 'none', border: 'none', padding: 0, textAlign: 'left', color: 'var(--text)', cursor: 'pointer', fontFamily: 'inherit', marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{e.name}</span>
                    {sb && <span style={{ fontSize: 10, color: sb.colour, border: `1px solid ${sb.colour}88`, borderRadius: 8, padding: '0 6px' }}>{sb.label}</span>}
                    <span style={{ fontSize: 10, fontWeight: 700, color: '#8FC3F5', border: '1px solid #378ADD66', borderRadius: 8, padding: '0 6px' }}>{stepOf(why, e)}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    {e.contact_phone || e.contact_email || 'no contact details'}{e.intro_date ? ` · intro ${new Date(String(e.intro_date).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}{e.contact_count ? ` · ${e.contact_count} contact${e.contact_count === 1 ? '' : 's'} so far` : ''} · <i>{msg.label}</i>
                  </div>
                </button>
                {/* the same 5 buttons in the same place on every row -- greyed out when they don't apply */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
                  {cell(e.contact_phone, <a className="btn btn-sm" style={btn} aria-label="Call" title="Call" href={`tel:${e.contact_phone}`} onClick={() => onContact(e, 'call')}>📞</a>, '📞')}
                  {cell(e.contact_phone, <a className="btn btn-sm" style={{ ...btn, borderColor: '#25D36688', color: '#25D366' }} target="_blank" rel="noreferrer" title={`WhatsApp: ${msg.label}`}
                    aria-label="WhatsApp" href={whatsappHref(e.contact_phone, msg.text)} onClick={() => send(e, why, 'whatsapp', msg.label)}><WaIcon size={22} /></a>, <WaIcon size={22} />)}
                  {cell(e.contact_phone && /^(?:\+447|07)/.test(e.contact_phone), <a className="btn btn-sm" style={btn} title={`Text: ${msg.label}`}
                    aria-label="Text" href={`sms:${e.contact_phone}?&body=${encodeURIComponent(msg.text)}`} onClick={() => send(e, why, 'text', msg.label)}>💬</a>, '💬')}
                  <button type="button" className="btn btn-sm" style={btn} aria-label="Done" title="Done another way (e.g. your own phone)" onClick={() => send(e, why, 'outside')}>✅</button>
                  {why === 'cold'
                    ? <button type="button" className="btn btn-sm" style={{ ...btn, color: '#E24B4A', borderColor: '#E24B4A88' }} aria-label="Not interested" title="Not interested" onClick={() => onNotInterested(e)}>🚫</button>
                    : why === 'welcome' ? <button type="button" className="btn btn-sm" style={btn} aria-label="Skip" title="No welcome needed" onClick={() => onPatch(e, { welcome_sent_at: new Date().toISOString() }, 'note', 'Welcome not needed')}>⏭️</button>
                    : <button type="button" className="btn btn-sm" style={btn} aria-label="Snooze 2 days (hold for more)" title="Tap: hide it for 2 days · Hold: more options"
                        onClick={() => { if (holdRef.current === 'held') { holdRef.current = null; return } onPatch(e, { next_follow_up: addDays(2) }, 'snooze', 'Snoozed 2 days') }}
                        onPointerDown={() => { holdRef.current = setTimeout(() => { holdRef.current = 'held'; setMenuFor(m => m === e.id ? null : e.id) }, 450) }}
                        onPointerUp={() => { if (holdRef.current && holdRef.current !== 'held') { clearTimeout(holdRef.current); holdRef.current = null } }}
                        onPointerLeave={() => { if (holdRef.current && holdRef.current !== 'held') { clearTimeout(holdRef.current); holdRef.current = null } }}
                        onContextMenu={ev => ev.preventDefault()}>💤</button>}
                </div>
                {/* 💤 held: a small menu */}
                {menuFor === e.id && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6, marginTop: 6, padding: 8, borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--bg-secondary)' }}>
                    {[['💤 Snooze 2 days', () => onPatch(e, { next_follow_up: addDays(2) }, 'snooze', 'Snoozed 2 days')],
                      ['💤 Snooze 1 week', () => onPatch(e, { next_follow_up: addDays(7) }, 'snooze', 'Snoozed 1 week')],
                      ['⏳ Waiting list', () => onWaitingList?.(e)],
                      ['🚫 Not interested', () => onNotInterested(e)]].map(([l, fn]) => (
                      <button key={l} type="button" className="btn btn-sm" style={{ minHeight: 40, justifyContent: 'center', fontSize: 13 }} onClick={() => { setMenuFor(null); fn() }}>{l}</button>
                    ))}
                    <button type="button" className="btn btn-sm" style={{ gridColumn: '1 / -1', minHeight: 32, justifyContent: 'center', fontSize: 12 }} onClick={() => setMenuFor(null)}>Close</button>
                  </div>
                )}
              </div>
            )
          })}
          {list.length > 15 && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', paddingTop: 4 }}>+{list.length - 15} more -- they're in the lists below</div>}
        </div>
      ))}
      {open && total > 0 && <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>📞 call · <span style={{ color: '#25D366' }}>●</span> WhatsApp · 💬 text · ✅ done another way · 💤 hide 2 days · 🚫 not interested · ⏭️ no welcome needed</div>}
      {open && !total && <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>Nobody to chase right now. New enquiries, follow-ups and trial reminders show here.</div>}
    </div>
  )
}

// 📊 Funnel: enquiries in a month and how far they got, plus where they came from
export function EnquiryFunnel({ enquiries }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const list = enquiries.filter(e => String(e.enquiry_date || e.created_at || '').slice(0, 7) === month)
  const reached = (e, st) => ({ contacted: (e.contact_count || 0) > 0 || !['not_started'].includes(e.status), trial: !!e.intro_date || ['trial_booked', 'attended', 'joined'].includes(e.status), attended: ['attended', 'joined'].includes(e.status), joined: e.status === 'joined' })[st]
  const steps = [['Enquiries', list.length], ...['contacted', 'trial', 'attended', 'joined'].map(st => [st[0].toUpperCase() + st.slice(1), list.filter(e => reached(e, st)).length])]
  const SRC = { call: 'Phone call', text: 'Text', email: 'Email', facebook_ad: 'Social / Facebook', website: 'Website' }
  const bySource = {}
  list.forEach(e => { const k = SRC[e.contact_method] || e.contact_method || 'Other'; (bySource[k] ||= { n: 0, joined: 0 }); bySource[k].n++; if (e.status === 'joined') bySource[k].joined++ })
  return (
    <div className="card" style={{ marginBottom: 14, padding: 12 }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', padding: 0, color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
        <b style={{ flex: 1, textAlign: 'left', fontSize: 15 }}>📊 How enquiries are turning out</b>
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop: 10 }}>
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} style={{ marginBottom: 10 }} />
          {steps.map(([label, n], i) => {
            const pct = steps[0][1] ? Math.round(n / steps[0][1] * 100) : 0
            return (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 6 }}>
                <span style={{ width: 82 }}>{label}</span>
                <div style={{ flex: 1, height: 14, background: 'var(--bg-secondary)', borderRadius: 7, overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: ['#EF9F27', '#378ADD', '#8B5CF6', '#0EA5A4', '#1D9E75'][i] }} /></div>
                <b style={{ width: 70, textAlign: 'right' }}>{n}{i ? ` · ${pct}%` : ''}</b>
              </div>
            )
          })}
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', margin: '12px 0 6px' }}>Where they came from</div>
          {Object.entries(bySource).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '3px 0', borderTop: '1px solid var(--border)' }}>
              <span>{k}</span><span>{v.n} enquir{v.n === 1 ? 'y' : 'ies'} · {v.joined} joined{v.n ? ` (${Math.round(v.joined / v.n * 100)}%)` : ''}</span>
            </div>
          ))}
          {!list.length && <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>No enquiries that month.</div>}
        </div>
      )}
    </div>
  )
}
