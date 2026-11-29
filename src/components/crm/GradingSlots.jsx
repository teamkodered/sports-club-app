import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 🕘 Grading time slots: share the grading's students out into time slots by age + the grade they're taking,
// move anyone between slots, print a list / examiners form per slot. Saved on each request (time_slot).
// Slots are editable (settings 'grading_slots').
const COLOURS = ['ungraded', 'red', 'yellow', 'orange', 'green', 'blue', 'purple', 'brown', 'black']
const rank = g => { const s = String(g || '').toLowerCase(); let r = -1; COLOURS.forEach((c, i) => { if (s.includes(c)) r = i }); return /black|dan/.test(s) ? 8 : r }
export const DEFAULT_SLOTS = [
  { time: '09:30', label: '3–6 years · all colours', minAge: 3, maxAge: 6, from: '', to: '' },
  { time: '10:15', label: '7–13 years · Red – Green', minAge: 7, maxAge: 13, from: 'Red', to: 'Green' },
  { time: '11:15', label: '7+ · Blue – Brown tag / Junior black', minAge: 7, maxAge: 99, from: 'Blue', to: 'Black' },
]
// 💬 confirmation message -- {parent} {child} {name} {date} {time} {venue} {grade} {price}
export const DEFAULT_MSG = "Hi {parent}, {child}'s grading is confirmed for {date} at {time} at {venue}. They're grading for {grade}. The grading fee is £{price} -- please pay before the day if you haven't already. Please arrive 15 minutes early in full kit. Any questions, just reply. Thanks, KR Centre"
const bandOf = gf => /black|\bdan\b/i.test(gf || '') ? 'black' : /brown/i.test(gf || '') ? 'brown' : 'standard'
const ukPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '44' + d.slice(1); return d.length >= 10 ? d : '' }
export function pickSlot(r, slots) {
  const age = Number(r.age), g = rank(r.grading_for)
  const fits = s => (s.minAge == null || age >= s.minAge) && (s.maxAge == null || age <= s.maxAge)
    && (!s.from || g >= rank(s.from)) && (!s.to || g <= rank(s.to))
  return slots.find(fits)?.time || slots.find(s => (!s.from || g >= rank(s.from)) && (!s.to || g <= rank(s.to)))?.time || null
}

export default function GradingSlots({ rows, onSaved, onPrintExaminers }) {
  const [slots, setSlots] = useState(DEFAULT_SLOTS), [edit, setEdit] = useState(false), [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(DEFAULT_MSG), [editMsg, setEditMsg] = useState(false), [venue, setVenue] = useState('KR Centre'), [prices, setPrices] = useState({})
  const [sent, setSent] = useState({})   // id -> true once WhatsApp / Text was opened for them (this visit + saved)
  useEffect(() => {
    supabase.from('settings').select('key, value').in('key', ['grading_slots', 'grading_slot_message', 'club_name']).then(({ data }) => {
      (data || []).forEach(r => {
        if (r.key === 'grading_slots' && Array.isArray(r.value) && r.value.length) setSlots(r.value)
        if (r.key === 'grading_slot_message' && r.value) setMsg(String(r.value).replace(/^"|"$/g, ''))
        if (r.key === 'club_name' && r.value) setVenue(String(r.value).replace(/^"|"$/g, ''))
      })
    })
    supabase.from('fee_items').select('band, price').eq('kind', 'grading').then(({ data }) => setPrices(Object.fromEntries((data || []).map(x => [x.band, Number(x.price)]))))
  }, [])
  const phoneOf = r => r.students?.guardian_phone || r.students?.members?.phone || ''
  const textFor = (r, time) => {
    const child = (r.students?.members?.first_name || String(r.name || '').split(' ')[0] || '').trim()
    const parent = String(r.students?.guardian_name || '').trim().split(' ')[0] || 'there'
    const date = r.grading_date ? new Date(r.grading_date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : 'the grading day'
    const price = prices[bandOf(r.grading_for)]
    return msg.replace(/\{parent\}/g, parent).replace(/\{child\}/g, child).replace(/\{name\}/g, r.name || child).replace(/\{date\}/g, date)
      .replace(/\{time\}/g, time).replace(/\{venue\}/g, venue).replace(/\{grade\}/g, r.grading_for || '').replace(/\{price\}/g, price ? price.toFixed(2) : '--')
  }
  async function markSent(r) {
    setSent(x => ({ ...x, [r.id]: true }))
    await supabase.from('grading_expressions').update({ slot_messaged_at: new Date().toISOString() }).eq('id', r.id)
  }
  function sendWa(r, time) {
    const ph = ukPhone(phoneOf(r))
    window.open(ph ? `https://wa.me/${ph}?text=${encodeURIComponent(textFor(r, time))}` : `https://wa.me/?text=${encodeURIComponent(textFor(r, time))}`, '_blank')
    markSent(r)
  }
  function sendSms(r, time) {
    const ph = String(phoneOf(r)).replace(/[^\d+]/g, '')
    window.location.href = `sms:${ph}?&body=${encodeURIComponent(textFor(r, time))}`
    markSent(r)
  }
  async function saveMsg() {
    const { error } = await supabase.from('settings').upsert({ key: 'grading_slot_message', value: msg }, { onConflict: 'key' })
    if (error) return alert(error.message)
    setEditMsg(false)
  }
  const byTime = useMemo(() => {
    const m = Object.fromEntries(slots.map(s => [s.time, []])); m.none = []
    rows.forEach(r => { const t = r.time_slot && m[r.time_slot] ? r.time_slot : 'none'; m[t].push(r) })
    return m
  }, [rows, slots])

  async function setSlot(ids, time) {
    setBusy(true)
    const { error } = await supabase.from('grading_expressions').update({ time_slot: time }).in('id', ids)
    setBusy(false)
    if (error) return alert('Could not save: ' + error.message + (/time_slot/.test(error.message) ? ' (run supabase_grading_slots.sql)' : ''))
    onSaved(ids, time)   // shows straight away
  }
  async function autoAllocate(all) {
    const todo = rows.filter(r => all || !r.time_slot || !slots.some(s => s.time === r.time_slot))
    if (!todo.length) return alert('Everyone already has a time slot.')
    if (all && !confirm(`Re-allocate all ${todo.length} students by age and grade? Any moves you've made will be redone.`)) return
    const groups = {}
    todo.forEach(r => { const t = pickSlot(r, slots); if (t) (groups[t] ||= []).push(r.id) })
    for (const [t, ids] of Object.entries(groups)) await setSlot(ids, t)
  }
  async function saveSlots() {
    const clean = slots.filter(s => s.time).map(s => ({ ...s, minAge: s.minAge === '' ? null : Number(s.minAge), maxAge: s.maxAge === '' ? null : Number(s.maxAge) }))
    const { error } = await supabase.from('settings').upsert({ key: 'grading_slots', value: clean }, { onConflict: 'key' })
    if (error) return alert(error.message)
    setSlots(clean); setEdit(false)
  }
  function printList() {
    const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    const html = slots.map(s => `<h2>${esc(s.time)} · ${esc(s.label)} <small>(${byTime[s.time].length})</small></h2><table><tr><th>#</th><th>Name</th><th>Age</th><th>Current</th><th>Grading for</th></tr>${byTime[s.time].map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.age ?? ''}</td><td>${esc(r.current_belt || '')}</td><td>${esc(r.grading_for)}</td></tr>`).join('')}</table>`).join('')
    const w = window.open('', '_blank'); if (!w) return alert('Please allow pop-ups to print.')
    w.document.write(`<html><head><title>Grading time slots</title><style>body{font-family:Arial,sans-serif;padding:20px}h2{font-size:15px;margin:18px 0 6px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999;padding:4px 6px;font-size:12px;text-align:left}th{background:#eee}</style></head><body><h1 style="font-size:18px">Grading time slots</h1>${html}</body></html>`)
    w.document.close(); setTimeout(() => w.print(), 300)
  }
  const cols = [...slots.map(s => ({ key: s.time, title: `${s.time}`, sub: s.label })), ...(byTime.none.length ? [{ key: 'none', title: 'No slot yet', sub: "doesn't fit a slot -- move them" }] : [])]
  return (
    <div className="card" style={{ padding: 14, marginBottom: 14 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <b style={{ fontSize: 15, flex: 1 }}>🕘 Grading time slots <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--text-secondary)' }}>({rows.length} students shown)</span></b>
        <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => autoAllocate(false)}>⚡ Allocate unplaced</button>
        <button className="btn btn-sm" disabled={busy} onClick={() => autoAllocate(true)}>↻ Re-allocate all</button>
        <button className="btn btn-sm" onClick={printList}>🖨️ Print slot lists</button>
        <button className="btn btn-sm" onClick={() => setEdit(v => !v)}>⚙️ Slots</button>
        <button className="btn btn-sm" onClick={() => setEditMsg(v => !v)}>💬 Message</button>
      </div>
      {editMsg && (
        <div style={{ border: '1px dashed var(--border-strong)', borderRadius: 8, padding: 10, marginBottom: 10, fontSize: 12 }}>
          <b>Confirmation message</b> <span style={{ color: 'var(--text-tertiary)' }}>-- fills in: {'{parent} {child} {date} {time} {venue} {grade} {price}'}</span>
          <textarea rows={4} value={msg} onChange={e => setMsg(e.target.value)} style={{ width: '100%', margin: '6px 0', resize: 'vertical' }} />
          {rows[0] && <div style={{ fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: 8, borderRadius: 6, marginBottom: 6 }}>Preview: {textFor(rows[0], rows[0].time_slot || slots[0]?.time || '')}</div>}
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-primary" onClick={saveMsg}>Save message</button>
            <button className="btn btn-sm" onClick={() => setMsg(DEFAULT_MSG)}>Reset to standard</button>
          </div>
          {!Object.keys(prices).length && <div style={{ color: '#EF9F27', marginTop: 6 }}>Set the grading prices in Sell → Gradings, courses & Level Up → ⚙️ Prices so {'{price}'} fills in.</div>}
        </div>
      )}
      {edit && (
        <div style={{ border: '1px dashed var(--border-strong)', borderRadius: 8, padding: 10, marginBottom: 10, fontSize: 12 }}>
          {slots.map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
              <input type="time" value={s.time} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, time: e.target.value } : y))} />
              <input value={s.label} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, label: e.target.value } : y))} placeholder="Label" style={{ flex: '1 1 160px' }} />
              ages <input type="number" value={s.minAge ?? ''} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, minAge: e.target.value } : y))} style={{ width: 50 }} />–<input type="number" value={s.maxAge ?? ''} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, maxAge: e.target.value } : y))} style={{ width: 50 }} />
              grades <select value={s.from || ''} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, from: e.target.value } : y))}><option value="">any</option>{COLOURS.slice(1).map(c => <option key={c} value={c[0].toUpperCase() + c.slice(1)}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select>
              to <select value={s.to || ''} onChange={e => setSlots(x => x.map((y, j) => j === i ? { ...y, to: e.target.value } : y))}><option value="">any</option>{COLOURS.slice(1).map(c => <option key={c} value={c[0].toUpperCase() + c.slice(1)}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select>
              <button className="btn btn-sm" onClick={() => setSlots(x => x.filter((_, j) => j !== i))}>🗑️</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={() => setSlots(x => [...x, { time: '', label: '', minAge: '', maxAge: '', from: '', to: '' }])}>+ Add slot</button>
            <button className="btn btn-sm btn-primary" onClick={saveSlots}>Save slots</button>
          </div>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))`, gap: 10 }}>
        {cols.map(c => (
          <div key={c.key} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, background: c.key === 'none' ? '#EF9F2712' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 2 }}>
              <b style={{ fontSize: 16, flex: 1 }}>{c.title}</b><span style={{ fontSize: 13, fontWeight: 700 }}>{byTime[c.key].length}</span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>{c.sub}</div>
            {c.key !== 'none' && byTime[c.key].length > 0 && <button className="btn btn-sm" style={{ fontSize: 11, marginBottom: 6 }} onClick={() => onPrintExaminers(byTime[c.key], `${c.title} · ${c.sub}`)}>🖨️ Examiners form for {c.title}</button>}
            {c.key !== 'none' && byTime[c.key].length > 0 && <div style={{ fontSize: 10, color: 'var(--text-tertiary)', marginBottom: 4 }}>💬 WhatsApp · ✉️ Text -- green once sent ({byTime[c.key].filter(r => sent[r.id] || r.slot_messaged_at).length}/{byTime[c.key].length})</div>}
            {byTime[c.key].map(r => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '4px 0', borderTop: '1px solid var(--border)' }}>
                <span style={{ flex: 1, minWidth: 0 }}><b>{r.name}</b> <span style={{ color: 'var(--text-tertiary)' }}>{r.age ?? ''} · {r.current_belt || '—'} → {r.grading_for}</span></span>
                {c.key !== 'none' && <>
                  <button type="button" title={phoneOf(r) ? `WhatsApp ${phoneOf(r)}` : 'No number on file -- WhatsApp will ask who to send to'} onClick={() => sendWa(r, c.key)}
                    style={{ fontSize: 13, padding: '1px 5px', borderRadius: 6, border: '1px solid #25D36688', background: (sent[r.id] || r.slot_messaged_at) ? '#25D36633' : 'transparent', cursor: 'pointer' }}>💬</button>
                  <button type="button" title={phoneOf(r) ? `Text ${phoneOf(r)}` : 'No number on file'} onClick={() => sendSms(r, c.key)}
                    style={{ fontSize: 13, padding: '1px 5px', borderRadius: 6, border: '1px solid var(--border)', background: (sent[r.id] || r.slot_messaged_at) ? '#25D36622' : 'transparent', cursor: 'pointer' }}>✉️</button>
                </>}
                <select value={c.key === 'none' ? '' : c.key} disabled={busy} onChange={e => setSlot([r.id], e.target.value || null)} style={{ fontSize: 11, maxWidth: 82 }} title="Move to another slot">
                  {c.key === 'none' && <option value="">Move…</option>}
                  {slots.map(s => <option key={s.time} value={s.time}>{s.time}</option>)}
                </select>
              </div>
            ))}
            {!byTime[c.key].length && <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>No one yet</div>}
          </div>
        ))}
      </div>
    </div>
  )
}
