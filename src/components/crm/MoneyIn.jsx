import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'

// 💷 Money in (admin): standing orders (from the uploaded bank statements -- the latest list each month, per venue),
// one-off bank payments (ad-hoc keywords), gradings / courses / Level Up (fee payments, after refunds) and kit
// sales -- by month, quarter or year, stacked bars + totals.
const SOURCES = [
  ['so', 'Standing orders', '#378ADD'],
  ['adhoc', 'One-off bank payments', '#0EA5A4'],
  ['fees', 'Gradings, courses & Level Up', '#8B5CF6'],
  ['kit', 'Kit sales', '#EF9F27'],
]
const money = n => '£' + Math.round(n).toLocaleString('en-GB')
const amountOf = a => { if (a == null) return 0; if (typeof a === 'number') return a; const n = parseFloat(String(a).replace(/[^0-9.-]/g, '')); return isNaN(n) ? 0 : n }
const keyFor = (d, view) => {
  const y = d.getFullYear(), m = d.getMonth()
  return view === 'year' ? `${y}` : view === 'quarter' ? `${y} Q${Math.floor(m / 3) + 1}` : `${y}-${String(m + 1).padStart(2, '0')}`
}
const labelFor = (k, view) => view === 'month' ? new Date(k + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) : k

export default function MoneyIn({ adhocKeywords = [] }) {
  const [view, setView] = useState('month')
  const [rows, setRows] = useState(null)   // [{ at: Date, src, amount }]
  const [venue, setVenue] = useState('all')
  useEffect(() => {
    (async () => {
      const since = new Date(); since.setFullYear(since.getFullYear() - 5)
      const [so, fp, ks] = await Promise.all([
        supabase.from('standing_order_uploads').select('uploaded_at, venue, payments').gte('uploaded_at', since.toISOString()).order('uploaded_at', { ascending: false }),
        supabase.from('fee_payments').select('created_at, amount').gte('created_at', since.toISOString()),
        supabase.from('stock_sales').select('sold_at, total, refunded_at').gte('sold_at', since.toISOString()),
      ])
      const out = []
      // one statement per venue per month: the latest upload (re-uploads of the same month don't double-count)
      const seen = new Set()
      ;(so.data || []).forEach(u => {
        const d = new Date(u.uploaded_at), k = `${u.venue || 'kr-centre'}|${keyFor(d, 'month')}`
        if (seen.has(k)) return; seen.add(k)
        const kws = adhocKeywords.map(w => String(w).toLowerCase()).filter(Boolean)
        ;(u.payments || []).forEach(p => {
          const amt = amountOf(p.amount); if (!amt) return
          const text = `${p.name || ''} ${JSON.stringify(p.raw || {})}`.toLowerCase()
          out.push({ at: d, src: kws.some(w => text.includes(w)) ? 'adhoc' : 'so', amount: amt, venue: u.venue || 'kr-centre' })
        })
      })
      ;(fp.data || []).forEach(p => out.push({ at: new Date(p.created_at), src: 'fees', amount: Number(p.amount) || 0 }))
      ;(ks.data || []).forEach(s => { if (!s.refunded_at) out.push({ at: new Date(s.sold_at), src: 'kit', amount: Number(s.total) || 0 }) })
      setRows(out)
    })()
  }, [adhocKeywords.join('|')])

  const buckets = useMemo(() => {
    if (!rows) return []
    const n = view === 'month' ? 12 : view === 'quarter' ? 8 : 5
    const keys = []
    const d = new Date(); d.setDate(1)
    for (let i = 0; i < n; i++) {
      const k = keyFor(d, view); if (!keys.includes(k)) keys.unshift(k)
      if (view === 'month') d.setMonth(d.getMonth() - 1); else if (view === 'quarter') d.setMonth(d.getMonth() - 3); else d.setFullYear(d.getFullYear() - 1)
    }
    const m = Object.fromEntries(keys.map(k => [k, { so: 0, adhoc: 0, fees: 0, kit: 0 }]))
    rows.forEach(r => { if (venue !== 'all' && r.venue && r.venue !== venue) return; if (venue !== 'all' && !r.venue) return; const k = keyFor(r.at, view); if (m[k]) m[k][r.src] += r.amount })
    return keys.map(k => ({ k, ...m[k], total: SOURCES.reduce((t, [s]) => t + m[k][s], 0) }))
  }, [rows, view, venue])
  const max = Math.max(1, ...buckets.map(b => b.total))
  const cur = buckets[buckets.length - 1], prev = buckets[buckets.length - 2]
  const pill = on => ({ padding: '6px 14px', borderRadius: 20, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)', minHeight: 36, fontWeight: 600,
    border: `1px solid ${on ? '#1D9E75' : 'var(--border)'}`, background: on ? '#1D9E7518' : 'transparent', color: on ? '#1D9E75' : 'var(--text)' })

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, flex: 1, margin: 0 }}>Money in</h3>
        {[['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Annual']].map(([v, l]) => <button key={v} type="button" style={pill(view === v)} onClick={() => setView(v)}>{l}</button>)}
        <select value={venue} onChange={e => setVenue(e.target.value)} aria-label="Venue" style={{ fontSize: 13 }}>
          <option value="all">All money</option><option value="kr-centre">KR Centre statements</option><option value="derby-moore">Derby Moore statements</option><option value="moorways">Moorways statements</option>
        </select>
      </div>
      {!rows ? <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</p> : (
        <>
          {cur && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 26, fontWeight: 800, color: '#1D9E75' }}>{money(cur.total)}</span>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{labelFor(cur.k, view)}{view === 'month' ? ' so far' : ''}</span>
              {prev && prev.total > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: cur.total >= prev.total ? '#1D9E75' : '#E24B4A' }}>{cur.total >= prev.total ? '▲' : '▼'} {Math.abs(Math.round((cur.total - prev.total) / prev.total * 100))}% vs {labelFor(prev.k, view)}</span>}
            </div>
          )}
          {/* stacked bars */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 180, padding: '0 2px', borderBottom: '1px solid var(--border)' }}>
            {buckets.map(b => (
              <div key={b.k} title={`${labelFor(b.k, view)}: ${money(b.total)}`} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
                <div style={{ fontSize: 9, textAlign: 'center', color: 'var(--text-tertiary)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden' }}>{b.total ? money(b.total) : ''}</div>
                {SOURCES.slice().reverse().map(([s, , c]) => b[s] > 0 && <div key={s} style={{ height: `${(b[s] / max) * 150}px`, background: c, minHeight: 2 }} />)}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, padding: '4px 2px 0' }}>
            {buckets.map(b => <div key={b.k} style={{ flex: 1, minWidth: 0, fontSize: 10, textAlign: 'center', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden' }}>{labelFor(b.k, view)}</div>)}
          </div>
          {/* key + totals for the period shown */}
          <div style={{ marginTop: 12 }}>
            {SOURCES.map(([s, l, c]) => {
              const t = buckets.reduce((n, b) => n + b[s], 0)
              return (
                <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '4px 0', borderTop: '1px solid var(--border)' }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: c, flexShrink: 0 }} /><span style={{ flex: 1 }}>{l}</span><b>{money(t)}</b>
                </div>
              )
            })}
            <div style={{ display: 'flex', fontSize: 13, padding: '6px 0 0', borderTop: '1px solid var(--border-strong)', fontWeight: 800 }}>
              <span style={{ flex: 1 }}>Total ({labelFor(buckets[0]?.k || '', view)} – {labelFor(cur?.k || '', view)})</span><span>{money(buckets.reduce((n, b) => n + b.total, 0))}</span>
            </div>
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Standing orders come from the bank statements you upload here (the latest one each month, per venue). Gradings, courses, Level Up and kit come from Sell, after refunds.</p>
        </>
      )}
    </div>
  )
}
