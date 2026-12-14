import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { FAVOURITES } from '../../pages/forms/ShowFeedback.jsx'

// 💬 Show feedback (inside Shows): open / close the feedback form, share its link, and the answers --
// yes / no percentages, favourite section, venue rating, who'd like to take part next time, comments.
export default function ShowFeedbackAdmin({ ev, canEdit, onChanged }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState(null)
  const [msg, setMsg] = useState('')
  const link = `${window.location.origin}/show-feedback?e=${ev.id}`
  useEffect(() => {
    if (!open) return
    setRows(null)
    supabase.from('show_feedback').select('*').eq('event_id', ev.id).order('created_at', { ascending: false })
      .then(({ data, error }) => setRows(error ? [] : data || []))
  }, [open, ev.id])

  async function toggle() {
    const v = !ev.feedback_open
    const { error } = await supabase.from('show_events').update({ feedback_open: v }).eq('id', ev.id)
    if (error) { alert(/feedback_open/.test(error.message) ? 'Run supabase_show_feedback.sql first.' : error.message); return }
    onChanged({ feedback_open: v })
    setMsg(v ? '✓ Feedback open -- it shows in the athlete and parent apps; share the link with everyone else.' : 'Feedback closed.')
  }
  async function copy() { try { await navigator.clipboard.writeText(link); setMsg('✓ Link copied') } catch { window.prompt('Copy this link', link) } }
  const wa = `https://wa.me/?text=${encodeURIComponent(`Thank you for coming to the ${ev.name}! 🙌 We'd love your feedback (1 minute, anonymous): ${link}`)}`

  const r = rows || []
  const pct = k => { const a = r.filter(x => x[k] != null); return a.length ? Math.round(a.filter(x => x[k]).length / a.length * 100) : null }
  const bar = (label, p) => (
    <div key={label} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px 40px', gap: 8, alignItems: 'center', fontSize: 13 }}>
      <span>{label}</span>
      <span style={{ height: 10, borderRadius: 5, background: 'var(--bg-secondary)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${p ?? 0}%`, background: '#1D9E75' }} /></span>
      <b style={{ textAlign: 'right' }}>{p == null ? '—' : `${p}%`}</b>
    </div>
  )
  const avg = r.filter(x => x.venue_rating).length ? (r.reduce((n, x) => n + (x.venue_rating || 0), 0) / r.filter(x => x.venue_rating).length).toFixed(1) : null
  const takers = r.filter(x => x.take_part === 'yes' || x.take_part === 'maybe')

  return (
    <div className="card" style={{ margin: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ all: 'unset', cursor: 'pointer', fontWeight: 800, fontSize: 15, flex: 1, minHeight: 32, display: 'flex', alignItems: 'center' }}>
          💬 Feedback {ev.feedback_open ? <span style={{ fontSize: 12, color: '#1D9E75', marginLeft: 8 }}>● open</span> : <span style={{ fontSize: 12, color: 'var(--text-tertiary)', marginLeft: 8 }}>closed</span>}
          <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', fontWeight: 400 }}>{open ? '▲' : '▼'}</span></button>
      </div>
      {open && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {canEdit && <button className={`btn btn-sm${ev.feedback_open ? '' : ' btn-primary'}`} onClick={toggle}>{ev.feedback_open ? 'Close feedback' : 'Open feedback'}</button>}
            <button className="btn btn-sm" onClick={copy}>🔗 Copy link</button>
            <a className="btn btn-sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
            <a className="btn btn-sm" href={link} target="_blank" rel="noreferrer">Preview</a>
          </div>
          {msg && <div style={{ fontSize: 12, color: '#1D9E75' }}>{msg}</div>}
          {rows === null ? <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</div> : !r.length ? <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No feedback yet.</div> : <>
            <div style={{ fontSize: 13, fontWeight: 700 }}>{r.length} repl{r.length === 1 ? 'y' : 'ies'}{avg && ` · venue ${avg} / 5`}</div>
            {bar('Enjoyed the show', pct('enjoyed'))}{bar('Would come to future shows', pct('come_again'))}{bar('Good day for it', pct('day_ok'))}
            {bar('Time suitable', pct('time_ok'))}{bar('Enjoyed the food', pct('food_ok'))}
            <div style={{ fontSize: 13 }}><b>Favourite section:</b> {FAVOURITES.map(o => `${o} ${r.filter(x => x.favourite === o).length}`).join(' · ')}</div>
            <div style={{ fontSize: 13 }}><b>Take part next time:</b> Yes {r.filter(x => x.take_part === 'yes').length} · Maybe {r.filter(x => x.take_part === 'maybe').length} · No {r.filter(x => x.take_part === 'no').length}
              {takers.filter(x => x.name).length > 0 && <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{takers.filter(x => x.name).map(x => `${x.name}${x.contact ? ` (${x.contact})` : ''}${x.take_part === 'maybe' ? ' -- maybe' : ''}`).join(' · ')}</div>}</div>
            {r.some(x => x.sponsor) && <div style={{ fontSize: 13 }}><b>Would sponsor:</b> {r.filter(x => x.sponsor).map(x => x.name ? `${x.name}${x.contact ? ` (${x.contact})` : ''}` : 'anonymous').join(' · ')}</div>}
            {r.some(x => x.comments) && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ fontSize: 13 }}>Comments</b>
              {r.filter(x => x.comments).map(x => <div key={x.id} style={{ fontSize: 13, padding: '8px 10px', borderRadius: 10, background: 'var(--bg-secondary)' }}>"{x.comments}"{x.name && <span style={{ color: 'var(--text-tertiary)' }}> -- {x.name}</span>}</div>)}
            </div>}
          </>}
        </div>
      )}
    </div>
  )
}
