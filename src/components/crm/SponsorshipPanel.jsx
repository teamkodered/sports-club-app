import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 🤝 Sponsorship plans, by athlete and by club. Admins only, stored privately; nothing is ever deleted, only hidden.
const AREAS = [['ATHLETE', 'Athletes', '#A855F7'], ['KR', 'TKR', '#C62828'], ['KRBA', 'KRBA', '#1E66B4'], ['CENTRE', 'KR Centre', '#EF9F27']]
const ATHLETES = ['73fef7ed-751a-4f44-ab01-ca88ff894e1d', '7f2a3539-de4b-420d-9116-fa84373fa740']      // the sponsored athletes, in this order
const BUCKET = 'sponsorship'
const TYPES = /\.(pdf|docx?|pptx?|xlsx?|csv|txt|jpe?g|png|webp)$/i
const MAX = 50 * 1024 * 1024
const ICON = { pdf: '📕', doc: '📄', docx: '📄', ppt: '📊', pptx: '📊', xls: '📗', xlsx: '📗', csv: '📗', jpg: '🖼', jpeg: '🖼', png: '🖼', webp: '🖼' }
const ext = p => p.split('.').pop().toLowerCase()
const remembered = () => { try { return JSON.parse(localStorage.getItem('kc_sponsor_tab')) || {} } catch { return {} } }

export default function SponsorshipPanel() {
  const [area, setArea] = useState(() => AREAS.some(a => a[0] === remembered().area) ? remembered().area : 'ATHLETE')
  const [who, setWho] = useState(() => ATHLETES.includes(remembered().who) ? remembered().who : ATHLETES[0])
  const [names, setNames] = useState({})
  const [files, setFiles] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const input = useRef(null)

  async function load() {
    const { data, error: e } = await supabase.from('sponsorship_files').select('*').order('created_at', { ascending: false })
    setError(e ? e.message : ''); setFiles(data || [])
  }
  useEffect(() => {
    load()
    supabase.from('students').select('id, members(first_name, last_name)').in('id', ATHLETES).then(({ data }) => setNames(Object.fromEntries((data || []).map(s => [s.id, `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()]))))
  }, [])
  useEffect(() => { try { localStorage.setItem('kc_sponsor_tab', JSON.stringify({ area, who })) } catch { /* fine */ } }, [area, who])

  const inTab = f => f.area === area && (area !== 'ATHLETE' || f.student_id === who)
  const all = (files || []).filter(inTab), shown = all.filter(f => showHidden || !f.hidden), hidden = all.filter(f => f.hidden).length
  const count = (a, s) => (files || []).filter(f => !f.hidden && f.area === a && (!s || f.student_id === s)).length
  const place = area === 'ATHLETE' ? names[who] || 'this athlete' : AREAS.find(a => a[0] === area)[1]

  async function upload(e) {
    const picked = [...e.target.files]; e.target.value = ''
    for (const f of picked) {
      if (!TYPES.test(f.name)) { alert(`“${f.name}” can’t be added. Use a PDF, Word, PowerPoint, Excel or picture file.`); continue }
      if (f.size > MAX) { alert(`“${f.name}” is ${Math.round(f.size / 1048576)} MB. The most it can be is 50 MB.`); continue }
      setBusy(`Adding ${f.name}…`)
      const path = `${area.toLowerCase()}/${area === 'ATHLETE' ? who + '/' : ''}${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext(f.name)}`
      const up = await supabase.storage.from(BUCKET).upload(path, f, f.type ? { contentType: f.type } : undefined)
      if (up.error) { alert(`“${f.name}” wasn’t added: ${up.error.message}`); continue }
      const { data, error: er } = await supabase.from('sponsorship_files').insert({ area, student_id: area === 'ATHLETE' ? who : null, title: f.name.replace(/\.[^.]+$/, ''), path, size: f.size }).select()
      if (er || !data?.length) { alert(`“${f.name}” wasn’t added: ${er?.message || 'no permission'}`); continue }
      setFiles(l => [data[0], ...(l || [])])
    }
    setBusy('')
  }
  async function open(f, download) {
    const tab = download ? null : window.open('', '_blank')                 // opened now, so the phone doesn't block it
    const { data, error: e } = await supabase.storage.from(BUCKET).createSignedUrl(f.path, 600, download ? { download: `${f.title}.${ext(f.path)}` } : undefined)
    if (e) { tab?.close(); return alert('Couldn’t open it: ' + e.message) }
    if (tab) tab.location = data.signedUrl; else window.location.href = data.signedUrl
  }
  async function patch(f, change) {
    const { data, error: e } = await supabase.from('sponsorship_files').update(change).eq('id', f.id).select()
    if (e || !data?.length) return alert('Not saved: ' + (e?.message || 'no permission'))
    setFiles(l => l.map(x => x.id === f.id ? data[0] : x))
  }
  const tabStyle = (on, colour) => ({ fontWeight: 700, borderBottom: `4px solid ${colour}`, opacity: on ? 1 : 0.6, background: on ? 'var(--bg-secondary)' : 'transparent', padding: '8px 13px' })

  return (
    <div style={{ minHeight: '100vh' }}>
      <div role="tablist" aria-label="Sponsorship" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {AREAS.map(([k, l, c]) => <button key={k} role="tab" className="btn" aria-selected={area === k} onClick={() => setArea(k)} style={tabStyle(area === k, c)}>{l}{count(k) ? ` · ${count(k)}` : ''}</button>)}
      </div>
      {area === 'ATHLETE' && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {ATHLETES.map(id => <button key={id} className="btn" aria-pressed={who === id} onClick={() => setWho(id)} style={who === id ? { background: '#A855F722', borderColor: '#A855F7', fontWeight: 700 } : undefined}>{names[id] || '…'}{count('ATHLETE', id) ? ` · ${count('ATHLETE', id)}` : ''}</button>)}
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{ flex: 1, fontSize: 16, fontWeight: 700 }}>Sponsorship plans</div>
        <input ref={input} type="file" multiple onChange={upload} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp" aria-label="Sponsorship plan file" style={{ display: 'none' }} />
        <button className="btn btn-primary" disabled={!!busy} onClick={() => input.current.click()}>{busy ? 'Adding…' : '+ Upload plan'}</button>
      </div>
      {busy && <div role="status" style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>{busy}</div>}
      {error && <div className="card" style={{ padding: 14, color: '#E24B4A' }}>The plans couldn’t be loaded: {error}</div>}
      {files && !error && shown.length === 0 && <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>No plans for {place} yet. Press “+ Upload plan” to add one.</div>}
      {shown.map(f => (
        <div key={f.id} className="card" style={{ padding: 14, marginBottom: 10, opacity: f.hidden ? 0.55 : 1 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 24 }} aria-hidden="true">{ICON[ext(f.path)] || '📄'}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <input defaultValue={f.title} aria-label="Plan name" onBlur={e => { const v = e.target.value.trim(); if (v && v !== f.title) patch(f, { title: v }); else e.target.value = f.title }} style={{ width: '100%', fontSize: 16, fontWeight: 700 }} />
              <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 3 }}>{ext(f.path).toUpperCase()} · {f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((f.size || 0) / 1024))} KB`} · added {new Date(f.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
            </div>
          </div>
          <textarea rows={2} defaultValue={f.note || ''} placeholder="Notes: who it’s for, what’s agreed, what’s next" aria-label="Notes" onBlur={e => { const v = e.target.value.trim() || null; if (v !== (f.note || null)) patch(f, { note: v }) }} style={{ width: '100%', fontSize: 14, marginTop: 10, resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <button className="btn btn-sm btn-primary" onClick={() => open(f)}>Open</button>
            <button className="btn btn-sm" onClick={() => open(f, true)}>⬇ Download</button>
            <button className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => patch(f, { hidden: !f.hidden })}>{f.hidden ? '↩ Put back' : '🗑 Hide'}</button>
          </div>
        </div>
      ))}
      {hidden > 0 && <button className="btn btn-sm" onClick={() => setShowHidden(v => !v)}>{showHidden ? 'Hide them again' : `Show ${hidden} hidden`}</button>}
    </div>
  )
}
