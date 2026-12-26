import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { NoticeTargetedSend } from '../shared/NoticesPanel.jsx'
import { finishedUrls, liveFiles } from './FinishedPicture.jsx'
import { dbx } from './MediaLibrary.jsx'

// 📣 Promote a post inside the club: the same choices as "Send details" on a notice.
const PRINT_REQUEST = 'Hi, can we have 50 of these printed in A5 and 10 in A4 please.\n\nMassive thanks\nKR Team'
const copy = async t => { try { await navigator.clipboard.writeText(t); return true } catch { return false } }
const fullName = s => `${s.members?.first_name || ''} ${s.members?.last_name || ''}`.trim()

async function sendEmail(to, subject, text) {
  try {
    const { data } = await supabase.auth.getSession()
    const res = await fetch('/.netlify/functions/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.session?.access_token}` }, body: JSON.stringify({ to, subject, text }) })
    const r = await res.json()
    return res.ok && !r.error
  } catch { return false }
}

export default function ClubShare({ post, done, onDone }) {
  const [file, setFile] = useState(null)               // the approved picture, ready for the share sheet
  const [state, setState] = useState('')
  const [students, setStudents] = useState([])
  const approved = post.look_status === 'approved'
  const text = post.caption || post.title, body = encodeURIComponent(text)
  const first = liveFiles(post)[0], lib = post.media_item_ids?.[0]

  useEffect(() => { supabase.from('students').select('*, members!inner(*)').eq('members.status', 'active').then(({ data }) => setStudents(data || [])) }, [])
  useEffect(() => {
    let on = true
    setFile(null)
    if (!approved) return setState('Approve the picture first to send it. You can still send the words.')
    if (post.use_graphic) return setState('This post uses the branded graphic: share it from 🎨 Graphic.')
    setState('Getting the picture ready…')
    ;(async () => {
      try {
        let blob, name
        if (post.use_finished && first) { blob = await (await fetch((await finishedUrls([first.path]))[first.path])).blob(); name = first.name }
        else {
          const { data: it } = await supabase.from('media_items').select('path, kind').eq('id', lib).single()
          name = it.path.split('/').pop()
          blob = await (await fetch(it.kind === 'video' ? (await dbx('link', { path: it.path })).url : (await dbx('image', { path: it.path })).dataUrl)).blob()
        }
        if (on) { setFile(new File([blob], name, { type: blob.type || 'image/jpeg' })); setState('') }
      } catch { if (on) setState('The picture couldn’t be fetched. You can still send the words.') }
    })()
    return () => { on = false }
  }, [post.id, approved, post.use_finished, post.use_graphic, first?.path, lib])

  const canFile = !!file && !!navigator.canShare?.({ files: [file] })
  async function share(words, note) {
    const copied = await copy(words)
    try { await navigator.share({ files: [file], text: words }); alert(`${note}${copied ? ' The words are copied too: paste them in if the app left them out.' : ''}`) }
    catch (e) { if (e.name !== 'AbortError') alert('Couldn’t open the share sheet: ' + e.message) }
  }
  return (
    <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 12, marginTop: 8 }}>
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>📣 Promote in the club</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button className="btn btn-sm btn-primary" disabled={!canFile} onClick={() => share(text, 'Shared.')}>🖼️ Send picture</button>
        <button className="btn btn-sm" disabled={!canFile} title="50 in A5 and 10 in A4" onClick={() => share(PRINT_REQUEST, 'Sent to share.')}>🖨️ Send to printers</button>
        <a className="btn btn-sm" href={`https://wa.me/?text=${body}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>
        <a className="btn btn-sm" href={`sms:?body=${body}`}>📱 Text</a>
        <a className="btn btn-sm" href={`mailto:?subject=${encodeURIComponent(post.title)}&body=${body}`}>✉️ Email</a>
        <button className="btn btn-sm" onClick={async () => alert(await copy(text) ? 'Caption copied.' : text)}>🔗 Copy words</button>
      </div>
      {(state || (file && !canFile)) && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>{state || 'This device can’t attach a picture to a share. Try it on your phone.'}</div>}
      <div style={{ marginTop: 10 }}><NoticeTargetedSend nowOnly notice={{ title: post.title, message_text: text }} students={students} studentFullName={fullName} sendRealEmail={sendEmail} /></div>
      <button className="btn btn-sm" aria-pressed={done} onClick={onDone} style={done ? { background: '#1D9E75', borderColor: '#1D9E75', color: '#fff' } : undefined}>{done ? '✓ Shared in the club' : 'Tick as shared in the club'}</button>
    </div>
  )
}
