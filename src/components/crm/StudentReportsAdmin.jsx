import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { fetchAll } from '../../lib/fetchAll.js'
import { useAuth } from '../../hooks/useAuth.jsx'
import { buildReport, recipientsOf, REPORT_SECTIONS, isAthlete } from '../../lib/studentReport.js'
import { toLocalISO } from '../../lib/attendanceDays.js'
import StudentReportView from '../shared/StudentReportView.jsx'
import { StudentNotesList } from '../shared/StudentNotes.jsx'

// 📄 Student reports (CRM → Reports, admins): pick the period and the students, tick what goes in,
// add a coach's comment, preview, then send. Each report is a saved snapshot behind a private link
// (30 days): emailed automatically, and texted / WhatsApped from your phone one tap each.
const SCOLS = 'id, discipline, pka_belt, krba_level, class_schedule, is_kr, in_comp, is_leader, app_access, members(first_name, last_name, date_of_birth, email, phone, status)'
const VENUES = [['all', 'All students'], ['kr', 'KR Centre PKA'], ['krba', 'KRBA'], ['dm', 'Derby Moore'], ['mw', 'Moorways'], ['squad', 'KR squad'], ['ath', 'Athletes']]
const inVenue = (s, v) => v === 'all' ? true : v === 'krba' ? s.discipline === 'KRBA' : v === 'dm' ? /derby moor/i.test(s.class_schedule || '') : v === 'mw' ? /moorway/i.test(s.class_schedule || '')
  : v === 'squad' ? !!s.is_kr : v === 'ath' ? isAthlete(s) : s.discipline !== 'KRBA' && !/derby moor|moorway/i.test(s.class_schedule || '')
const waNum = p => { const d = String(p || '').replace(/[^0-9]/g, ''); return d.startsWith('0') ? '44' + d.slice(1) : d }
const nameOf = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()
const ageOf = dob => { if (!dob) return null; const b = new Date(dob + 'T12:00:00'), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a }
const pill = on => ({ minHeight: 40, padding: '0 14px', borderRadius: 20, border: `1px solid ${on ? '#E24B4A' : 'var(--border-strong, #3A434C)'}`, background: on ? '#E24B4A22' : 'transparent', color: 'var(--text)', fontWeight: on ? 700 : 600, fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'var(--font-sans)' })
const fmt = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''

function periodOf(key, custom) {
  const t = new Date(), today = toLocalISO(t)
  if (key === 'year') return [`${t.getFullYear()}-01-01`, today, 'This year']
  if (key === 'm3') { const d = new Date(); d.setMonth(d.getMonth() - 3); return [toLocalISO(d), today, 'Last 3 months'] }
  if (key === 'm6') { const d = new Date(); d.setMonth(d.getMonth() - 6); return [toLocalISO(d), today, 'Last 6 months'] }
  if (key === 'all') return ['2000-01-01', today, 'Since they started']
  return [custom.from || today, custom.to || today, 'Custom dates']
}
const PERIODS = [['year', 'This year'], ['m3', 'Last 3 months'], ['m6', 'Last 6 months'], ['all', 'Since they started'], ['custom', 'Custom dates']]

export default function StudentReportsAdmin() {
  const { profile } = useAuth()
  const [students, setStudents] = useState(null)
  const [last, setLast] = useState({})            // student -> latest report row
  const [period, setPeriod] = useState('year')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [venue, setVenue] = useState('all')
  const [search, setSearch] = useState('')
  const [ticked, setTicked] = useState(new Set())
  const [sections, setSections] = useState(Object.fromEntries(REPORT_SECTIONS.map(([k]) => [k, true])))
  const [comments, setComments] = useState({})
  const [openComment, setOpenComment] = useState(null)
  const [byEmail, setByEmail] = useState(true)
  const [byText, setByText] = useState(true)
  const [preview, setPreview] = useState(null)    // report data
  const [busy, setBusy] = useState('')
  const [queue, setQueue] = useState([])           // texts to send: { s, phone, link, token, done }
  const [err, setErr] = useState('')

  async function loadLast() {
    const { data, error } = await supabase.from('student_reports').select('token, student_id, created_at, sent_email_at, sent_text_at, opened_at').order('created_at', { ascending: false }).limit(2000)
    if (error) { setErr(/student_reports/.test(error.message) ? 'Run supabase_student_reports.sql first (Supabase → SQL Editor).' : error.message); return }
    const m = {}; (data || []).forEach(r => { if (!m[r.student_id]) m[r.student_id] = r }); setLast(m)
  }
  useEffect(() => {
    ;(async () => {
      const [{ data }, { data: gs }] = await Promise.all([
        fetchAll(() => supabase.from('students').select(SCOLS).order('id')),
        fetchAll(() => supabase.from('guardians').select('student_id, parent_member_id').order('student_id')),
      ])
      // parents' contact details (a parent / guardian linked through the parent app)
      const pids = [...new Set((gs || []).map(g => g.parent_member_id).filter(Boolean))]
      const parents = {}
      for (let i = 0; i < pids.length; i += 100) {
        const { data: ps } = await supabase.from('members').select('id, first_name, email, phone').in('id', pids.slice(i, i + 100))
        ;(ps || []).forEach(p => { parents[p.id] = p })
      }
      const by = {}; (gs || []).forEach(g => { if (parents[g.parent_member_id]) (by[g.student_id] ||= []).push({ members: parents[g.parent_member_id] }) })
      setStudents((data || []).filter(s => s.members?.status === 'active').map(s => ({ ...s, guardians: by[s.id] || [] })).sort((a, b) => nameOf(a).localeCompare(nameOf(b))))
    })()
    loadLast()
  }, [])

  const shown = useMemo(() => (students || []).filter(s => inVenue(s, venue) && (!search.trim() || nameOf(s).toLowerCase().includes(search.trim().toLowerCase()))), [students, venue, search])
  const pick = shown.filter(s => ticked.has(s.id))
  const [from, to, periodLabel] = periodOf(period, custom)
  const cyc = (arr, cur, set) => { const i = arr.findIndex(x => x[0] === cur); set(arr[(i + 1) % arr.length][0]) }
  const coach = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ')

  async function make(s) {
    const data = await buildReport(s.id, from, to, sections)
    data.coach = coach
    const { data: row, error } = await supabase.from('student_reports').insert({ student_id: s.id, period_from: from, period_to: to, data, comment: comments[s.id]?.trim() || null, created_by: profile?.id || null }).select('token').single()
    if (error) throw new Error(error.message)
    return { token: row.token, link: `${window.location.origin}/report?t=${row.token}`, data }
  }
  async function doPreview(s) {
    setBusy('Building preview…')
    try { const d = await buildReport(s.id, from, to, sections); setPreview({ ...d, student_id: s.id, from, to, comment: comments[s.id]?.trim() || null, coach }) }
    catch (e) { alert("Couldn't build it: " + e.message) }
    setBusy('')
  }
  async function send() {
    if (!pick.length) return
    if (!byEmail && !byText) { alert('Tick email and / or text'); return }
    if (!window.confirm(`Send ${pick.length} report${pick.length === 1 ? '' : 's'} (${periodLabel.toLowerCase()})?${byEmail ? ' Emails go out straight away.' : ''}`)) return
    const { data: { session } } = await supabase.auth.getSession()
    const texts = [], fails = []
    let emailed = 0
    for (let i = 0; i < pick.length; i++) {
      const s = pick[i], who = recipientsOf(s)
      setBusy(`Sending ${i + 1} of ${pick.length}…`)
      try {
        const { token, link } = await make(s)
        const first = s.members?.first_name || ''
        const msg = `Hi${who.name ? ' ' + who.name : ''}, here is ${who.parent ? `${first}'s` : 'your'} progress report from Team Kode Red (${periodLabel.toLowerCase()}): ${link}\n\nIt's a private link and works for 30 days. Any questions, just reply. Thanks!`
        if (byEmail && who.email) {
          const res = await fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
            body: JSON.stringify({ to: who.email, subject: `${first}'s progress report`, text: msg }) })
          if (res.ok) { emailed++; await supabase.from('student_reports').update({ sent_email_to: who.email, sent_email_at: new Date().toISOString() }).eq('token', token) }
          else fails.push(`${nameOf(s)}: email didn't send`)
        }
        if (byText && who.phone) texts.push({ s, phone: who.phone, msg, token, done: false })
        if (!who.email && !who.phone) fails.push(`${nameOf(s)}: no email or phone on record`)
      } catch (e) { fails.push(`${nameOf(s)}: ${e.message}`) }
    }
    setBusy('')
    setQueue(texts)
    setErr(fails.length ? fails.join(' · ') : '')
    alert(`${emailed} emailed.${texts.length ? ` ${texts.length} to text -- use the list that's now at the top.` : ''}${fails.length ? ` ${fails.length} couldn't be sent (listed).` : ''}`)
    loadLast()
  }
  async function markText(q) {
    setQueue(list => list.map(x => x.token === q.token ? { ...x, done: true } : x))
    await supabase.from('student_reports').update({ sent_text_at: new Date().toISOString() }).eq('token', q.token)
  }

  if (err && !students) return <div className="card"><p>{err}</p></div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {queue.length > 0 && (
        <div className="card" style={{ margin: 0, borderColor: '#25D36688' }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}><b style={{ flex: 1 }}>📱 Text / WhatsApp the links ({queue.filter(q => !q.done).length} left)</b><button className="btn btn-sm" onClick={() => setQueue([])}>Done</button></div>
          {queue.map(q => (
            <div key={q.token} style={{ display: 'flex', alignItems: 'center', gap: 6, borderTop: '1px solid var(--border)', padding: '6px 0', opacity: q.done ? 0.5 : 1 }}>
              <span style={{ flex: 1, fontSize: 14 }}>{q.done ? '✓ ' : ''}{nameOf(q.s)} <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{q.phone}</span></span>
              <a className="btn btn-sm" href={`sms:${q.phone}?&body=${encodeURIComponent(q.msg)}`} onClick={() => markText(q)}>Text</a>
              <a className="btn btn-sm" style={{ borderColor: '#25D36688' }} href={`https://wa.me/${waNum(q.phone)}?text=${encodeURIComponent(q.msg)}`} target="_blank" rel="noreferrer" onClick={() => markText(q)}>WhatsApp</a>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" style={pill(true)} onClick={() => cyc(PERIODS, period, setPeriod)} title="Press for the next period">{periodLabel} ↻</button>
          <button type="button" style={pill(venue !== 'all')} onClick={() => { cyc(VENUES, venue, setVenue); setTicked(new Set()) }} title="Press for the next group">{VENUES.find(v => v[0] === venue)[1]} ↻</button>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search a name" aria-label="Search a name" style={{ flex: 1, minWidth: 140, minHeight: 40 }} />
        </div>
        {period === 'custom' && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
            From <input type="date" value={custom.from} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} /> to <input type="date" value={custom.to} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} />
          </div>
        )}
        <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{periodLabel}: {new Date(from + 'T12:00:00').toLocaleDateString('en-GB')} – {new Date(to + 'T12:00:00').toLocaleDateString('en-GB')}. App registers start July 2026; the old registers cover Oct 2025 – Feb 2026.</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
          <b style={{ fontSize: 12, color: 'var(--text-secondary)' }}>WHAT GOES IN</b>
          {REPORT_SECTIONS.map(([k, l]) => <label key={k} style={{ display: 'flex', gap: 5, alignItems: 'center' }}><input type="checkbox" checked={sections[k]} onChange={e => setSections(x => ({ ...x, [k]: e.target.checked }))} />{l}</label>)}
        </div>
      </div>

      <div className="card" style={{ margin: 0, padding: '8px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0 8px' }}>
          <b style={{ flex: 1, fontSize: 12, color: 'var(--text-secondary)' }}>{students === null ? 'LOADING…' : `${shown.length} STUDENTS · ${pick.length} TICKED`}</b>
          <button className="btn btn-sm" onClick={() => setTicked(pick.length === shown.length ? new Set() : new Set(shown.map(s => s.id)))}>{pick.length === shown.length && shown.length ? 'Untick all' : 'Tick all'}</button>
        </div>
        <div style={{ maxHeight: 520, overflowY: 'auto' }}>
          {shown.map(s => {
            const who = recipientsOf(s), l = last[s.id]
            const state = l ? (l.opened_at ? `Sent ${fmt(l.created_at)} · opened` : l.sent_email_at || l.sent_text_at ? `Sent ${fmt(l.created_at)}` : `Made ${fmt(l.created_at)}`) : ''
            return (
              <div key={s.id} style={{ borderTop: '1px solid var(--border)', padding: '7px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" aria-label={`Tick ${nameOf(s)}`} checked={ticked.has(s.id)} onChange={e => setTicked(t => { const n = new Set(t); e.target.checked ? n.add(s.id) : n.delete(s.id); return n })} style={{ width: 20, height: 20 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{nameOf(s)}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{[ageOf(s.members?.date_of_birth), s.discipline === 'KRBA' ? s.krba_level : s.pka_belt, who.email ? '✉️' : null, who.phone ? '📱' : null, !who.email && !who.phone ? 'no contact details' : null, comments[s.id]?.trim() ? 'comment added' : null].filter(Boolean).join(' · ')}</div>
                  </div>
                  {state && <span style={{ fontSize: 11, fontWeight: 700, color: l.opened_at ? '#378ADD' : '#1D9E75' }}>{state}</span>}
                  <button className="btn btn-sm" title="Comment and notes" onClick={() => setOpenComment(openComment === s.id ? null : s.id)}>💬 Notes</button>
                  <button className="btn btn-sm" disabled={!!busy} onClick={() => doPreview(s)}>Preview</button>
                </div>
                {openComment === s.id && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', margin: '4px 0' }}>Coach's comment (this report only)</div>
                    <textarea rows={3} value={comments[s.id] || ''} onChange={e => setComments(c => ({ ...c, [s.id]: e.target.value }))} placeholder={`A few lines about ${s.members?.first_name} (optional)`} style={{ width: '100%', boxSizing: 'border-box', fontSize: 14 }} autoFocus />
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', margin: '10px 0 4px' }}>Notes in this period (from registers and here) -- tap to hide any from the report</div>
                    <StudentNotesList studentId={s.id} firstName={s.members?.first_name} from={from} to={to} compact />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="card" style={{ margin: 0, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={byEmail} onChange={e => setByEmail(e.target.checked)} /> Email</label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={byText} onChange={e => setByText(e.target.checked)} /> Text / WhatsApp</label>
        <span style={{ flex: 1, fontSize: 12, color: 'var(--text-tertiary)' }}>To the parent's email / phone, or the student's own if there's no parent linked.</span>
        <button className="btn btn-primary" disabled={!pick.length || !!busy} onClick={send}>{busy || `Send ${pick.length || ''}`}</button>
      </div>
      {err && students && <div style={{ fontSize: 12, color: '#E24B4A' }}>{err}</div>}

      {preview && (
        <div onClick={() => setPreview(null)} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(0,0,0,.6)', overflowY: 'auto', padding: '20px 10px' }}>
          <div onClick={e => e.stopPropagation()} style={{ maxWidth: 580, margin: '0 auto', background: 'var(--bg)', borderRadius: 16, padding: 14 }}>
            <div style={{ display: 'flex', marginBottom: 8 }}><b style={{ flex: 1 }}>Preview -- this is what they'll see</b><button className="btn btn-sm" onClick={() => setPreview(null)}>✕</button></div>
            <details style={{ marginBottom: 10 }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 14, padding: '6px 0' }}>📝 Notes in this report ({preview.notes?.length || 0}) -- add or hide</summary>
              <StudentNotesList studentId={preview.student_id} firstName={preview.first_name} from={from} to={to} compact onChange={() => doPreview({ id: preview.student_id, keep: true })} />
            </details>
            <StudentReportView r={preview} />
          </div>
        </div>
      )}
    </div>
  )
}
