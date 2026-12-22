import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

import WebShopAdd from './WebShopAdd.jsx'
import WebShopEdit from './WebShopEdit.jsx'

// 🌐 krsportz.co.uk: what Cimac's latest list means for each size on the website, and the button that updates it.
// Preview = the website is left alone until "Update" is pressed; Live = every new list updates it by itself.
export async function call(action, extra = {}) {
  const { data: sd } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/shop-stock', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sd?.session?.access_token}` }, body: JSON.stringify({ action, ...extra }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Something went wrong (${r.status})`)
  return j
}
const day = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : null

export default function WebShopCard({ listDate, onSupplierChanged }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)   // product id being edited
  const [form, setForm] = useState(null)   // { email_password, wc_key, wc_secret } while connecting; never kept after saving
  const load = () => call('status').then(x => { setD(x); setErr('') }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [listDate])
  const products = useMemo(() => {
    const m = new Map()
    for (const s of d?.sizes || []) { if (!m.has(s.product_id)) m.set(s.product_id, { id: s.product_id, name: s.product, sizes: [] }); m.get(s.product_id).sizes.push(s) }
    return [...m.values()]
  }, [d])
  async function run(key, fn) {
    setBusy(key); setMsg(''); setErr('')
    try { setMsg(await fn()); await load() } catch (e) { setErr(e.message) }
    setBusy('')
  }
  const result = r => `${r.updated} sizes updated on the website, ${r.out} out of stock.${r.failed?.length ? ` Not updated: ${r.failed.join('; ')}` : ''}`
  const push = p => {
    const n = p ? p.sizes.filter(s => s.target !== null).length : d.sizes.filter(s => s.target !== null).length
    if (!window.confirm(`Update ${n} sizes ${p ? `of ${p.name} ` : ''}on krsportz.co.uk now?`)) return
    run(p ? `p${p.id}` : 'all', async () => result(await call('push', p ? { product_id: p.id } : {})))
  }
  const undo = p => {
    if (!window.confirm(`Put every size of ${p.name} back to "in stock" on the website, with no stock tracking?`)) return
    run(`p${p.id}`, async () => { const r = await call('push', { product_id: p.id, undo: true }); return `${r.updated} sizes put back to in stock.${r.failed?.length ? ` Not updated: ${r.failed.join('; ')}` : ''}` })
  }
  const toggle = () => {
    const live = d.mode === 'live'
    if (!live && !window.confirm('Go live? Every new Cimac list will then update krsportz.co.uk by itself.')) return
    run('mode', async () => { await call('set', { mode: live ? 'preview' : 'live' }); return live ? 'Preview: the website is left alone.' : 'Live: the next Cimac list will update the website. Press "Update website now" to do it today.' })
  }
  if (!d) return <div className="card stk-item"><b>krsportz.co.uk</b><div className="stk-muted">{err || 'Loading…'}</div></div>
  const outs = d.sizes.filter(s => s.target === 0).length
  const ready = d.connected.website
  return (
    <div className="card stk-item">
      <div className="stk-item-head"><b>krsportz.co.uk</b><button type="button" className={`btn btn-sm${d.mode === 'live' ? ' btn-primary' : ''}`} disabled={!!busy || !ready} onClick={toggle}>{d.mode === 'live' ? 'Live' : 'Preview'}</button></div>
      <div style={{ fontSize: 13, margin: '6px 0' }}><b>{outs}</b> of {d.sizes.length} sizes should be out of stock. The website stops selling at {d.margin} left at Cimac.</div>
      <div className="stk-muted" style={{ fontSize: 12 }}>
        {d.state.last_email_at ? `Last emailed list: ${day(d.state.last_email_at)}` : 'No emailed list read yet'}{d.state.last_push ? ` · website updated ${day(d.state.last_push.at)}` : ' · website not updated yet'}
      </div>
      {(!d.connected.email || !ready) && <div style={{ fontSize: 12, marginTop: 6, color: '#E24B4A' }}>Still to connect: {[!d.connected.email && 'shop mailbox', !ready && 'website'].filter(Boolean).join(' and ')}.</div>}
      {form && (
        <form autoComplete="off" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); run('connect', async () => { const r = await call('connect', form); setForm(null); return `Connected: ${[r.email && 'shop mailbox', r.website && 'website'].filter(Boolean).join(' and ')}.` }) }}>
          {[['wc_key', 'Consumer key (starts ck_)'], ['wc_secret', 'Consumer secret (starts cs_)'], ['email_password', 'Gmail app password (16 letters)']].map(([k, l]) => (
            <div className="field" key={k}><label>{l}</label><input type="password" autoComplete="new-password" value={form[k]} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} /></div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}><button className="btn btn-sm btn-primary" disabled={!!busy}>{busy === 'connect' ? 'Testing…' : 'Test and save'}</button><button type="button" className="btn btn-sm" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
        {!form && <button className="btn btn-sm" disabled={!!busy} onClick={() => setForm({ email_password: '', wc_key: '', wc_secret: '' })}>{d.connected.email && ready ? 'Change login' : 'Connect'}</button>}
        <button className="btn btn-sm" onClick={() => setOpen(o => !o)}>{open ? 'Hide items' : 'Items & editing'}</button>
        <button className="btn btn-sm" disabled={!!busy || !d.connected.email} onClick={() => run('check', async () => { const r = await call('check'); if (r.new_list) onSupplierChanged?.(); return r.new_list ? `New list loaded: ${r.lines} lines.${r.pushed ? ' ' + result(r.pushed) : ''}` : 'No new Cimac list in the mailbox.' })}>{busy === 'check' ? 'Checking…' : 'Check email now'}</button>
        <button className="btn btn-sm" disabled={!!busy || !ready} onClick={() => push(null)}>{busy === 'all' ? 'Updating…' : 'Update website now'}</button>
      </div>
      {msg && <div style={{ fontSize: 13, color: '#1D9E75' }}>{msg}</div>}
      {(err || d.state.last_error) && <div style={{ fontSize: 13, color: '#E24B4A' }}>{err || d.state.last_error}</div>}
      {ready && <WebShopAdd onChanged={load} />}
      {open && products.map(p => (
        <div key={p.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
          <div className="stk-row" style={{ marginBottom: 6 }}><b style={{ fontSize: 14 }}>{p.name}</b>
            <span style={{ display: 'flex', gap: 6 }}>
              {editing !== p.id && <button className="btn btn-sm" disabled={!!busy || !ready} onClick={() => setEditing(p.id)}>Edit</button>}
              {p.sizes.some(s => s.pushed_qty != null) && <button className="btn btn-sm" disabled={!!busy || !ready} onClick={() => undo(p)}>Undo</button>}
              <button className="btn btn-sm" disabled={!!busy || !ready} onClick={() => push(p)}>{busy === `p${p.id}` ? 'Updating…' : 'Update stock'}</button>
            </span></div>
          {editing === p.id && <WebShopEdit productId={p.id} onClose={() => setEditing(null)} onSaved={load} />}
          <div className="stk-vars">{p.sizes.map(s => (
            <div key={s.variation_id} className={`stk-var${s.target === 0 ? ' low' : ''}`} style={{ cursor: 'default' }}>
              <span>{s.option}</span><b style={{ fontSize: 13 }}>{s.target === null ? 'Not linked' : s.target === 0 ? 'Out' : 'In stock'}</b>
              <small style={{ display: 'block', fontSize: 10, color: 'var(--text-tertiary)' }}>{s.cimac ? `Cimac: ${s.cimac.in_stock ? s.cimac.qty : 0}` : "Not on Cimac's list"}</small>
            </div>
          ))}</div>
        </div>
      ))}
    </div>
  )
}
