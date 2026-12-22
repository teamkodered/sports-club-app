import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { call } from './WebShopCard.jsx'

// ➕ Add an item to krsportz.co.uk: find it on Cimac's list, tick the sizes, give it a name, price and photo.
// It goes on hidden, linked to Cimac's stock, and shows to customers only after Publish.
const COLOURS = { BLACK: 'Black', BLK: 'Black', RED: 'Red', BLUE: 'Blue', BLU: 'Blue', WHITE: 'White', WHT: 'White', PINK: 'Pink', GREEN: 'Green', GREY: 'Grey', GOLD: 'Gold', YELLOW: 'Yellow', PURPLE: 'Purple', ORANGE: 'Orange', SILVER: 'Silver', BROWN: 'Brown', NAVY: 'Navy' }
const SIZES = { XXS: 'XXS', XXSMALL: 'XXS', XS: 'XS', XSMALL: 'XS', SMALL: 'S', SMA: 'S', SML: 'S', SM: 'S', S: 'S', MEDIUM: 'M', MED: 'M', M: 'M', LARGE: 'L', LAR: 'L', LGE: 'L', L: 'L', XL: 'XL', XLARGE: 'XL', XXL: 'XXL', XXLARGE: 'XXL', JUNIOR: 'Junior', JNR: 'Junior', SENIOR: 'Senior', SNR: 'Senior' }
// best guess from Cimac's wording; always shown for the admin to correct
export function readSize(description) {
  const words = String(description).toUpperCase().split(/[^A-Z0-9.]+/).filter(Boolean)
  const colour = [...new Set(words.map(w => COLOURS[w]).filter(Boolean))].slice(0, 2).join('/')
  const measure = String(description).toUpperCase().match(/(\d+)\s*(OZ|CM)\b/)
  const size = measure ? measure[1] + measure[2].toLowerCase() : [...words].reverse().map(w => SIZES[w]).find(Boolean) || ''
  return { colour, size }
}
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('That photo could not be read. Try a JPG or PNG.') })
  const k = Math.min(1, 1200 / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.88))
}
export async function sendPhoto(id, file, main = false) {
  const blob = await shrink(file)
  const path = `shop/${id}-${Date.now()}.jpg`
  const { error } = await supabase.storage.from('athlete-media').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  await call('photo', { product_id: id, main, url: supabase.storage.from('athlete-media').getPublicUrl(path).data.publicUrl })
}
const BLANK = { product_id: null, name: '', category_id: '', new_category: '', price: '', description: '', sizes: [], photo: null }

export default function WebShopAdd({ onChanged }) {
  const [cat, setCat] = useState(null)      // { categories, drafts, unfinished }
  const [f, setF] = useState(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState(null)      // { text, link }
  const set = patch => setF(x => ({ ...x, ...patch }))
  const load = () => call('catalog').then(setCat).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])

  async function search(text) {
    // letters, numbers and dashes only, so what's typed can't change the search itself
    const words = text.toUpperCase().split(/[^A-Z0-9.-]+/).filter(Boolean).slice(0, 5)
    if (!words.length) return
    setBusy('search'); setErr('')
    let r = supabase.from('supplier_stock').select('code, description, in_stock, qty')
    for (const w of words) r = r.or(`description.ilike.*${w}*,code.ilike.*${w}*`)
    const { data, error } = await r.order('description').limit(80)
    setBusy('')
    if (error) return setErr(error.message)
    setFound(data || [])
  }
  const start = item => { setErr(''); setMsg(null); setFound(null); setF({ ...BLANK, ...(item ? { product_id: item.id, name: item.name } : {}) }); setQ('') }
  const tick = r => set({ sizes: f.sizes.some(s => s.code === r.code) ? f.sizes.filter(s => s.code !== r.code) : [...f.sizes, { code: r.code, description: r.description, ...readSize(r.description), price: '' }] })
  const edit = (code, patch) => set({ sizes: f.sizes.map(s => s.code === code ? { ...s, ...patch } : s) })

  async function save(e) {
    e.preventDefault()
    if (!f.sizes.length) return setErr('Find the item on Cimac’s list and tick at least one size.')
    setBusy('save'); setErr(''); setMsg(null)
    try {
      const { photo, ...item } = f
      const r = await call('create', item)
      let note = ''
      if (photo) { setBusy('photo'); try { await sendPhoto(r.id, photo) } catch (x) { note = ` The photo didn't go on (${x.message}); add it below.` } }
      setF(null); setMsg({ text: `${r.name} is ready to check: ${r.sizes} sizes, ${r.out} out of stock. Customers can't see it until you press Publish.${note}` })
      await load(); onChanged?.()
    } catch (x) { setErr(x.message) }
    setBusy('')
  }
  async function act(action, p, ask) {
    if (!window.confirm(ask)) return
    setBusy(action + p.id); setErr(''); setMsg(null)
    try {
      const r = await call(action, { product_id: p.id })
      setMsg(action === 'publish' ? { text: `${r.name} is on the website.`, link: r.link } : { text: `${r.name} removed.` })
      await load(); onChanged?.()
    } catch (x) { setErr(x.message) }
    setBusy('')
  }
  async function addPhoto(p, file) {
    setBusy('photo' + p.id); setErr('')
    try { await sendPhoto(p.id, file); await load() } catch (x) { setErr(x.message) }
    setBusy('')
  }

  return (
    <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 10 }}>
      {!f && <button type="button" className="btn btn-sm btn-primary" disabled={!cat || !!busy} onClick={() => start()}>+ Add to website</button>}
      {msg && <div style={{ fontSize: 13, color: '#1D9E75', marginTop: 8 }}>{msg.text} {msg.link && <a href={msg.link} target="_blank" rel="noreferrer">See it</a>}</div>}

      {f && (
        <form onSubmit={save}>
          <b style={{ fontSize: 15 }}>{f.product_id ? `Set up ${f.name}` : 'New website item'}</b>
          <div className="field" style={{ marginTop: 10 }}><label>1. Find it on Cimac's list</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(q) } }} placeholder="Name or code, e.g. hand wrap" style={{ flex: 1, minWidth: 0 }} />
              <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => search(q)}>{busy === 'search' ? 'Looking…' : 'Find'}</button>
            </div>
          </div>
          {found && (found.length ? (
            <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10, marginBottom: 10 }}>
              {found.map(r => (
                <label key={r.code} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--border)', fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" style={{ width: 18, height: 18, flexShrink: 0 }} checked={f.sizes.some(s => s.code === r.code)} onChange={() => tick(r)} />
                  <span style={{ flex: 1, minWidth: 0 }}>{r.description}<br /><small style={{ color: 'var(--text-tertiary)' }}>{r.code}</small></span>
                  <small style={{ color: r.in_stock && r.qty > 0 ? 'var(--text-secondary)' : '#E24B4A' }}>{r.in_stock && r.qty > 0 ? r.qty : 'Out'}</small>
                </label>
              ))}
            </div>
          ) : <div className="stk-muted" style={{ fontSize: 13, marginBottom: 10 }}>Nothing on Cimac's list matches. Try fewer words.</div>)}
          {f.sizes.length > 0 && (
            <div className="field"><label>2. Check the colour and size customers will see</label>
              {f.sizes.map(s => (
                <div key={s.code} style={{ marginBottom: 8 }}>
                  <small style={{ color: 'var(--text-tertiary)' }}>{s.description}</small>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 6 }}>
                    <input value={s.colour} onChange={e => edit(s.code, { colour: e.target.value })} placeholder="Colour" aria-label={`Colour for ${s.code}`} style={{ minWidth: 0 }} />
                    <input value={s.size} onChange={e => edit(s.code, { size: e.target.value })} placeholder="Size" aria-label={`Size for ${s.code}`} style={{ minWidth: 0 }} />
                    <input value={s.price} onChange={e => edit(s.code, { price: e.target.value })} inputMode="decimal" placeholder={f.price ? `£${f.price}` : 'Price'} aria-label={`Price for ${s.code}, if different`} style={{ minWidth: 0 }} />
                    <button type="button" className="btn btn-sm" aria-label={`Take off ${s.code}`} onClick={() => tick(s)}>✕</button>
                  </div>
                </div>
              ))}
              <small className="stk-muted">Leave a price blank to use the main one below.</small>
            </div>
          )}
          <div className="field"><label>3. Price (£)</label><input required value={f.price} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="e.g. 28.99" onChange={e => set({ price: e.target.value.replace('£', '').trim() })} placeholder="28.99" /></div>
          {!f.product_id && <>
            <div className="field"><label>4. Name</label><input required maxLength={120} value={f.name} onChange={e => set({ name: e.target.value })} placeholder="e.g. Cimac Hand Wraps" /></div>
            <div className="field"><label>5. Category</label>
              <select required value={f.category_id} onChange={e => set({ category_id: e.target.value })}>
                <option value="">Choose…</option>
                {cat.categories.filter(c => c.name !== 'Uncategorized' && c.name !== 'Uncategorised').map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="new">New category…</option>
              </select>
              {f.category_id === 'new' && <input required maxLength={40} style={{ marginTop: 6 }} value={f.new_category} onChange={e => set({ new_category: e.target.value })} placeholder="Category name" />}
            </div>
            <div className="field"><label>6. Description</label><textarea rows={4} maxLength={4000} placeholder={'- Start each bullet point with a dash\n- One per line'} value={f.description} onChange={e => set({ description: e.target.value })} /></div>
            <div className="field"><label>7. Photo</label><input type="file" accept="image/*" onChange={e => set({ photo: e.target.files?.[0] || null })} /></div>
          </>}
          {err && <div style={{ fontSize: 13, color: '#E24B4A', marginBottom: 8 }}>{err}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" disabled={!!busy}>{busy === 'save' ? 'Adding…' : busy === 'photo' ? 'Adding photo…' : 'Save hidden'}</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => { setF(null); setErr('') }}>Cancel</button>
          </div>
        </form>
      )}
      {!f && err && <div style={{ fontSize: 13, color: '#E24B4A', marginTop: 8 }}>{err}</div>}

      {!f && cat?.drafts.length > 0 && <div style={{ marginTop: 12 }}><b style={{ fontSize: 14 }}>Hidden, waiting to be published</b>
        {cat.drafts.map(p => (
          <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 0' }}>
            {p.image ? <img src={p.image} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, background: '#fff' }} />
              : <label className="btn btn-sm" style={{ cursor: 'pointer' }}>{busy === 'photo' + p.id ? 'Adding…' : 'Add photo'}<input type="file" accept="image/*" style={{ display: 'none' }} disabled={!!busy} onChange={e => e.target.files?.[0] && addPhoto(p, e.target.files[0])} /></label>}
            <span style={{ flex: 1, minWidth: 120, fontSize: 14 }}>{p.name}</span>
            <button type="button" className="btn btn-sm btn-primary" disabled={!!busy} onClick={() => act('publish', p, `Put ${p.name} on krsportz.co.uk for customers to buy?${p.image ? '' : ' It has no photo yet.'}`)}>{busy === 'publish' + p.id ? 'Publishing…' : 'Publish'}</button>
            {p.kind === 'new' && <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => act('remove', p, `Remove ${p.name}? It was never shown to customers.`)}>Remove</button>}
          </div>
        ))}</div>}
      {!f && cat?.unfinished.length > 0 && <div style={{ marginTop: 12 }}><b style={{ fontSize: 14 }}>On the website but can't be bought</b>
        {cat.unfinished.map(p => (
          <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0' }}>
            {p.image && <img src={p.image} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 8, background: '#fff' }} />}
            <span style={{ flex: 1, fontSize: 14 }}>{p.name}</span>
            <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => start(p)}>Set up</button>
          </div>
        ))}</div>}
    </div>
  )
}
