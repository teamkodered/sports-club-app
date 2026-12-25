import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 🏆 Was this bout won? TKR and KRBA showreels only use won bouts (the database checks it too).
// "Hand goes up here" saves the second in the clip, so the moment is easy to find when cutting a reel.
export const RESULTS = [['win', '🏆 Won', '#1D9E75'], ['loss', 'Lost', '#E24B4A'], ['unsure', 'Not sure', '#EF9F27']]
export const resultLabel = r => RESULTS.find(x => x[0] === r)
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export async function saveResult(ids, patch) {
  const { data, error } = await supabase.from('media_items').update(patch).in('id', ids).select('id, bout_result, win_at')
  if (error || (data || []).length < ids.length) alert('Not saved: ' + (error?.message || `${ids.length - (data || []).length} of ${ids.length} weren’t changed`))
  return data || []
}

export default function BoutResult({ item, onSaved, compact }) {      // compact = in the Library's list, without the video tools
  const [busy, setBusy] = useState(false)
  if (item.kind !== 'video' || item.category !== 'fight') return null
  const save = async patch => {
    setBusy(true)
    const rows = await saveResult([item.id], patch)
    setBusy(false)
    if (rows[0]) onSaved(rows[0])
  }
  const video = () => document.querySelector('video[data-bout]')
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: compact ? 6 : 10 }}>
      {!compact && <span style={{ fontSize: 13, fontWeight: 700 }}>Our result:</span>}
      {RESULTS.map(([k, l, c]) => {
        const on = item.bout_result === k
        return <button key={k} className="btn btn-sm" disabled={busy} onClick={() => save(on ? { bout_result: null, win_at: null } : { bout_result: k, ...(k === 'win' ? {} : { win_at: null }) })}
          style={on ? { background: c, borderColor: c, color: '#fff' } : undefined}>{on ? '✓ ' : ''}{l}</button>
      })}
      {!compact && item.bout_result === 'win' && <>
        <button className="btn btn-sm" disabled={busy} title="Pause where the hand is raised, then press this"
          onClick={() => { const v = video(); if (!v) return alert('Wait for the video to load first.'); save({ win_at: Math.round(v.currentTime * 10) / 10 }) }}>✋ Hand goes up here</button>
        {item.win_at != null && <button className="btn btn-sm" onClick={() => { const v = video(); if (v) { v.currentTime = Math.max(0, Number(item.win_at) - 1); v.play().catch(() => {}) } }}>▶ {mmss(Number(item.win_at))}</button>}
      </>}
    </div>
  )
}
