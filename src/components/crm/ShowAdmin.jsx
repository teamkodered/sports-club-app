import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import ShowFeedbackAdmin from './ShowFeedbackAdmin.jsx'
import { SHOW_QUESTIONS, SPONSOR_OPTS, RAFFLE_OPTS, ageOn, gradeOf, gradeRank, venueOf, money, showDate, isOpen } from '../../lib/shows.js'

// 🎭 Shows (CRM, admins): set a show up -> open sign-ups (it shows on Home in the athlete + parent apps) ->
// replies: totals, one pill for the list (bouts, pad demos, leaders, tickets…), order by age / grade / name /
// venue, group by venue / grade / age, Mark paid by hand, Print and Export of exactly what's showing.
const SCOLS = 'id, is_kr, in_comp, is_leader, discipline, pka_belt, krba_level, class_schedule, class_time, members(first_name, last_name, date_of_birth, phone, status)'
const NEW = { name: 'End of Year Show', event_date: '', doors: '3pm', venue: '', info: '', price_standard: 15, price_table: 20, closes_on: '',
  questions: { bout: true, pads: true, leader: true, photographer: true, sponsor: true, raffle: true }, status: 'draft' }
const LISTS = [
  ['all', 'All replies', r => true], ['bout', 'Bouts', r => r.bout], ['pads', 'Pad demos', r => r.pads], ['leader', 'Leaders', r => r.leader],
  ['tickets', 'Tickets', r => r.standard_qty + r.table_qty > 0], ['photographer', 'Photographer', r => r.photographer],
  ['sponsor', 'Sponsors', r => r.sponsor && r.sponsor !== 'no'], ['raffle', 'Raffle prizes', r => r.raffle && r.raffle !== 'no'],
  ['unpaid', 'Not paid', r => !r.paid && r.standard_qty + r.table_qty > 0], ['none', 'Not replied', null],
]
const ORDERS = [['age', 'Age'], ['grade', 'Grade'], ['name', 'Name'], ['venue', 'Venue']]
const GROUPS = [['', 'No groups'], ['venue', 'By venue'], ['grade', 'By grade'], ['age', 'By age']]
const pill = on => ({ minHeight: 40, padding: '0 14px', borderRadius: 20, border: `1px solid ${on ? '#FF5A57' : 'var(--border-strong, #3A434C)'}`, background: on ? '#FF5A5722' : 'transparent', color: 'var(--text)', fontWeight: on ? 700 : 600, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'var(--font-sans)' })
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

export default function ShowAdmin() {
  const { isAdmin } = useAuth()
  const [events, setEvents] = useState(null)
  const [evId, setEvId] = useState(null)
  const [draft, setDraft] = useState(null)        // set-up form
  const [rows, setRows] = useState(null)          // signups + student
  const [everyone, setEveryone] = useState([])    // active students (for Not replied)
  const [list, setList] = useState('all')
  const [order, setOrder] = useState(() => { try { return localStorage.getItem('kc_show_order') || 'age' } catch { return 'age' } })
  const [group, setGroup] = useState(() => { try { return localStorage.getItem('kc_show_group') || '' } catch { return '' } })
  const [err, setErr] = useState('')
  useEffect(() => { try { localStorage.setItem('kc_show_order', order); localStorage.setItem('kc_show_group', group) } catch { /* */ } }, [order, group])

  async function loadEvents(pick) {
    const { data, error } = await supabase.from('show_events').select('*').order('created_at', { ascending: false })
    if (error) { setErr(/show_events/.test(error.message) ? 'Run supabase_shows.sql first (Supabase → SQL Editor).' : error.message); setEvents([]); return }
    setEvents(data || [])
    const id = pick || evId || data?.[0]?.id || null
    setEvId(id)
    if (!data?.length) setDraft({ ...NEW })
  }
  useEffect(() => { loadEvents() }, [])
  const ev = (events || []).find(e => e.id === evId)

  async function loadRows() {
    if (!evId) { setRows(null); return }
    setRows(null)
    const [{ data: su }, { data: st }] = await Promise.all([
      supabase.from('show_signups').select(`*, students(${SCOLS})`).eq('event_id', evId),
      fetchAll(() => supabase.from('students').select(SCOLS).order('id')),
    ])
    setRows((su || []).filter(r => r.students))
    setEveryone((st || []).filter(s => s.members?.status === 'active'))
  }
  useEffect(() => { loadRows() }, [evId])

  async function saveDraft() {
    const d = draft
    if (!d.name?.trim()) { alert('Give the show a name'); return }
    const row = { name: d.name.trim(), event_date: d.event_date || null, doors: d.doors || null, venue: d.venue || null, info: d.info || null,
      price_standard: Number(d.price_standard) || 0, price_table: Number(d.price_table) || 0, closes_on: d.closes_on || null, questions: d.questions, status: d.status || 'draft' }
    const q = d.id ? supabase.from('show_events').update(row).eq('id', d.id) : supabase.from('show_events').insert(row)
    const { data, error } = await q.select()
    if (error || !data?.length) { alert("Couldn't save: " + (error?.message || 'not saved')); return }
    setDraft(null); loadEvents(data[0].id)
  }
  async function setStatus(status) {
    if (status === 'open' && !window.confirm(`Open sign-ups for ${ev.name}? It shows on Home in the athlete and parent apps straight away.`)) return
    const { error } = await supabase.from('show_events').update({ status }).eq('id', ev.id)
    if (error) { alert(error.message); return }
    setEvents(list => list.map(e => e.id === ev.id ? { ...e, status } : e))
  }
  async function togglePaid(r) {
    const { data, error } = await supabase.from('show_signups').update({ paid: !r.paid }).eq('id', r.id).select('paid, paid_at')
    if (error || !data?.length) { alert("Couldn't save: " + (error?.message || 'not saved')); return }
    setRows(rs => rs.map(x => x.id === r.id ? { ...x, ...data[0] } : x))
  }

  // ---- the list on screen (and printed / exported) ----
  const people = useMemo(() => {
    if (!rows || !ev) return []
    const on = ev.event_date || new Date().toISOString().slice(0, 10)
    const base = list === 'none'
      ? everyone.filter(s => !rows.some(r => r.student_id === s.id)).map(s => ({ id: 'n' + s.id, students: s, none: true }))
      : rows.filter(LISTS.find(l => l[0] === list)[2])
    return base.map(r => {
      const s = r.students
      return { ...r, name: `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim(), age: ageOn(s.members?.date_of_birth, on + 'T12:00:00'),
        grade: gradeOf(s), gRank: gradeRank(s), venue: venueOf(s), qty: (r.standard_qty || 0) + (r.table_qty || 0),
        cost: (r.standard_qty || 0) * Number(ev.price_standard) + (r.table_qty || 0) * Number(ev.price_table) }
    }).sort((a, b) => {
      const by = { age: (a.age ?? 99) - (b.age ?? 99), grade: a.gRank - b.gRank || String(a.grade).localeCompare(String(b.grade)), venue: a.venue.localeCompare(b.venue), name: 0 }[order]
      return by || a.name.localeCompare(b.name)
    })
  }, [rows, everyone, ev, list, order])
  const groups = useMemo(() => {
    if (!group) return [['', people]]
    const keyOf = p => group === 'venue' ? p.venue : group === 'grade' ? p.grade : p.age == null ? 'Age not known' : `Age ${p.age}`
    const m = new Map(); people.forEach(p => { const k = keyOf(p); (m.get(k) || m.set(k, []).get(k)).push(p) })
    const rank = { grade: k => people.find(p => p.grade === k)?.gRank ?? 99, age: k => Number(k.replace(/\D/g, '')) || 999, venue: k => ['KR Centre', 'Derby Moore', 'Moorways'].indexOf(k) }[group]
    return [...m.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))
  }, [people, group])

  const chips = r => r.none ? [] : [
    r.bout && ['Bout', '#FF5A57'], r.pads && ['Pad demo', '#378ADD'], r.leader && ['Leader', '#F5B841'], r.photographer && ['Photographer', '#0EA5A4'],
    r.sponsor && r.sponsor !== 'no' && [r.sponsor === 'business' ? 'Sponsor (business)' : 'Sponsor interest', '#EC4899'],
    r.raffle && r.raffle !== 'no' && [r.raffle === 'business' ? 'Raffle (business)' : 'Raffle prize', '#A855F7'],
  ].filter(Boolean)
  const listName = LISTS.find(l => l[0] === list)[1]

  function printList() {
    const w = window.open('', '_blank')
    if (!w) { alert('Allow pop-ups to print'); return }
    const showTix = list !== 'none'
    const body = groups.map(([g, ps]) => `${g ? `<h2>${esc(g)} <small>(${ps.length})</small></h2>` : ''}
      <table><thead><tr><th>#</th><th>Name</th><th>Age</th><th>Grade</th><th>Venue</th>${showTix ? '<th>Taking part</th><th>Tickets</th><th>Paid</th>' : '<th>Phone</th>'}<th>✓</th></tr></thead><tbody>
      ${ps.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${p.age ?? ''}</td><td>${esc(p.grade)}</td><td>${esc(p.venue)}</td>
        ${showTix ? `<td>${esc(chips(p).map(c => c[0]).join(', '))}</td><td>${p.qty ? `${p.standard_qty} std + ${p.table_qty} table · ${money(p.cost)}` : ''}</td><td>${p.paid ? 'Paid' : ''}</td>` : `<td>${esc(p.students.members?.phone || '')}</td>`}<td class="tick"></td></tr>`).join('')}
      </tbody></table>`).join('')
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(ev.name)} -- ${esc(listName)}</title><style>
      body{font-family:Arial,sans-serif;margin:16mm 12mm;color:#111}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 12px;color:#555;font-size:12px}
      h2{font-size:15px;margin:16px 0 6px;page-break-after:avoid}h2 small{color:#777;font-weight:normal}
      table{width:100%;border-collapse:collapse;font-size:12px;page-break-inside:auto}th,td{border:1px solid #bbb;padding:5px 6px;text-align:left;vertical-align:top}
      th{background:#eee}tr{page-break-inside:avoid}td.tick{width:24px}@page{size:A4;margin:10mm}</style></head><body>
      <h1>${esc(ev.name)} -- ${esc(listName)}</h1><p>${esc([showDate(ev.event_date), ev.venue].filter(Boolean).join(' · '))} · ${people.length} ${people.length === 1 ? 'person' : 'people'} · ordered by ${esc(ORDERS.find(o => o[0] === order)[1].toLowerCase())}${group ? ' · ' + esc(GROUPS.find(g => g[0] === group)[1].toLowerCase()) : ''}</p>
      ${body}<script>window.onload=()=>{window.print()}</script></body></html>`)
    w.document.close()
  }
  function exportCsv() {
    const cols = ['Group', 'Name', 'Age', 'Grade', 'Venue', 'Bout', 'Pad demo', 'Leader', 'Standard', 'Table', 'Cost', 'Paid', 'Photographer', 'Sponsor', 'Raffle', 'Phone']
    const yn = v => v == null ? '' : v ? 'Yes' : 'No'
    const lines = groups.flatMap(([g, ps]) => ps.map(p => [g, p.name, p.age ?? '', p.grade, p.venue, yn(p.bout), yn(p.pads), yn(p.leader), p.standard_qty ?? '', p.table_qty ?? '',
      p.none ? '' : p.cost, p.none ? '' : p.paid ? 'Yes' : 'No', yn(p.photographer),
      (SPONSOR_OPTS.find(o => o[0] === p.sponsor) || [])[1] || '', (RAFFLE_OPTS.find(o => o[0] === p.raffle) || [])[1] || '', p.contact_phone || p.students.members?.phone || '']))
    const csv = [cols, ...lines].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = `${(ev.name || 'show').replace(/[^\w]+/g, '_')}_${list}.csv`; a.click()
  }

  if (events === null) return <div className="card"><p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</p></div>
  if (err) return <div className="card"><p style={{ fontSize: 14 }}>{err}</p></div>

  // ---- set-up form ----
  if (draft) {
    const d = draft, setD = (k, v) => setDraft(x => ({ ...x, [k]: v }))
    const F = (k, label, type = 'text', ph = '') => (
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>{label}
        <input type={type} value={d[k] ?? ''} placeholder={ph} onChange={e => setD(k, e.target.value)} style={{ minHeight: 42, fontSize: 15 }} /></label>
    )
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 560 }}>
        <h3 style={{ margin: 0 }}>{d.id ? 'Edit show' : 'Set up a show'}</h3>
        {F('name', 'NAME', 'text', 'End of Year Show 2027')}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{F('event_date', 'DATE', 'date')}{F('doors', 'DOORS OPEN', 'text', '3pm')}</div>
        {F('venue', 'VENUE', 'text', 'Arleston Hall, Sinfin')}
        {F('info', 'ANYTHING ELSE (shown under the details)', 'text', 'Chip cob included in the ticket price')}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{F('price_standard', 'STANDARD SEAT £', 'number')}{F('price_table', 'TABLE SEAT £', 'number')}</div>
        {F('closes_on', 'SIGN-UPS CLOSE (last day)', 'date')}
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>QUESTIONS</div>
        {SHOW_QUESTIONS.map(([k, l, who]) => (
          <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, fontSize: 14 }}>
            <input type="checkbox" checked={!!d.questions?.[k]} onChange={e => setD('questions', { ...d.questions, [k]: e.target.checked })} style={{ width: 20, height: 20 }} />
            <span style={{ flex: 1 }}>{l}</span><span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{who}</span></label>
        ))}
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Always asked: tickets (standard / table) and the contact number. Name, age and where they train come from the app.</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" onClick={saveDraft}>Save</button>
          {(events || []).length > 0 && <button className="btn" onClick={() => setDraft(null)}>Cancel</button>}
        </div>
      </div>
    )
  }

  const replies = rows || []
  const tot = { bout: replies.filter(r => r.bout).length, pads: replies.filter(r => r.pads).length, leader: replies.filter(r => r.leader).length,
    std: replies.reduce((n, r) => n + (r.standard_qty || 0), 0), tab: replies.reduce((n, r) => n + (r.table_qty || 0), 0) }
  const expected = tot.std * Number(ev?.price_standard || 0) + tot.tab * Number(ev?.price_table || 0)
  const paidSum = replies.filter(r => r.paid).reduce((n, r) => n + (r.standard_qty || 0) * Number(ev.price_standard) + (r.table_qty || 0) * Number(ev.price_table), 0)
  const stat = (n, l, c) => <div className="card" style={{ margin: 0, padding: '10px 6px', textAlign: 'center' }}><div style={{ fontSize: 22, fontWeight: 800, color: c }}>{n}</div><div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{l}</div></div>
  const cyc = (arr, cur, set) => { const i = arr.findIndex(x => x[0] === cur); set(arr[(i + 1) % arr.length][0]) }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* which show + set-up */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(events || []).length > 1 && (
          <select value={evId || ''} onChange={e => setEvId(e.target.value)} aria-label="Show" style={{ minHeight: 40 }}>
            {events.map(e => <option key={e.id} value={e.id}>{e.name}{e.event_date ? ` · ${showDate(e.event_date)}` : ''}</option>)}
          </select>
        )}
        {isAdmin && <button className="btn btn-sm" onClick={() => setDraft({ ...NEW })}>+ New show</button>}
      </div>
      {ev && (
        <div className="card" style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>🎭 {ev.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{[showDate(ev.event_date), ev.doors && `Doors ${ev.doors}`, ev.venue, `Standard ${money(ev.price_standard)} · Table ${money(ev.price_table)}`, ev.closes_on && `Closes ${showDate(ev.closes_on)}`].filter(Boolean).join(' · ')}</div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2, color: isOpen(ev) ? '#1D9E75' : ev.status === 'draft' ? '#EF9F27' : 'var(--text-tertiary)' }}>
              {isOpen(ev) ? '● Sign-ups open -- showing in the apps' : ev.status === 'draft' ? '● Not sent out yet' : '● Sign-ups closed'}</div>
          </div>
          {isAdmin && <>
            <button className="btn btn-sm" onClick={() => setDraft({ ...NEW, ...ev, questions: { ...NEW.questions, ...(ev.questions || {}) } })}>Edit</button>
            {ev.status !== 'open' ? <button className="btn btn-sm btn-primary" onClick={() => setStatus('open')}>Open sign-ups</button>
              : <button className="btn btn-sm" onClick={() => setStatus('closed')}>Close sign-ups</button>}
          </>}
        </div>
      )}

      {ev && <ShowFeedbackAdmin ev={ev} canEdit={isAdmin} onChanged={patch => setEvents(list => list.map(e => e.id === ev.id ? { ...e, ...patch } : e))} />}

      {ev && (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: 8 }}>
          {stat(replies.length, 'replies', 'var(--text)')}{stat(tot.bout, 'want a bout', '#FF5A57')}{stat(tot.pads, 'pad demos', '#378ADD')}
          {stat(tot.leader, 'leaders', '#F5B841')}{stat(tot.std + tot.tab, 'tickets', '#1D9E75')}{stat(money(expected), 'expected', '#1D9E75')}
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{tot.std} standard · {tot.tab} table · {money(paidSum)} paid so far · {replies.filter(r => (r.standard_qty || 0) + (r.table_qty || 0) >= 5).length} asked for 5+ seats</div>

        {/* one pill each: the list · order · groups (press for the next) */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" style={{ ...pill(true), minWidth: 170 }} onClick={() => cyc(LISTS, list, setList)} title="Press for the next list">
            {listName} · {list === 'none' ? everyone.filter(s => !replies.some(r => r.student_id === s.id)).length : people.length} ↻</button>
          <button type="button" style={pill(false)} onClick={() => cyc(ORDERS, order, setOrder)} title="Press to change the order">Order: {ORDERS.find(o => o[0] === order)[1]} ↻</button>
          <button type="button" style={pill(!!group)} onClick={() => cyc(GROUPS, group, setGroup)} title="Press to change the groups">{GROUPS.find(g => g[0] === group)[1]} ↻</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <button className="btn btn-sm" onClick={printList} disabled={!people.length}>🖨 Print</button>
            <button className="btn btn-sm" onClick={exportCsv} disabled={!people.length}>⬇️ Export</button>
          </span>
        </div>

        {rows === null ? <div className="card"><p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading replies…</p></div>
          : !people.length ? <div className="card"><p style={{ fontSize: 14 }}>{list === 'none' ? 'Everyone has replied.' : 'Nobody in this list yet.'}</p></div>
          : groups.map(([g, ps]) => (
            <div key={g || 'all'} className="card" style={{ margin: 0, padding: '6px 14px' }}>
              {g && <div style={{ fontSize: 13, fontWeight: 800, padding: '8px 0 4px' }}>{g} <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }}>· {ps.length}</span></div>}
              {ps.map(p => (
                <div key={p.id} style={{ borderTop: '1px solid var(--border)', padding: '9px 0', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>{p.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{[p.venue, p.age != null && `${p.age}`, p.grade].filter(Boolean).join(' · ')}
                      {!p.none && p.qty > 0 && ` · ${p.standard_qty} std + ${p.table_qty} table · ${money(p.cost)}`}{!p.none && p.qty >= 5 && ' · 5+ -- contact'}</div>
                    {chips(p).length > 0 && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>{chips(p).map(([t, c]) => <span key={t} style={{ fontSize: 11, fontWeight: 700, color: c, border: `1px solid ${c}66`, borderRadius: 8, padding: '1px 7px' }}>{t}</span>)}</div>}
                    {p.contact_phone && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>📞 {p.contact_phone}</div>}
                  </div>
                  {!p.none && p.qty > 0 && (isAdmin
                    ? <button type="button" className="btn btn-sm" onClick={() => togglePaid(p)} style={p.paid ? { color: '#1D9E75', borderColor: '#1D9E7588', fontWeight: 700 } : undefined}>{p.paid ? '✓ Paid' : 'Mark paid'}</button>
                    : p.paid && <span style={{ fontSize: 12, fontWeight: 700, color: '#1D9E75' }}>✓ Paid</span>)}
                </div>
              ))}
            </div>
          ))}
      </>)}
    </div>
  )
}
