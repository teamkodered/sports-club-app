import { useEffect, useState } from 'react'
import { call } from './WebShopCard.jsx'
import { sendPhoto } from './WebShopAdd.jsx'

// ✏️ Change an item already on krsportz.co.uk: price, sale price, name, wording and photos.
// Saves straight to the live shop, so the confirm box spells out every price change first.
const same = (a, b) => Number(a || 0) === Number(b || 0)
const pounds = v => `£${Number(v).toFixed(2)}`

export default function WebShopEdit({ productId, onClose, onSaved }) {
  const [was, setWas] = useState(null)   // as it is on the website
  const [f, setF] = useState(null)
  const [all, setAll] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState(null)
  const load = async () => { const x = await call('item', { product_id: productId }); setWas(x); setF({ name: x.name, wording: x.wording, sizes: x.sizes, images: x.images }) }
  useEffect(() => { load().catch(e => setErr(e.message)) }, [productId])   // eslint-disable-line react-hooks/exhaustive-deps
  const size = (id, patch) => setF(x => ({ ...x, sizes: x.sizes.map(s => s.id === id ? { ...s, ...patch } : s) }))
  const price = v => v.replace('£', '').trim()

  async function save(e) {
    e.preventDefault()
    const old = Object.fromEntries(was.sizes.map(s => [s.id, s]))
    const prices = f.sizes.filter(s => !same(s.price, old[s.id].price) || !same(s.sale, old[s.id].sale))
    const ids = l => l.map(i => i.id).join()
    const patch = {}
    if (f.name.trim() !== was.name) patch.name = f.name
    if (f.wording !== was.wording) patch.wording = f.wording
    if (ids(f.images) !== ids(was.images)) patch.images = f.images.map(i => i.id)
    if (prices.length) patch.prices = prices.map(({ id, price, sale }) => ({ id, price, sale }))
    if (!Object.keys(patch).length) return setErr('Nothing has been changed.')
    const show = s => pounds(s.price) + (Number(s.sale) ? ` (sale ${pounds(s.sale)})` : '')
    const lines = [...prices.slice(0, 12).map(s => `${s.option}: ${show(old[s.id])} to ${show(s)}`), prices.length > 12 && `and ${prices.length - 12} more prices`,
      patch.name !== undefined && 'New name', patch.wording !== undefined && 'New wording', patch.images && 'Photos'].filter(Boolean)
    if (!window.confirm(`Change this on krsportz.co.uk now? Customers will see it straight away.\n\n${lines.join('\n')}`)) return
    setBusy('save'); setErr(''); setMsg(null)
    try { const r = await call('edit', { product_id: productId, ...patch }); setMsg(r); setAll(''); await load(); onSaved?.() } catch (x) { setErr(x.message) }
    setBusy('')
  }
  async function add(file) {
    if (!window.confirm('Add this photo to the live website now?')) return
    setBusy('photo'); setErr('')
    // keep anything typed but not saved yet: only the photos are read back
    try { await sendPhoto(productId, file); const x = await call('item', { product_id: productId }); setWas(w => ({ ...w, images: x.images })); setF(v => ({ ...v, images: x.images })) } catch (x) { setErr(x.message) }
    setBusy('')
  }

  if (!f) return <div className="stk-muted" style={{ fontSize: 13, margin: '8px 0' }}>{err || 'Loading from the website…'}</div>
  const box = { minWidth: 0, width: '100%' }
  return (
    <form onSubmit={save} style={{ margin: '8px 0 14px', padding: 12, borderRadius: 10, background: 'var(--bg-secondary)' }}>
      <div className="field"><label>Prices (£)</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 6, alignItems: 'center', fontSize: 13 }}>
          <span /><span>Price</span><span>Sale price</span>
          {f.sizes.length > 1 && <><b>All sizes</b>
            <input inputMode="decimal" style={box} value={all} placeholder="Set all" aria-label="Price for every size" onChange={e => { const v = price(e.target.value); setAll(v); if (v) setF(x => ({ ...x, sizes: x.sizes.map(s => ({ ...s, price: v })) })) }} />
            <button type="button" className="btn btn-sm" onClick={() => setF(x => ({ ...x, sizes: x.sizes.map(s => ({ ...s, sale: '' })) }))}>End sale</button></>}
          {f.sizes.map(s => <div key={s.id} style={{ display: 'contents' }}>
            <span>{s.option}</span>
            <input required inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="e.g. 28.99" style={box} value={s.price} aria-label={`Price, ${s.option}`} onChange={e => size(s.id, { price: price(e.target.value) })} />
            <input inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="e.g. 24.99, or leave blank" style={box} value={s.sale} placeholder="None" aria-label={`Sale price, ${s.option}`} onChange={e => size(s.id, { sale: price(e.target.value) })} />
          </div>)}
        </div>
      </div>
      <div className="field"><label>Name</label><input required maxLength={120} value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} /></div>
      <div className="field"><label>Wording</label>
        {was.wording === null ? <small className="stk-muted">This wording has links in it, so it can only be changed in WordPress.</small>
          : <><textarea rows={6} maxLength={4000} value={f.wording} onChange={e => setF(x => ({ ...x, wording: e.target.value }))} /><small className="stk-muted">Start a line with - for a bullet point.</small></>}
      </div>
      <div className="field"><label>Photos (the first one is the main photo)</label>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {f.images.map((i, n) => (
            <div key={i.id} style={{ width: 84, textAlign: 'center' }}>
              <img src={i.src} alt={`Photo ${n + 1}`} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8, background: '#fff', display: 'block', marginBottom: 4 }} />
              {n > 0 ? <button type="button" className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 4 }} onClick={() => setF(x => ({ ...x, images: [i, ...x.images.filter(y => y.id !== i.id)] }))}>Make main</button> : <div style={{ fontSize: 12, marginBottom: 4 }}>Main</div>}
              {f.images.length > 1 && <button type="button" className="btn btn-sm" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setF(x => ({ ...x, images: x.images.filter(y => y.id !== i.id) }))}>Take off</button>}
            </div>
          ))}
          <label className="btn btn-sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>{busy === 'photo' ? 'Adding…' : '+ Photo'}<input type="file" accept="image/*" style={{ display: 'none' }} disabled={!!busy} onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) add(x) }} /></label>
        </div>
      </div>
      {err && <div style={{ fontSize: 13, color: '#E24B4A', marginBottom: 8 }}>{err}</div>}
      {msg && <div style={{ fontSize: 13, color: '#1D9E75', marginBottom: 8 }}>Saved on the website. <a href={msg.link} target="_blank" rel="noreferrer">See it</a></div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary" disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save to website'}</button>
        <button type="button" className="btn" disabled={!!busy} onClick={onClose}>Close</button>
      </div>
    </form>
  )
}
