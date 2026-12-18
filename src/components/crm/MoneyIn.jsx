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
const num = a => { if (a == null || a === '') return NaN; if (typeof a === 'number') return a; return parseFloat(String(a).replace(/[£,\s]/g, '')) }
// a payment's money: from a "paid in / credit / amount / value" column of the statement row (never a balance,
// account number, sort code or date); anything over £2,000 for one payment is treated as a misread and left out
const MAX_ONE = 2000
function amountOfPayment(p) {
  const raw = p.raw || {}
  const keys = Object.keys(raw)
  const pick = re => keys.find(k => re.test(k) && !/balance|account|sort|date|ref|number|no\.?$/i.test(k))
  // NatWest exports come two ways: "Amount" (money in only), or "Received" + "Spent" columns
  const k = pick(/received|paid\s*in|money\s*in|credit|^in$/i) || pick(/amount|value/i)
  const outKey = keys.find(x => /^spent$|paid\s*out|debit|money\s*out/i.test(x))
  if (k == null && outKey && String(raw[outKey] || '').trim()) return 0   // money going out
  // a Received / Amount column that's empty on this line = nothing came in (don't fall back to another column)
  let n = k != null ? num(raw[k]) : num(p.amount)
  if (isNaN(n) || n <= 0 || n > MAX_ONE) return 0
  return Math.round(n * 100) / 100
}
const keyFor = (d, view) => {
  const y = d.getFullYear(), m = d.getMonth()
  return view === 'year' ? `${y}` : view === 'quarter' ? `${y} Q${Math.floor(m / 3) + 1}` : `${y}-${String(m + 1).padStart(2, '0')}`
}
const labelFor = (k, view) => view === 'month' ? new Date(k + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) : k

// the date on a statement line (Excel date number, 02/09/2026, 2026-09-02 or "2 Sep 2026"), or null
function lineDate(p, usDates = false) {
  const raw = p.raw || {}
  const k = Object.keys(raw).find(x => /date/i.test(x))
  if (!k) return null
  const v = raw[k]
  if (typeof v === 'number' && v > 30000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); d.converted = true; return d }   // Excel serial
  const t = String(v || '').trim()
  let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    if (usDates) return new Date(y, +m[1] - 1, +m[2], 12)   // US m/d (xlsx exports)
    return new Date(y, +m[2] - 1, +m[1], 12)
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3], 12); d.converted = true; return d }
  const d = new Date(t)
  if (isNaN(d)) return null
  d.converted = true
  return d
}

export default function MoneyIn({ adhocKeywords = [] }) {
  const [view, setView] = useState('month')
  const [rows, setRows] = useState(null)   // [{ at: Date, src, amount }]
  const [venue, setVenue] = useState('all')
  const [soMode, setSoMode] = useState(() => localStorage.getItem('kc_moneyin_somode') || 'statement')   // 'statement' | 'paid'
  useEffect(() => { try { localStorage.setItem('kc_moneyin_somode', soMode) } catch { /* */ } }, [soMode])
  const useRow = r => !(r.byPaid && soMode !== 'paid') && !(r.bySt && soMode !== 'statement')
  const [pickMonth, setPickMonth] = useState('')   // 'YYYY-MM' -- that month's breakdown
  const [incl, setIncl] = useState(() => { try { return JSON.parse(localStorage.getItem('kc_moneyin_incl')) || { so: true, adhoc: true, fees: false, kit: true } } catch { return { so: true, adhoc: true, fees: false, kit: true } } })
  useEffect(() => { try { localStorage.setItem('kc_moneyin_incl', JSON.stringify(incl)) } catch { /* */ } }, [incl])
  const on = SOURCES.filter(([s]) => incl[s])
  useEffect(() => {
    (async () => {
      const since = new Date(); since.setFullYear(since.getFullYear() - 5)
      const [so, fp, ks] = await Promise.all([
        supabase.from('standing_order_uploads').select('*').gte('uploaded_at', since.toISOString()).order('uploaded_at', { ascending: false }),
        supabase.from('fee_payments').select('created_at, amount').gte('created_at', since.toISOString()),
        supabase.from('stock_sales').select('sold_at, total, refunded_at').gte('sold_at', since.toISOString()),
      ])
      const out = []
      // Where the money lands:
      //  1. a statement marked "for <month>" (Past lists) -> all its lines in that month;
      //  2. otherwise each line by its own date -- the CSV import can read 03/11 as 11 March, so a date that
      //     doesn't sit within the two months before the upload is tried the other way round (3 Nov);
      //  3. no usable date -> the month it was uploaded.
      // The same line in several uploads (NatWest exports overlap) counts once.
      const kws = adhocKeywords.map(w => String(w).toLowerCase()).filter(Boolean)
      const seen = new Set()
      // 📒 months QuickBooks brings in (per venue): those come from QuickBooks, not also from an uploaded statement
      const fed = new Set((so.data || []).filter(u => u.source === 'quickbooks' && u.statement_month).map(u => `${u.venue || 'kr-centre'}|${u.statement_month}`))
      ;[...(so.data || [])].sort((a, b) => (b.source === 'quickbooks') - (a.source === 'quickbooks')).forEach(u => {
        const venueOf = u.venue || 'kr-centre', up = new Date(u.uploaded_at)
        const fits = d => d && d <= new Date(up.getTime() + 2 * 864e5) && d >= new Date(up.getTime() - 75 * 864e5)
        ;(u.payments || []).forEach(p => {
          const amt = amountOfPayment(p); if (!amt) return
          const text = `${p.name || ''} ${JSON.stringify(p.raw || {})}`.toLowerCase()
          let d = lineDate(p, /\.xlsx?$/i.test(u.filename || ''))
          // A CSV date the importer already turned into a date was read the American way whenever the day was 12
          // or under (UK 10/09 -> 9 Oct): swap those back. Dates over the 12th stayed as UK text and are right.
          if (d && d.converted && /\.csv$/i.test(u.filename || '') && d.getDate() <= 12) d = new Date(d.getFullYear(), d.getDate() - 1, d.getMonth() + 1, 12)
          else if (d && !fits(d) && d.getDate() <= 12) { const sw = new Date(d.getFullYear(), d.getDate() - 1, d.getMonth() + 1, 12); if (fits(sw)) d = sw }
          const dayKey = d && fits(d) ? d.toISOString().slice(0, 10) : null
          const id = `${venueOf}|${dayKey || keyFor(up, 'month')}|${String(p.name || '').toLowerCase().trim()}|${amt}`
          if (seen.has(id)) return; seen.add(id)
          const at = u.statement_month ? new Date(u.statement_month + '-15T12:00:00') : dayKey ? d : up
          if (u.source !== 'quickbooks' && fed.has(`${venueOf}|${keyFor(at, 'month')}`)) return
          out.push({ at, src: kws.some(w => text.includes(w)) ? 'adhoc' : 'so', amount: amt, venue: venueOf, byPaid: true })
        })
      })
      // "by statement": each statement's total in the month it's FOR (set under Past lists, else upload month),
      // the fullest one per venue per month
      const bestSt = {}
      ;(so.data || []).forEach(u => {
        const venueOf = u.venue || 'kr-centre'
        const d = u.statement_month ? new Date(u.statement_month + '-15T12:00:00') : new Date(u.uploaded_at)
        const lines = (u.payments || []).map(p => { const amt = amountOfPayment(p), text = `${p.name || ''} ${JSON.stringify(p.raw || {})}`.toLowerCase(); return { amt, src: kws.some(w => text.includes(w)) ? 'adhoc' : 'so' } }).filter(x => x.amt)
        const k = `${venueOf}|${keyFor(d, 'month')}`, total = lines.reduce((n, x) => n + x.amt, 0)
        if (!bestSt[k] || total > bestSt[k].total) bestSt[k] = { d, venue: venueOf, lines, total }
      })
      Object.values(bestSt).forEach(b => b.lines.forEach(x => out.push({ at: b.d, src: x.src, amount: x.amt, venue: b.venue, bySt: true })))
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
    rows.forEach(r => { if (!useRow(r)) return; if (venue !== 'all' && r.venue && r.venue !== venue) return; if (venue !== 'all' && !r.venue) return; const k = keyFor(r.at, view); if (m[k]) m[k][r.src] += r.amount })
    return keys.map(k => ({ k, ...m[k], total: SOURCES.reduce((t, [s]) => t + (incl[s] ? m[k][s] : 0), 0) }))
  }, [rows, view, venue, incl, soMode])
  const max = Math.max(1, ...buckets.map(b => b.total))
  const monthSums = useMemo(() => {
    if (!rows || !pickMonth) return null
    const t = { so: 0, adhoc: 0, fees: 0, kit: 0 }
    rows.forEach(r => { if (!useRow(r)) return; if ((venue !== 'all' && r.venue !== venue)) return; if (keyFor(r.at, 'month') === pickMonth) t[r.src] += r.amount })
    return t
  }, [rows, pickMonth, venue, soMode])
  const cur = buckets[buckets.length - 1], prev = buckets[buckets.length - 2]
  const pill = on => ({ padding: '6px 14px', borderRadius: 20, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-sans)', minHeight: 36, fontWeight: 600,
    border: `1px solid ${on ? '#1D9E75' : 'var(--border)'}`, background: on ? '#1D9E7518' : 'transparent', color: on ? '#1D9E75' : 'var(--text)' })

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, flex: 1, margin: 0 }}>Money in</h3>
        {/* one pill: press to step Monthly → Quarterly → Annual */}
        {(() => { const V = [['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Annual']], i = Math.max(0, V.findIndex(x => x[0] === view))
          return <button type="button" style={pill(true)} title="Press for the next view" onClick={() => setView(V[(i + 1) % V.length][0])}>{V[i][1]} ↻</button> })()}
        <select value={venue} onChange={e => setVenue(e.target.value)} aria-label="Venue" style={{ fontSize: 13 }}>
          <option value="all">All money</option><option value="kr-centre">KR Centre (PKA) statements</option><option value="krba">KRBA statements</option><option value="derby-moore">Derby Moore statements</option><option value="moorways">Moorways statements</option>
        </select>
        <select value={soMode} onChange={e => setSoMode(e.target.value)} aria-label="How standing orders are counted" style={{ fontSize: 13 }} title="Statement month: each statement's payments in the month it's for. Date paid: each payment in the month it reached the bank.">
          <option value="statement">S/O by statement month</option><option value="paid">S/O by date paid</option>
        </select>
        <input type="month" value={pickMonth} onChange={e => setPickMonth(e.target.value)} aria-label="Pick a month" title="Pick a month to see its breakdown" style={{ fontSize: 13 }} />
      </div>
      {monthSums && (
        <div style={{ background: 'var(--bg-secondary)', borderRadius: 10, padding: 10, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
            <b style={{ fontSize: 14 }}>{new Date(pickMonth + '-01T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b>
            <span style={{ marginLeft: 'auto', fontSize: 20, fontWeight: 800, color: '#1D9E75' }}>{money(on.reduce((n, [s]) => n + monthSums[s], 0))}</span>
            <button type="button" aria-label="Close this month" onClick={() => setPickMonth('')}
              style={{ width: 28, height: 28, borderRadius: 14, border: '1px solid var(--border-strong)', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 13, lineHeight: 1, flexShrink: 0 }}>✕</button>
          </div>
          {SOURCES.map(([s, l, c]) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '3px 0', opacity: incl[s] ? 1 : 0.4 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: c }} /><span style={{ flex: 1 }}>{l}</span><b>{money(monthSums[s])}</b>
            </div>
          ))}
        </div>
      )}
      {!rows ? <p style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>Loading…</p> : (
        <>
          {cur && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 26, fontWeight: 800, color: '#1D9E75' }}>{money(cur.total)}</span>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{labelFor(cur.k, view)}{view === 'month' ? ' so far' : ''}</span>
              {cur.total === 0 && <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>nothing in yet{view === 'month' ? ' -- upload this month\'s statement' : ''}</span>}
              {prev && prev.total > 0 && cur.total > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: cur.total >= prev.total ? '#1D9E75' : '#E24B4A' }}>{cur.total >= prev.total ? '▲' : '▼'} {Math.abs(Math.round((cur.total - prev.total) / prev.total * 100))}% vs {labelFor(prev.k, view)}</span>}
            </div>
          )}
          {/* stacked bars */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 180, padding: '0 2px', borderBottom: '1px solid var(--border)' }}>
            {buckets.map(b => (
              <div key={b.k} title={`${labelFor(b.k, view)}: ${money(b.total)}`} onClick={() => view === 'month' && setPickMonth(b.k)}
                style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', cursor: view === 'month' ? 'pointer' : 'default', outline: pickMonth === b.k ? '2px solid #1D9E75' : 'none', outlineOffset: 2 }}>
                <div style={{ fontSize: 9, textAlign: 'center', color: 'var(--text-tertiary)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden' }}>{b.total ? money(b.total) : ''}</div>
                {SOURCES.slice().reverse().map(([s, , c]) => incl[s] && b[s] > 0 && <div key={s} style={{ height: `${(b[s] / max) * 150}px`, background: c, minHeight: 2 }} />)}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, padding: '4px 2px 0' }}>
            {buckets.map(b => <div key={b.k} style={{ flex: 1, minWidth: 0, fontSize: 10, textAlign: 'center', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden' }}>{labelFor(b.k, view)}</div>)}
          </div>
          {/* key + totals for the period shown */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 4 }}>Tap to include or leave out of the totals and bars</div>
            {SOURCES.map(([s, l, c]) => {
              const t = buckets.reduce((n, b) => n + b[s], 0)
              return (
                <label key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '6px 0', borderTop: '1px solid var(--border)', cursor: 'pointer', opacity: incl[s] ? 1 : 0.45 }}>
                  <input type="checkbox" checked={!!incl[s]} onChange={e => setIncl(x => ({ ...x, [s]: e.target.checked }))} style={{ accentColor: c, width: 18, height: 18 }} />
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: c, flexShrink: 0 }} /><span style={{ flex: 1 }}>{l}{s === 'fees' ? <span style={{ fontSize: 11, color: 'var(--text-tertiary)' }}> (not club money)</span> : null}</span><b style={{ textDecoration: incl[s] ? 'none' : 'line-through' }}>{money(t)}</b>
                </label>
              )
            })}
            <div style={{ display: 'flex', fontSize: 13, padding: '6px 0 0', borderTop: '1px solid var(--border-strong)', fontWeight: 800 }}>
              <span style={{ flex: 1 }}>Total ({labelFor(buckets[0]?.k || '', view)} – {labelFor(cur?.k || '', view)})</span><span>{money(buckets.reduce((n, b) => n + b.total, 0))}</span>
            </div>
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 8 }}>Standing orders: "statement month" puts each statement's payments in the month it's for (set it under Past lists -- otherwise the month it was uploaded), the fullest statement per month; "date paid" puts each payment in the month it reached the bank (many pay at the end of the month before, so months look uneven). Gradings, courses, Level Up and kit come from Sell, after refunds. Single payments over £2,000 are left out as misreads. Monthly: tap a bar (or pick a month) for its breakdown.</p>
        </>
      )}
    </div>
  )
}
