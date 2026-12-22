import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../hooks/useAuth.jsx'

// 🎁 Welcome pack. Straight after an admin marks someone ✓ Joined (the "Has X joined?" pop-up or its
// reminder), this asks them to hand over the printed pack -- or send the digital version (a private link
// by WhatsApp / email / text). "Remind me later" brings it back to that admin the next day. Packs not yet
// given show a 🎁 on the Students page and in CRM › Enquiries › Welcome packs.
export const PACK_ITEMS = ['Welcome folder (cover, letter, your details)', 'Club rules ("Do or Do Not")', 'Bring a Friend poster', '2 × VIP invites']
export const openWelcomePack = (student_id, fresh = false) => window.dispatchEvent(new CustomEvent('kc-welcome-pack', { detail: { student_id, fresh } }))

const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
const dayNames = d => String(d || '').split(/\s*[/,&]\s*/).map(x => DAYS[x.trim().slice(0, 3).toLowerCase()] || x.trim()).filter(Boolean)
const hm = t => { const [h, m] = String(t || '').slice(0, 5).split(':').map(Number); if (isNaN(h)) return String(t || ''); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}` }
const venueFrom = (s, classes) => classes?.[0]?.name || (/derby moor/i.test(s?.class_schedule || '') ? 'Derby Moore' : /moorway/i.test(s?.class_schedule || '') ? 'Moorways' : 'KR Centre')
export function trainingTimes(s, classes) {
  if (classes?.length) return classes.flatMap(c => dayNames(c.day).map(d => `${d} ${hm(c.time)}`))
  const days = dayNames((s?.class_schedule || '').replace(/derby moore?|moorways?/ig, ''))
  const times = [s?.class_time, s?.class_time_2].filter(Boolean)
  return days.map((d, i) => `${d}${times[i] || times[0] ? ' ' + hm(times[i] || times[0]) : ''}`)
}
const waNum = p => { const d = String(p || '').replace(/[^0-9]/g, ''); return d.startsWith('0') ? '44' + d.slice(1) : d }
const brandOf = s => s?.discipline === 'KRBA' ? 'KR Centre' : 'Derby PKA Kickboxing'
const priceKey = s => s?.discipline === 'KRBA' ? 'KRBA' : 'PKA'   // KR later
const money = n => n == null || n === '' ? '' : `£${Number(n).toFixed(2)}`
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), b => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 57]).join('')

async function loadPack(student_id) {
  const [{ data: s }, { data: pack }, { data: asg }, { data: g }] = await Promise.all([
    supabase.from('students').select('id, discipline, class_schedule, class_time, class_time_2, guardian_name, member_id, members(id, first_name, last_name, email, phone, houses(name))').eq('id', student_id).maybeSingle(),
    supabase.from('welcome_packs').select('*').eq('student_id', student_id).maybeSingle(),
    supabase.from('student_class_assignments').select('classes(name, day_of_week, start_time)').eq('student_id', student_id).is('end_date', null),
    supabase.from('guardians').select('parent_member_id').eq('student_id', student_id),
  ])
  let parent = null
  if (g?.length) { const { data: ps } = await supabase.from('members').select('first_name, email, phone').in('id', g.map(x => x.parent_member_id)); parent = (ps || []).find(p => p.phone || p.email) || null }
  const classes = (asg || []).map(a => a.classes).filter(Boolean).map(c => ({ name: c.name, day: c.day_of_week, time: String(c.start_time || '').slice(0, 5) }))
  return { s, pack, classes, parent }
}

export default function WelcomePackPrompt() {
  const { isAdmin, profile } = useAuth()
  const [d, setD] = useState(null)     // { s, pack, classes, parent }
  const [busy, setBusy] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const [amount, setAmount] = useState('')

  async function open(student_id, fresh) {
    const x = await loadPack(student_id)
    if (!x.s) return
    let pack = x.pack
    if (!pack && fresh) {
      const { data: pr } = await supabase.from('settings').select('value').eq('key', 'monthly_prices').maybeSingle()
      const price = pr?.value?.[priceKey(x.s)] ?? null
      const { data, error } = await supabase.from('welcome_packs').insert({ student_id, joined_by: profile?.id || null, monthly_amount: price }).select().single()
      if (error) { if (/welcome_packs/.test(error.message)) alert('Welcome pack: run supabase_welcome_pack.sql first.'); return }
      pack = data
    }
    if (!pack) return
    setAmount(pack.monthly_amount ?? ''); setSendOpen(false)
    setD({ ...x, pack })
  }

  useEffect(() => {
    if (!isAdmin) return
    const on = e => { const { student_id, fresh } = e.detail || {}; if (student_id) open(student_id, fresh) }
    window.addEventListener('kc-welcome-pack', on)
    return () => window.removeEventListener('kc-welcome-pack', on)
  }, [isAdmin, profile?.id])   // eslint-disable-line react-hooks/exhaustive-deps

  // opening the app: packs this admin marked joined, not given yet, reminder due -> ask again (one at a time)
  useEffect(() => {
    if (!isAdmin || !profile?.id) return
    const t = setTimeout(async () => {
      const { data } = await supabase.from('welcome_packs').select('student_id, remind_at').eq('status', 'to_give').eq('joined_by', profile.id)
      const due = (data || []).find(p => !p.remind_at || new Date(p.remind_at) <= new Date())
      if (due) open(due.student_id, false)
    }, 2500)
    return () => clearTimeout(t)
  }, [isAdmin, profile?.id])   // eslint-disable-line react-hooks/exhaustive-deps

  if (!isAdmin || !d) return null
  const { s, pack, classes, parent } = d
  const m = s.members || {}
  const first = m.first_name || ''
  const to = parent || { first_name: (s.guardian_name || '').trim().split(/\s+/)[0] || first, email: m.email, phone: m.phone }
  const child = !!parent || !!s.guardian_name
  const close = () => setD(null)
  const save = async patch => {
    setBusy(true)
    const { error } = await supabase.from('welcome_packs').update({ ...patch, updated_at: new Date().toISOString() }).eq('student_id', s.id)
    setBusy(false)
    if (error) { alert(error.message); return false }
    window.dispatchEvent(new Event('kc-welcome-pack-changed'))
    return true
  }
  const saveAmount = async () => { const v = amount === '' ? null : Number(amount); if (v !== pack.monthly_amount) await save({ monthly_amount: v }) }

  async function linkFor() {
    if (pack.token && (!pack.token_expires || new Date(pack.token_expires) > new Date())) return `${window.location.origin}/welcome?t=${pack.token}`
    const t = token(), exp = new Date(Date.now() + 60 * 864e5).toISOString()
    await save({ token: t, token_expires: exp })
    setD(x => ({ ...x, pack: { ...x.pack, token: t, token_expires: exp } }))
    return `${window.location.origin}/welcome?t=${t}`
  }
  const msgFor = link => `Hi ${to.first_name || ''} 👋 Welcome to ${brandOf(s)}! Here's ${child ? `${first}'s` : 'your'} welcome pack -- training times, house, club info and 2 VIP invites to share with friends: ${link}`

  async function send(via) {
    await saveAmount()
    const link = await linkFor()
    const text = msgFor(link)
    if (via === 'email') {
      if (!to.email) return alert('No email address on record.')
      setBusy(true)
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ to: to.email, subject: `Welcome to ${brandOf(s)}${child ? ` -- ${first}'s welcome pack` : ''}`, text }) })
      setBusy(false)
      if (!res.ok) return alert("The email didn't send -- try WhatsApp or text.")
    } else {
      if (!to.phone) return alert('No phone number on record.')
      window.open(via === 'whatsapp' ? `https://wa.me/${waNum(to.phone)}?text=${encodeURIComponent(text)}` : `sms:${to.phone}?&body=${encodeURIComponent(text)}`, '_blank')
    }
    if (await save({ status: pack.status === 'given' ? 'given' : 'sent', sent_at: new Date().toISOString(), sent_via: via })) close()
  }

  const times = trainingTimes(s, classes)
  const row = (k, v) => <><span style={{ color: 'var(--text-secondary)' }}>{k}</span><span>{v}</span></>
  const btn = { minHeight: 44, justifyContent: 'center', width: '100%' }
  return createPortal(
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 'calc(var(--kc-vh, 1vh) * 100)', zIndex: 905, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 400, maxHeight: '90%', overflowY: 'auto', padding: 18, position: 'relative', borderColor: '#EF9F27' }}>
        <button type="button" onClick={async () => { await save({ remind_at: new Date(Date.now() + 864e5).toISOString() }); close() }} title="Remind me later" style={{ position: 'absolute', top: 10, right: 12, background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text-secondary)' }}>✕</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#EF9F2722', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>🎁</div>
          <div><div style={{ fontSize: 17, fontWeight: 800 }}>Welcome pack for {first} {m.last_name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Joined {new Date(pack.joined_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {venueFrom(s, classes)}{m.houses?.name ? ` · ${m.houses.name}` : ''}
              {pack.status !== 'to_give' && <b style={{ color: '#1D9E75' }}> · {pack.status === 'given' ? '✓ given' : '✓ sent'}</b>}</div></div>
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.2, color: 'var(--text-tertiary)', marginBottom: 6 }}>THEIR DETAILS</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 14px', fontSize: 14, background: 'var(--bg-secondary)', borderRadius: 10, padding: '10px 12px', marginBottom: 6, alignItems: 'center' }}>
          {row('Venue', venueFrom(s, classes))}
          {row('Days & times', times.length ? times.join(' · ') : <span style={{ color: 'var(--text-tertiary)' }}>no class set</span>)}
          {row('House', m.houses?.name ? <b style={{ color: '#EF9F27' }}>{m.houses.name}</b> : '—')}
          <span style={{ color: 'var(--text-secondary)' }}>Monthly</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>£<input type="number" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} onBlur={saveAmount} style={{ width: 90, minHeight: 34, fontSize: 15 }} /></span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 12 }}>From their record. Monthly = the {priceKey(s)} price in Settings -- change it here for a one-off.</div>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.2, color: 'var(--text-tertiary)', marginBottom: 6 }}>IN THE PACK</div>
        <ul style={{ margin: '0 0 14px', paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>{PACK_ITEMS.map(t => <li key={t}>{t}</li>)}</ul>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button type="button" className="btn" disabled={busy} style={{ ...btn, borderColor: '#1D9E75', color: '#1D9E75', fontWeight: 700 }}
            onClick={async () => { await saveAmount(); if (await save({ status: 'given', given_at: new Date().toISOString() })) close() }}>✓ Given in person</button>
          <button type="button" className="btn btn-primary" disabled={busy} style={btn} onClick={() => setSendOpen(o => !o)}>📲 Send digital pack</button>
          {sendOpen && (
            <div style={{ background: 'var(--bg-secondary)', borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>To {to.first_name || 'them'}{child ? ` (${first}'s parent)` : ''} · {[to.phone, to.email].filter(Boolean).join(' · ') || 'no contact details on record'}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-sm" disabled={busy || !to.phone} style={{ flex: 1, minHeight: 40, justifyContent: 'center', borderColor: '#25D36688' }} onClick={() => send('whatsapp')}>💬 WhatsApp</button>
                <button type="button" className="btn btn-sm" disabled={busy || !to.email} style={{ flex: 1, minHeight: 40, justifyContent: 'center' }} onClick={() => send('email')}>✉️ Email</button>
                <button type="button" className="btn btn-sm" disabled={busy || !to.phone} style={{ flex: 1, minHeight: 40, justifyContent: 'center' }} onClick={() => send('text')}>📱 Text</button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>A private welcome page: their details, the welcome letter, club rules, Bring a Friend and 2 VIP invites to share. Works for 60 days, no login.</div>
            </div>
          )}
          <button type="button" className="btn" disabled={busy} style={{ ...btn, border: 0, color: 'var(--text-secondary)' }}
            onClick={async () => { await saveAmount(); await save({ remind_at: new Date(Date.now() + 864e5).toISOString() }); close() }}>⏰ Remind me later</button>
        </div>
      </div>
    </div>, document.body)
}

// CRM › Enquiries › Welcome packs: To give / Sent / Given
export function WelcomePacksPanel() {
  const [rows, setRows] = useState(null)
  const [view, setView] = useState('to_give')
  const [err, setErr] = useState('')
  async function load() {
    const { data, error } = await supabase.from('welcome_packs').select('*, students(id, members(first_name, last_name))').order('joined_at', { ascending: false })
    if (error) { setErr(/welcome_packs/.test(error.message) ? 'Run supabase_welcome_pack.sql first (Supabase → SQL Editor).' : error.message); setRows([]); return }
    const ids = (data || []).filter(p => p.status === 'to_give').map(p => p.student_id)
    let since = {}
    if (ids.length) {
      const { data: att } = await supabase.from('attendance').select('student_id, session_date').in('student_id', ids)
      ;(att || []).forEach(a => { const p = data.find(x => x.student_id === a.student_id); if (p && a.session_date >= p.joined_at.slice(0, 10)) since[a.student_id] = (since[a.student_id] || 0) + 1 })
    }
    setRows((data || []).map(p => ({ ...p, since: since[p.student_id] || 0 })))
  }
  useEffect(() => { load(); const on = () => load(); window.addEventListener('kc-welcome-pack-changed', on); return () => window.removeEventListener('kc-welcome-pack-changed', on) }, [])
  if (err) return <div className="card"><p style={{ margin: 0 }}>{err}</p></div>
  if (!rows) return <div className="card"><p style={{ margin: 0 }}>Loading…</p></div>
  const count = k => rows.filter(r => r.status === k).length
  const list = rows.filter(r => r.status === view)
  const pill = (k, l, c) => <button key={k} type="button" onClick={() => setView(k)} style={{ minHeight: 40, padding: '0 14px', borderRadius: 20, border: `1px solid ${c}`, background: view === k ? `${c}33` : 'transparent', color: c, fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>{l} · {count(k)}</button>
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}><span style={{ fontSize: 20 }}>🎁</span><b style={{ flex: 1, fontSize: 16 }}>Welcome packs</b></div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>{pill('to_give', 'To give', '#EF9F27')}{pill('sent', 'Sent', '#378ADD')}{pill('given', 'Given', '#1D9E75')}</div>
      {list.length === 0 && <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>{view === 'to_give' ? 'All new members have their pack. 🎉' : 'None yet.'}</div>}
      {list.map(r => {
        const n = `${r.students?.members?.first_name || ''} ${r.students?.members?.last_name || ''}`.trim()
        const overdue = r.status === 'to_give' && r.since >= 2
        return (
          <div key={r.student_id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderTop: '1px solid var(--border)', padding: '8px 0' }}>
            <button type="button" onClick={() => openWelcomePack(r.student_id)} style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 0, color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--font-sans)', padding: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{n}</div>
              <div style={{ fontSize: 12, color: overdue ? '#E24B4A' : 'var(--text-tertiary)' }}>Joined {new Date(r.joined_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                {r.status === 'to_give' ? ` · ${r.since} session${r.since === 1 ? '' : 's'} since${overdue ? ' -- overdue' : ''}` : r.status === 'sent' ? ` · sent by ${r.sent_via || 'link'} ${new Date(r.sent_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ` · given ${new Date(r.given_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</div>
            </button>
            {r.status !== 'given' && <button type="button" className="btn btn-sm" style={{ minHeight: 36 }} onClick={async () => { await supabase.from('welcome_packs').update({ status: 'given', given_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('student_id', r.student_id); load() }}>✓ Given</button>}
            {r.status === 'to_give' && <button type="button" className="btn btn-sm" style={{ minHeight: 36 }} title="Send digital pack" onClick={() => openWelcomePack(r.student_id)}>📲</button>}
          </div>
        )
      })}
    </div>
  )
}

// Settings: monthly price per group (admin) -- filled into the welcome pack
export function MonthlyPricesCard() {
  const [v, setV] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('settings').select('value').eq('key', 'monthly_prices').maybeSingle().then(({ data }) => setV(data?.value || {})) }, [])
  if (!v) return null
  async function save(next) {
    setV(next)
    const { error } = await supabase.from('settings').upsert({ key: 'monthly_prices', value: next }, { onConflict: 'key' })
    setMsg(error ? error.message : '✓ Saved'); setTimeout(() => setMsg(''), 1500)
  }
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}><b style={{ flex: 1 }}>💷 Monthly price per group</b>{msg && <span style={{ fontSize: 12, color: msg.startsWith('✓') ? '#1D9E75' : '#E24B4A' }}>{msg}</span>}</div>
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>Shown in new members' welcome pack (can be changed per person there). Only PKA is used for now.</div>
      {['PKA', 'KRBA', 'KR'].map(g => (
        <div key={g} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderTop: '1px solid var(--border)' }}>
          <span style={{ flex: 1, fontWeight: 600 }}>{g}</span>
          <span>£</span>
          <input type="number" step="0.01" inputMode="decimal" defaultValue={v[g] ?? ''} placeholder="not set" style={{ width: 100, minHeight: 36 }}
            onBlur={e => { const n = e.target.value === '' ? undefined : Number(e.target.value); if (n === v[g]) return; const next = { ...v }; if (n === undefined) delete next[g]; else next[g] = n; save(next) }} />
        </div>
      ))}
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 6 }}>{money(v.PKA) ? `PKA ${money(v.PKA)} a month.` : ''}</div>
    </div>
  )
}
