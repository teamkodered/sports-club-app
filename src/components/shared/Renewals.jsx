import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 🔁 Renewals -- licences, membership, medical. Dates + reminders + payment received (no forms yet).
// Types and their rules live in renewal_types (KRBA membership + medical on; PKA licence and Kode Red
// tournament licence set up, switched on in Settings when ready). Admins: CRM tile + Renewals list.
// Athletes and parents: a read-only 📄 Docs list.
const iso = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const today = () => iso(new Date())
const fmt = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const daysTo = d => Math.round((new Date(d + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5)
const plusYear = d => { const x = new Date(d + 'T12:00:00'); x.setFullYear(x.getFullYear() + 1); return iso(x) }
const waNum = p => { const d = String(p || '').replace(/[^0-9]/g, ''); return d.startsWith('0') ? '44' + d.slice(1) : d }
const C = { ok: '#1D9E75', due: '#EF9F27', expired: '#E24B4A', none: '#8A949E', early: '#378ADD' }

// status of one row: expired / due (within the reminder days) / ok / none (no date yet) / early (paid early, admin to check)
export function statusOf(row, type) {
  if (!row?.due_date) return { k: 'none', label: 'Date to confirm' }
  const n = daysTo(row.due_date)
  if (row.early) return { k: 'early', label: 'Paid early', n }
  if (n < 0) return { k: 'expired', label: `Expired ${-n} day${n === -1 ? '' : 's'} ago`, n }
  if (n <= (type?.remind_days ?? 30)) return { k: 'due', label: n === 0 ? 'Due today' : `Due in ${n} day${n === 1 ? '' : 's'}`, n }
  return { k: 'ok', label: 'Valid', n }
}
const badge = (k, t) => <span style={{ fontSize: 11, fontWeight: 700, color: C[k], border: `1px solid ${C[k]}88`, background: `${C[k]}18`, borderRadius: 10, padding: '2px 8px', whiteSpace: 'nowrap' }}>{t}</span>

// CRM tile count (admins): due + expired + paid-early waiting for a check
export function useRenewalCount(enabled) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let off = false
    const load = async () => {
      const [{ data: types }, { data: rows }] = await Promise.all([
        supabase.from('renewal_types').select('key, remind_days, active').eq('active', true),
        supabase.from('student_renewals').select('type_key, due_date, early, students(members(status))'),
      ])
      if (off || !types) return
      const T = Object.fromEntries(types.map(t => [t.key, t]))
      setN((rows || []).filter(r => T[r.type_key] && r.students?.members?.status === 'active' && ['due', 'expired', 'early'].includes(statusOf(r, T[r.type_key]).k)).length)
    }
    load()
    window.addEventListener('kc-renewals-changed', load)
    return () => { off = true; window.removeEventListener('kc-renewals-changed', load) }
  }, [enabled])
  return n
}

// ---------- CRM › Renewals (admin) ----------
export function RenewalsPanel() {
  const [types, setTypes] = useState(null)
  const [rows, setRows] = useState([])
  const [err, setErr] = useState('')
  const [typeF, setTypeF] = useState('all')
  const [view, setView] = useState('action')    // action = due / expired / paid early / no date; all
  const [pay, setPay] = useState(null)          // { row, early } payment sheet
  const [q, setQ] = useState('')
  async function load() {
    const { error: seedErr } = await supabase.rpc('kc_renewals_seed')
    if (seedErr && /kc_renewals_seed|renewal/.test(seedErr.message)) { setErr('Run supabase_renewals.sql first (Supabase → SQL Editor).'); setTypes([]); return }
    const [{ data: t }, { data: r, error }] = await Promise.all([
      supabase.from('renewal_types').select('*').order('sort'),
      supabase.from('student_renewals').select('*, students(id, discipline, guardian_name, members(first_name, last_name, phone, status, joined_date))'),
    ])
    if (error) { setErr(error.message); setTypes([]); return }
    setTypes(t || []); setRows((r || []).filter(x => x.students?.members?.status === 'active'))
  }
  useEffect(() => { load() }, [])
  if (err) return <div className="card"><p style={{ margin: 0 }}>{err}</p></div>
  if (!types) return <div className="card"><p style={{ margin: 0 }}>Loading…</p></div>
  const T = Object.fromEntries(types.map(t => [t.key, t]))
  const active = types.filter(t => t.active)
  const changed = () => { window.dispatchEvent(new Event('kc-renewals-changed')); load() }
  const upd = async (row, patch) => {
    const { error } = await supabase.from('student_renewals').update({ ...patch, updated_at: new Date().toISOString() }).eq('student_id', row.student_id).eq('type_key', row.type_key)
    if (error) alert(error.message); else changed()
  }
  const nameOf = r => `${r.students?.members?.first_name || ''} ${r.students?.members?.last_name || ''}`.trim()
  const list = rows.filter(r => T[r.type_key]?.active)
    .filter(r => typeF === 'all' || r.type_key === typeF)
    .filter(r => !q.trim() || nameOf(r).toLowerCase().includes(q.trim().toLowerCase()))
    .map(r => ({ ...r, st: statusOf(r, T[r.type_key]) }))
    .filter(r => view === 'all' || ['due', 'expired', 'early', 'none'].includes(r.st.k))
    .sort((a, b) => { const o = { expired: 0, due: 1, early: 2, none: 3, ok: 4 }; return o[a.st.k] - o[b.st.k] || (a.due_date || '9').localeCompare(b.due_date || '9') || nameOf(a).localeCompare(nameOf(b)) })
  const pill = (on, c = '#EF9F27') => ({ minHeight: 38, padding: '0 12px', borderRadius: 19, border: `1px solid ${on ? c : 'var(--border-strong, #3A434C)'}`, background: on ? `${c}26` : 'transparent', color: on ? c : 'var(--text)', fontWeight: 700, fontSize: 12, cursor: 'pointer', fontFamily: 'var(--font-sans)', whiteSpace: 'nowrap' })
  const counts = k => rows.filter(r => T[r.type_key]?.active && (k === 'all' || r.type_key === k) && ['due', 'expired', 'early'].includes(statusOf(r, T[r.type_key]).k)).length
  function chase(r) {
    const s = r.students || {}, m = s.members || {}
    const child = !!s.guardian_name
    const to = child ? (s.guardian_name || '').split(/\s+/)[0] : m.first_name
    const t = T[r.type_key]
    const msg = `Hi ${to || ''} 👋 Just a reminder that ${child ? `${m.first_name}'s` : 'your'} ${t.label} ${r.st.k === 'expired' ? 'ran out on' : 'is due on'} ${fmt(r.due_date)}. Please have a word with us at your next session to renew. Thanks! KR Centre`
    if (!m.phone) return alert('No phone number on record.')
    window.open(`https://wa.me/${waNum(m.phone)}?text=${encodeURIComponent(msg)}`, '_blank')
  }
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><span style={{ fontSize: 20 }}>🔁</span><b style={{ flex: 1, fontSize: 16 }}>Renewals</b></div>
      <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 10 }}>Licences, membership and medicals. Reminders start {active[0]?.remind_days ?? 30} days before (change per type in Settings).</div>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6 }}>
        <button type="button" style={pill(typeF === 'all')} onClick={() => setTypeF('all')}>All · {counts('all')}</button>
        {active.map(t => <button key={t.key} type="button" style={pill(typeF === t.key)} onClick={() => setTypeF(t.key)}>{t.label} · {counts(t.key)}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 6, margin: '6px 0 10px', alignItems: 'center' }}>
        <button type="button" style={pill(view === 'action', '#378ADD')} onClick={() => setView('action')}>To do</button>
        <button type="button" style={pill(view === 'all', '#378ADD')} onClick={() => setView('all')}>Everyone</button>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name" style={{ flex: 1, minWidth: 0, minHeight: 38 }} />
      </div>
      {!active.length && <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No renewal types switched on -- Settings › Renewals.</div>}
      {active.length > 0 && list.length === 0 && <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Nothing due. 🎉</div>}
      {list.map(r => {
        const t = T[r.type_key]
        return (
          <div key={r.student_id + r.type_key} style={{ borderTop: '1px solid var(--border)', padding: '10px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{nameOf(r)}</div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{t.label}{r.due_date ? ` · due ${fmt(r.due_date)}` : ''}{r.last_renewed ? ` · last ${fmt(r.last_renewed)}` : ''}
                  {r.paid_at ? ` · paid ${r.paid_amount != null ? '£' + Number(r.paid_amount).toFixed(2) + ' ' : ''}${r.paid_method ? '(' + r.paid_method + ') ' : ''}${new Date(r.paid_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}</div>
              </div>
              {badge(r.st.k, r.st.label)}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {r.early ? (
                <button type="button" className="btn btn-sm" style={{ minHeight: 36, borderColor: '#1D9E75', color: '#1D9E75', fontWeight: 700 }}
                  onClick={() => upd(r, { early: false, due_date: plusYear(r.due_date), last_renewed: r.last_renewed || today() })}>✓ Check done</button>
              ) : (<>
                <button type="button" className="btn btn-sm" style={{ minHeight: 36, borderColor: '#1D9E75', color: '#1D9E75', fontWeight: 700 }} onClick={() => setPay({ row: r, early: false })}>✓ Paid &amp; renewed</button>
                {r.st.k === 'ok' || r.st.k === 'due' ? <button type="button" className="btn btn-sm" style={{ minHeight: 36 }} title="Paid / collected before it's due" onClick={() => setPay({ row: r, early: true })}>⏩ Paid early</button> : null}
                {r.st.k !== 'ok' && r.st.k !== 'none' && <button type="button" className="btn btn-sm" style={{ minHeight: 36 }} onClick={() => chase(r)}>💬 Chase</button>}
              </>)}
              <label className="btn btn-sm" style={{ minHeight: 36, position: 'relative', cursor: 'pointer' }}>📅 {r.due_date ? 'Change date' : t.rule === 'last_date' ? 'Set last medical' : 'Set due date'}
                <input type="date" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                  onChange={e => { const v = e.target.value; if (!v) return; t.rule === 'last_date' && !r.due_date ? upd(r, { last_renewed: v, due_date: plusYear(v) }) : upd(r, { due_date: v }) }} />
              </label>
            </div>
          </div>
        )
      })}
      {pay && <PaySheet pay={pay} type={T[pay.row.type_key]} name={nameOf(pay.row)} onClose={() => setPay(null)}
        onSave={async ({ amount, method, date }) => {
          const r = pay.row, t = T[r.type_key]
          const base = { paid_at: new Date().toISOString(), paid_amount: amount === '' ? null : Number(amount), paid_method: method || null }
          if (pay.early) await upd(r, { ...base, early: true })
          else {
            const next = t.rule === 'last_date' ? plusYear(date || today()) : plusYear(r.due_date || today())
            await upd(r, { ...base, early: false, last_renewed: t.rule === 'last_date' ? (date || today()) : today(), due_date: next })
          }
          setPay(null)
        }} />}
    </div>
  )
}

function PaySheet({ pay, type, name, onClose, onSave }) {
  const [amount, setAmount] = useState(pay.row.paid_amount ?? '')
  const [method, setMethod] = useState('Cash')
  const [date, setDate] = useState(today())
  const opt = on => ({ flex: 1, minHeight: 40, borderRadius: 10, border: `1px solid ${on ? '#1D9E75' : 'var(--border-strong, #3A434C)'}`, background: on ? '#1D9E7522' : 'transparent', color: 'var(--text)', fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)' })
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onClose}>
      <div className="card" style={{ width: '100%', maxWidth: 440, borderRadius: '16px 16px 0 0', margin: 0, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }} onClick={e => e.stopPropagation()}>
        <b style={{ fontSize: 16 }}>{pay.early ? '⏩ Paid early' : '✓ Paid & renewed'} · {name}</b>
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{type.label}. {pay.early ? `They'll see it as renewed straight away; it stays on your list until you press ✓ Check done.` : type.rule === 'last_date' ? 'Next due 12 months after the medical date.' : `Next due moves on a year (${fmt(plusYear(pay.row.due_date || today()))}).`}</div>
        {type.rule === 'last_date' && !pay.early && <label style={{ fontSize: 13 }}>Medical date <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ marginLeft: 8, minHeight: 36 }} /></label>}
        <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>Payment received £<input type="number" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="amount" style={{ width: 110, minHeight: 36 }} /></label>
        <div style={{ display: 'flex', gap: 6 }}>{['Cash', 'Card', 'Bank', 'Other'].map(m => <button key={m} type="button" style={opt(method === m)} onClick={() => setMethod(m)}>{m}</button>)}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" style={{ flex: 1, justifyContent: 'center', minHeight: 44 }} onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" style={{ flex: 2, justifyContent: 'center', minHeight: 44 }} onClick={() => onSave({ amount, method, date })}>Save</button>
        </div>
      </div>
    </div>
  )
}

// ---------- 📄 Docs (athletes / parents, read-only) ----------
export function DocsList({ studentId, name }) {
  const [d, setD] = useState(null)
  useEffect(() => {
    if (!studentId) return
    Promise.all([
      supabase.from('renewal_types').select('*').eq('active', true).order('sort'),
      supabase.from('student_renewals').select('*').eq('student_id', studentId),
    ]).then(([{ data: t }, { data: r }]) => setD({ types: t || [], rows: r || [] }), () => setD({ types: [], rows: [] }))
  }, [studentId])
  if (!d) return <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div>
  const mine = d.rows.filter(r => d.types.some(t => t.key === r.type_key))
  if (!mine.length) return <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No licences or renewals to show{name ? ` for ${name}` : ''} yet.</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {d.types.filter(t => mine.some(r => r.type_key === t.key)).map(t => {
        const r = mine.find(x => x.type_key === t.key)
        const s = statusOf(r, t)
        const shown = s.k === 'early' ? { k: 'ok', label: '✓ Renewed' } : s.k === 'ok' ? { k: 'ok', label: '✓ Valid' } : s
        return (
          <div key={t.key} style={{ border: `1px solid ${s.k === 'expired' ? '#E24B4A66' : s.k === 'due' ? '#EF9F2766' : 'var(--border)'}`, borderRadius: 12, padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ flex: 1, fontSize: 15 }}>{t.label}</b>{badge(shown.k, shown.label)}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              {r.due_date ? (s.k === 'early' ? `Renewed · next due ${fmt(plusYear(r.due_date))}` : `${s.k === 'expired' ? 'Ran out' : 'Renews'} ${fmt(r.due_date)}`) : 'Date to be confirmed by the club'}
              {r.last_renewed && s.k !== 'early' ? ` · last renewed ${fmt(r.last_renewed)}` : ''}
            </div>
            {(s.k === 'due' || s.k === 'expired') && <div style={{ fontSize: 12, color: s.k === 'expired' ? '#FF8A87' : '#EF9F27', marginTop: 4 }}>Please speak to the club at your next session to renew.</div>}
          </div>
        )
      })}
    </div>
  )
}

// small hook for the athlete / parent app: is anything due or expired? (orange dot on the Docs button)
export function useDocsAlert(studentIds) {
  const [n, setN] = useState(0)
  const key = (studentIds || []).filter(Boolean).join(',')
  useEffect(() => {
    if (!key) return
    Promise.all([
      supabase.from('renewal_types').select('key, remind_days').eq('active', true),
      supabase.from('student_renewals').select('*').in('student_id', key.split(',')),
    ]).then(([{ data: t }, { data: r }]) => {
      const T = Object.fromEntries((t || []).map(x => [x.key, x]))
      setN((r || []).filter(x => T[x.type_key] && ['due', 'expired'].includes(statusOf(x, T[x.type_key]).k)).length)
    }, () => {})
  }, [key])
  return n
}

// ---------- Settings › Renewals (admin) ----------
export function RenewalTypesCard() {
  const [types, setTypes] = useState(null)
  const [msg, setMsg] = useState('')
  const load = () => supabase.from('renewal_types').select('*').order('sort').then(({ data, error }) => setTypes(error ? [] : data || []))
  useEffect(() => { load() }, [])
  if (!types) return null
  const RULE = { anniversary: 'Anniversary of joining', january: '1 January each year', last_date: '12 months from the last one' }
  const save = async (k, patch) => {
    const { error } = await supabase.from('renewal_types').update(patch).eq('key', k)
    setMsg(error ? error.message : '✓ Saved'); setTimeout(() => setMsg(''), 1500); load(); window.dispatchEvent(new Event('kc-renewals-changed'))
  }
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}><b style={{ flex: 1 }}>🔁 Renewals</b>{msg && <span style={{ fontSize: 12, color: msg.startsWith('✓') ? '#1D9E75' : '#E24B4A' }}>{msg}</span>}</div>
      {!types.length && <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Run supabase_renewals.sql first.</div>}
      {types.map(t => (
        <div key={t.key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderTop: '1px solid var(--border)', opacity: t.active ? 1 : 0.6 }}>
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 14 }}>{t.label}</div><div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{t.grp} · {RULE[t.rule]}</div></div>
          <label style={{ fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}><input type="number" min="1" max="365" defaultValue={t.remind_days} style={{ width: 56, minHeight: 34, textAlign: 'center' }}
            onBlur={e => { const v = parseInt(e.target.value, 10); if (v > 0 && v !== t.remind_days) save(t.key, { remind_days: v }) }} /><br />days before</label>
          <button type="button" className="btn btn-sm" style={{ minHeight: 36, minWidth: 56, justifyContent: 'center', ...(t.active ? { borderColor: '#1D9E75', color: '#1D9E75' } : {}) }} onClick={() => save(t.key, { active: !t.active })}>{t.active ? 'On' : 'Off'}</button>
        </div>
      ))}
    </div>
  )
}
