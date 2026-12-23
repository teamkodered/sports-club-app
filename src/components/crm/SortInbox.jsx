import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { dbx } from './MediaLibrary.jsx'
import { loadSortContext, suggestSort, whenTaken, folderFor, TYPES, BRAND_FOLDER, categoryFor, disciplineFor } from '../../lib/sortSuggest.js'

// 📥 To sort (Dec 2026): everything dropped into Club Media/_Inbox (or uploaded in class) with a
// suggested home. Tick, check, "Sort ticked" -> moved in Dropbox to Club Media/<brand>/<year>/<event or type>
// and labelled in the Library. Nothing is ever deleted; a name clash gets "(1)" added by Dropbox.
const thumbCache = {}

export default function SortInbox({ onOpen }) {
  const [root, setRoot] = useState('/Club Media')
  const [rows, setRows] = useState(null)        // [{ it, s, edit, on }]
  const [thumbs, setThumbs] = useState({})
  const [busy, setBusy] = useState(null)
  const [readOnly, setReadOnly] = useState(false)

  useEffect(() => { supabase.from('settings').select('value').eq('key', 'club_media_root').maybeSingle().then(({ data }) => { if (data?.value?.path) setRoot(data.value.path) }) }, [])
  useEffect(() => { load() }, [root])

  async function load() {
    setRows(null)
    const { data } = await supabase.from('media_items').select('*').eq('missing', false).eq('is_duplicate', false)
      .ilike('path', `${root}/_Inbox/%`).order('taken_at', { ascending: true, nullsFirst: false }).limit(300)
    // 🤖 answers from a Claude review (Settings "inbox_review": { <media id>: { brand, type, event, why, notClub } })
    const { data: rv } = await supabase.from('settings').select('value').eq('key', 'inbox_review').maybeSingle()
    const review = rv?.value || {}
    // files already sorted that should go somewhere else ({ resort: true }): shown until they are in their new folder
    const again = Object.keys(review).filter(id => review[id]?.resort)
    const { data: extra } = again.length ? await supabase.from('media_items').select('*').in('id', again).eq('missing', false).ilike('path', `${root}/%`).not('path', 'ilike', `${root}/_Inbox/%`) : { data: [] }
    const items = [...(extra || []).filter(it => {
      const c = review[it.id], d = whenTaken(it), ds = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null
      return it.path.slice(0, it.path.lastIndexOf('/')).toLowerCase() !== `${root}/${folderFor({ brand: c.brand, type: c.type, event: c.event, d: ds, year: ds ? ds.slice(0, 4) : 'Undated', ym: ds ? ds.slice(0, 7) : 'Undated' })}`.toLowerCase()
    }), ...(data || [])]
    const ctx = await loadSortContext(items)
    setRows(items.map(it => {
      let s = suggestSort(it, ctx)
      const c = review[it.id]
      if (c) s = { ...s, brand: c.brand ?? s.brand, type: c.type ?? s.type, event: c.event ?? s.event,
        sure: !c.notClub && !!(c.brand && c.type), why: [`🤖 Checked by Claude: ${c.why || ''}`, ...s.why], notClub: !!c.notClub }
      return { it, s, edit: { brand: s.brand || '', type: s.type || '', event: s.event || '' }, on: s.sure }
    }))
    const need = items.map(i => i.path).filter(p => !thumbCache[p])
    for (let i = 0; i < need.length; i += 25) { try { Object.assign(thumbCache, (await dbx('thumbs', { paths: need.slice(i, i + 25) })).thumbs) } catch { break } }
    setThumbs({ ...thumbCache })
  }
  const target = r => {
    const d = r.it.taken_at ? new Date(r.it.taken_at) : null
    const ds = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null
    return folderFor({ brand: r.edit.brand, type: r.edit.type, event: r.edit.event.trim(), d: ds, year: ds ? ds.slice(0, 4) : 'Undated', ym: ds ? ds.slice(0, 7) : 'Undated' })
  }
  const set = (i, patch) => setRows(list => list.map((r, n) => n === i ? { ...r, ...patch, edit: { ...r.edit, ...(patch.edit || {}) } } : r))

  async function sortTicked() {
    const todo = rows.map((r, i) => [r, i]).filter(([r]) => r.on && r.edit.brand && r.edit.type)
    if (!todo.length) return
    if (!confirm(`Move ${todo.length} file${todo.length === 1 ? '' : 's'} into ${root}/… in Dropbox and label them in the Library?\n\nNothing is deleted; every move can be undone by moving the file back.`)) return
    let done = 0
    for (const [r, i] of todo) {
      setBusy(`Sorting ${done + 1} of ${todo.length}…`)
      const to = `${root}/${target(r)}/${r.it.name || r.it.path.split('/').pop()}`
      try {
        const m = await dbx('move', { from: r.it.path, to })
        await supabase.from('media_items').update({
          path: m.path, discipline: disciplineFor(r.edit.brand), category: categoryFor(r.edit.type),
          event_name: r.edit.event.trim() || (r.edit.type === 'Training' ? null : r.it.event_name), sorted_by_hand: true,
        }).eq('id', r.it.id)
        set(i, { done: m.path, on: false }); done++
      } catch (e) {
        if (/read_only|read-only/i.test(e.message)) { setReadOnly(true); break }
        set(i, { err: e.message })
      }
    }
    setBusy(null)
    if (done) setTimeout(load, 800)
  }

  const ticked = (rows || []).filter(r => r.on).length
  const sure = (rows || []).filter(r => r.s.sure).length
  return (
    <div>
      <div className="card" style={{ padding: 12, marginBottom: 10, fontSize: 13 }}>
        <b>📥 To sort</b> — photos and videos dropped into <code>{root}/_Inbox</code>. Each one has a suggested home from the
        date it was taken (calendar events, gradings, Class Champs, registers) and its name. Check them, then <b>Sort ticked</b>:
        they move in Dropbox to <code>{root}/brand/year/event or type</code> and get labelled here. Nothing is deleted.
        {readOnly && <div style={{ marginTop: 8, color: '#E24B4A' }}>
          ⚠ Dropbox is still read-only for the app, so nothing was moved. To finish setting up:
          1) Dropbox App Console › Klass Champ app › Permissions › tick <b>files.content.write</b> › Submit ·
          2) share <b>Club Media</b> with KR Centre as <b>Can edit</b> · 3) here: Disconnect, then Connect Dropbox again.</div>}
      </div>
      {rows === null ? <div className="card" style={{ padding: 16, color: 'var(--text-secondary)' }}>Working out where everything goes…</div>
        : !rows.length ? <div className="card" style={{ padding: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
          Nothing waiting. To use it: make a <b>Club Media</b> folder in Dropbox with an <b>_Inbox</b> folder inside, share it with KR Centre (Can edit),
          add it in 📁 Folders and press 🔄 Index now. Then drop photos and videos into <code>Club Media/_Inbox</code>.</div>
        : <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
            <span style={{ fontSize: 13 }}>{rows.length} waiting · {sure} sure · {rows.length - sure} need a look</span>
            <button className="btn btn-sm" onClick={() => setRows(l => l.map(r => ({ ...r, on: !!(r.edit.brand && r.edit.type) && !r.done })))}>Tick all</button>
            <button className="btn btn-sm" onClick={() => setRows(l => l.map(r => ({ ...r, on: false })))}>Untick</button>
            <button className="btn btn-sm btn-primary" disabled={!ticked || !!busy} onClick={sortTicked}>{busy || `Sort ticked (${ticked})`}</button>
          </div>
          {rows.map((r, i) => (
            <div key={r.it.id} className="card" style={{ padding: 8, marginBottom: 6, display: 'flex', gap: 10, alignItems: 'flex-start', opacity: r.done ? 0.5 : 1 }}>
              <input type="checkbox" checked={r.on} disabled={!!r.done} onChange={e => set(i, { on: e.target.checked })} style={{ marginTop: 30 }} />
              <div onClick={() => onOpen?.(r.it)} style={{ width: 72, height: 72, flexShrink: 0, borderRadius: 6, overflow: 'hidden', background: 'var(--bg-secondary)', cursor: 'pointer', position: 'relative' }}>
                {thumbs[r.it.path] ? <img src={thumbs[r.it.path]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 22 }}>{r.it.kind === 'video' ? '🎬' : '🖼'}</div>}
                {r.it.kind === 'video' && <span style={{ position: 'absolute', bottom: 2, left: 3, fontSize: 12 }}>▶️</span>}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{r.it.name}</b>
                  <span style={{ color: 'var(--text-tertiary)' }}>{whenTaken(r.it) ? whenTaken(r.it).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'no date'}</span>
                  <span className={`badge ${r.s.notClub ? 'badge-red' : r.s.sure ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: 11 }}>{r.s.notClub ? 'not club media?' : r.s.sure ? 'sure' : 'needs a look'}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                  <select value={r.edit.brand} onChange={e => set(i, { edit: { brand: e.target.value }, on: !!e.target.value && !!r.edit.type })}>
                    <option value="">Brand…</option>{Object.entries(BRAND_FOLDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <select value={r.edit.type} onChange={e => set(i, { edit: { type: e.target.value }, on: !!r.edit.brand && !!e.target.value })}>
                    <option value="">Type…</option>{TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                  <input value={r.edit.event} placeholder="Event (optional)" onChange={e => set(i, { edit: { event: e.target.value } })} style={{ minWidth: 140 }} />
                </div>
                <div style={{ fontSize: 12, marginTop: 4 }}>➜ <code>{root}/{target(r)}/</code></div>
                {r.s.why.length > 0 && <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>{r.s.why.join(' · ')}</div>}
                {r.done && <div style={{ fontSize: 12, color: '#1D9E75', marginTop: 2 }}>✓ Moved to {r.done}</div>}
                {r.err && <div style={{ fontSize: 12, color: '#E24B4A', marginTop: 2 }}>Not moved: {r.err}</div>}
              </div>
            </div>
          ))}
        </>}
    </div>
  )
}
