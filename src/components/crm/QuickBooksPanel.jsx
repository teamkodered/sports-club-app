import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 📒 QuickBooks -> Standing orders (admins only). Read-only: the app only reads money-in QuickBooks
// has already added from the bank feed; it never changes anything in QuickBooks.
const VENUES = [['', "Don't import"], ['kr-centre', 'KR Centre (PKA)'], ['krba', 'KRBA boxing'], ['derby-moore', 'Derby Moore'], ['moorways', 'Moorways']]
const when = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never'

async function call(action, extra = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/.netlify/functions/quickbooks', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` }, body: JSON.stringify({ action, ...extra }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`)
  return j
}

export default function QuickBooksPanel({ onSynced }) {
  const [st, setSt] = useState(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('qb')
    return q === 'connected' ? '✓ QuickBooks connected -- choose which bank account is which venue below.' : q === 'expired' ? 'That link ran out -- press Connect QuickBooks again.' : q === 'cancelled' ? 'Connecting was cancelled.' : q === 'failed' ? "Couldn't connect to QuickBooks -- try again." : ''
  })
  const [open, setOpen] = useState(() => !!new URLSearchParams(window.location.search).get('qb'))

  async function load() { try { setSt(await call('status')) } catch (e) { setSt({ error: e.message }) } }
  useEffect(() => {
    load()
    if (new URLSearchParams(window.location.search).get('qb')) { const u = new URL(window.location.href); u.searchParams.delete('qb'); window.history.replaceState(null, '', u) }
  }, [])

  async function act(action, extra, label) {
    setBusy(action); setMsg('')
    try {
      const r = await call(action, extra)
      if (action === 'connect') { window.location.href = r.url; return }
      if (action === 'sync') { setMsg(r.note ? r.note : `✓ Checked -- ${r.posted || 0} new payment${r.posted === 1 ? '' : 's'} added to Standing orders.`); onSynced?.() }
      else if (label) setMsg(label)
      await load()
    } catch (e) { setMsg(e.message) }
    setBusy('')
  }

  if (!st) return null
  const chosen = (st.accounts || []).filter(a => a.venue).length
  const b = { minHeight: 40, padding: '0 14px', borderRadius: 20, border: '1px solid var(--border-strong, #3A434C)', background: 'transparent', color: 'var(--text)', fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)' }
  const primary = { ...b, background: '#2CA01C', borderColor: '#2CA01C', color: '#fff' }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <button type="button" onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'none', border: 0, padding: 0, color: 'var(--text)', cursor: 'pointer', fontFamily: 'var(--font-sans)', textAlign: 'left' }}>
        <span style={{ fontSize: 18 }}>📒</span>
        <b style={{ flex: 1, fontSize: 15 }}>QuickBooks auto-import</b>
        <span style={{ fontSize: 12, fontWeight: 700, color: st.connected ? (st.last_error ? '#E24B4A' : '#1D9E75') : 'var(--text-tertiary)' }}>
          {st.connected ? (st.last_error ? '● Needs attention' : `● On · ${chosen} account${chosen === 1 ? '' : 's'}`) : '● Off'}</span>
        <span style={{ color: 'var(--text-tertiary)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {msg && <div style={{ fontSize: 13, marginTop: 10, color: msg.startsWith('✓') ? '#1D9E75' : '#EF9F27' }}>{msg}</div>}
      {open && (
        <div style={{ marginTop: 12 }}>
          {st.error ? <div style={{ fontSize: 13, color: '#E24B4A' }}>{st.error}</div>
            : !st.configured ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Not set up yet: the QuickBooks app keys (<code>QB_CLIENT_ID</code> and <code>QB_CLIENT_SECRET</code>) need adding in Netlify first.
              </div>
            ) : !st.connected ? (
              <>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 10px', lineHeight: 1.5 }}>
                  Every morning, money-in that QuickBooks has <b>added</b> from your NatWest feed comes into Standing orders here, matched the same way as an uploaded statement.
                  Read-only -- nothing in QuickBooks is changed.
                </p>
                <button type="button" style={primary} disabled={!!busy} onClick={() => act('connect')}>{busy === 'connect' ? 'Opening…' : 'Connect QuickBooks'}</button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                  Connected to <b style={{ color: 'var(--text)' }}>{st.company || 'QuickBooks'}</b> · last checked {when(st.last_sync_at)}
                  {st.last_error && <div style={{ color: '#E24B4A', marginTop: 4 }}>{st.last_error}</div>}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Which bank account is which?</div>
                {(st.accounts || []).length === 0 && <div style={{ fontSize: 13, color: 'var(--text-tertiary)', marginBottom: 8 }}>No bank accounts found -- press Refresh accounts.</div>}
                {(st.accounts || []).map(a => (
                  <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: '1px solid var(--border)' }}>
                    <span style={{ flex: 1, fontSize: 14 }}>{a.name}{a.acct_num ? <span style={{ color: 'var(--text-tertiary)' }}> ··{a.acct_num}</span> : null}</span>
                    <select value={a.venue || ''} disabled={!!busy} onChange={ev => act('set_venue', { id: a.id, venue: ev.target.value || null })} style={{ maxWidth: 170 }}>
                      {VENUES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Bring in payments from</span>
                  <input type="date" value={st.sync_from || ''} disabled={!!busy} onChange={ev => ev.target.value && act('set_from', { date: ev.target.value }, '✓ Saved -- press Check now to pull from that date.')} />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" style={primary} disabled={!!busy || !chosen} onClick={() => act('sync')}>{busy === 'sync' ? 'Checking…' : '↻ Check now'}</button>
                  <button type="button" style={b} disabled={!!busy} onClick={() => act('accounts', {}, '✓ Accounts refreshed.')}>{busy === 'accounts' ? 'Refreshing…' : 'Refresh accounts'}</button>
                  <button type="button" style={b} disabled={!!busy} onClick={() => { if (confirm('Disconnect QuickBooks? Payments already brought in stay.')) act('disconnect', {}, 'Disconnected.') }}>Disconnect</button>
                </div>
                <details style={{ marginTop: 12, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Some payments missing?</summary>
                  QuickBooks only shares payments once they're <b>added</b> -- ones still in <b>For review</b> can't be read. In QuickBooks go to
                  <b> Transactions → Bank transactions → Rules → New rule</b>: money in, Description <i>contains</i> e.g. <i>S/O</i> or <i>STO</i>,
                  set the category (e.g. Membership income) and tick <b>Automatically confirm / add</b>. Do one per bank account. New lists appear here as
                  <b> 📒 QuickBooks · Month</b>, checked every morning.
                </details>
              </>
            )}
        </div>
      )}
    </div>
  )
}
