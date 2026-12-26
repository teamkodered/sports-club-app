import { useMemo, useRef, useState } from 'react'
import { captionsFor } from '../../lib/captions.js'

// 📝 Short / Friendly / Question: press one to use it, then edit as normal. It asks before replacing your own words.
export default function CaptionPicker({ post, value, original, event, onPick }) {
  const first = useRef(original || value || '')
  const [undo, setUndo] = useState(null)
  const { styles, known } = useMemo(() => captionsFor(post, original || first.current, event), [event, post.idea_key, post.brand, post.title, post.post_date, original])
  if (!styles.length) return null
  const now = (value || '').trim()
  function pick(text) {
    if (text.trim() === now) return
    if (now && !known.some(k => k.trim() === now) && !confirm('Replace the caption you’ve written?\n\nYou can undo it straight after.')) return
    setUndo(value || ''); onPick(text)
  }
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
      {styles.map(([name, text]) => {
        const on = text.trim() === now
        return <button key={name} type="button" className={`btn btn-sm${on ? ' btn-primary' : ''}`} aria-pressed={on} onClick={() => pick(text)}>{on ? '✓ ' : ''}{name}</button>
      })}
      {undo !== null && <button type="button" className="btn btn-sm" onClick={() => { onPick(undo); setUndo(null) }}>↩ Undo</button>}
    </div>
  )
}
