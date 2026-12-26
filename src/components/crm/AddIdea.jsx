import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { FREQS, FREQ_LABEL } from '../../lib/postIdeas.js'
import { CLUBS } from '../../lib/yearPlan.js'
import { ATHLETES } from '../../lib/athletes.js'
import { UploadButton } from './FinishedPicture.jsx'

// ✨ Your own idea: a title is enough. Saved to the Ideas list for that club.
export default function AddIdea({ club, idea, onSaved, onClose }) {
  const [id] = useState(() => idea?.id || crypto.randomUUID())
  const [f, setF] = useState({ brand: idea?.brand || (club === 'ALL' ? 'PKA' : club), title: idea?.title || '', note: idea?.ownNote || '', caption: idea?.ownCaption || '', link: idea?.link || '', freq: idea?.freq || 'once' })
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const link = f.link.trim()
  async function save() {
    if (link && !/^https?:\/\//i.test(link)) return alert('The link needs to start with http:// or https://')
    setBusy(true)
    const row = { brand: f.brand, title: f.title.trim(), note: f.note.trim() || null, caption: f.caption.trim() || null, link: link || null, freq: f.freq }
    const { data, error } = idea ? await supabase.from('post_ideas').update(row).eq('id', id).select() : await supabase.from('post_ideas').insert({ id, ...row }).select()
    if (error || !data?.length) { setBusy(false); return alert('Not saved: ' + (error?.message || 'no permission')) }
    if (files.length) {
      const { error: e2 } = await supabase.from('post_idea_state').upsert({ idea_key: `plan:own-${id}`, files }, { onConflict: 'idea_key' })
      if (e2) alert('The idea is saved, but the picture wasn’t added to it: ' + e2.message)
    }
    setBusy(false); onSaved()
  }
  const box = { width: '100%', fontSize: 16, padding: '9px 10px', marginTop: 4 }
  const Label = ({ t, children }) => <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginTop: 12 }}>{t}{children}</label>
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(0,0,0,0.7)', overflowY: 'auto', padding: 12 }}>
      <div className="card" role="dialog" aria-label="Your idea" style={{ maxWidth: 480, margin: '4vh auto 0', padding: 16 }}>
        <div style={{ fontSize: 17, fontWeight: 700 }}>✨ {idea ? 'Change your idea' : 'Add an idea'}</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          {[...CLUBS, ...ATHLETES.map(a => [a.code, a.first])].map(([k, l]) => <button key={k} className={`btn${f.brand === k ? ' btn-primary' : ''}`} aria-pressed={f.brand === k} onClick={() => set('brand', k)}>{l}</button>)}
        </div>
        {Label({ t: 'The idea', children: <input value={f.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Coach kicks a target blindfolded" style={box} /> })}
        {Label({ t: 'Notes (optional)', children: <textarea rows={3} value={f.note} onChange={e => set('note', e.target.value)} placeholder="What you have in mind, what you like about it" style={box} /> })}
        {Label({ t: 'Caption (optional)', children: <textarea rows={3} value={f.caption} onChange={e => set('caption', e.target.value)} style={box} /> })}
        {Label({ t: 'Link to a post you like (optional)', children: <input type="url" value={f.link} onChange={e => set('link', e.target.value)} placeholder="https://" style={box} /> })}
        {Label({ t: 'How often', children: <select value={f.freq} onChange={e => set('freq', e.target.value)} style={box}>{['once', ...FREQS].map(k => <option key={k} value={k}>{FREQ_LABEL[k]}</option>)}</select> })}
        {!idea && <div style={{ marginTop: 12 }}>
          <UploadButton folder={`ideas/${id}`} onAdded={a => setFiles(x => [...x, ...a])} label="⬆ Upload a graphic" />
          {files.map(x => <div key={x.path} style={{ fontSize: 13, marginTop: 6 }}>✓ {x.name}</div>)}
        </div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <button className="btn btn-primary" disabled={busy || !f.title.trim()} onClick={save}>{busy ? 'Saving…' : 'Save idea'}</button>
          <button className="btn" onClick={() => { if ((!f.title.trim() && !files.length) || idea || confirm('Close without saving this idea?')) onClose() }}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
