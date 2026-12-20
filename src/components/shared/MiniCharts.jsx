// 📈 small SVG charts for the reports (no library): a line chart over dates and a bar chart.
const PALETTE = ['#F5C542', '#2F6BFF', '#22B14C', '#FF4D6D', '#C93BFF', '#3DC8FF', '#EF9F27', '#C0C4CC']
export const fmtVal = (v, unit) => {
  if (v == null) return '—'
  if (unit === 'time') { const m = Math.floor(v / 60), s = Math.round((v - m * 60) * 10) / 10; return `${m}:${s < 10 ? '0' : ''}${s}` }
  const r = Math.round(v * 100) / 100
  return `${r.toLocaleString('en-GB')}${unit && unit !== 'reps' ? (unit === 's' || unit === '%' ? unit : ` ${unit}`) : ''}`
}
const dnum = d => new Date(d + 'T12:00:00').getTime()
const dlab = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function LineChart({ series = [], unit = '', height = 200, lowerIsBetter = false }) {
  const pts = series.flatMap(s => s.points)
  if (!pts.length) return <p style={{ fontSize: 12, color: '#9A9A9A' }}>Nothing to plot yet.</p>
  const W = 640, H = height, L = 52, R = 12, T = 10, B = 26
  const xs = pts.map(p => dnum(p.x)), ys = pts.map(p => p.y)
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3 }
  let y0 = Math.min(...ys), y1 = Math.max(...ys); if (y0 === y1) { y0 -= 1; y1 += 1 } const pad = (y1 - y0) * 0.1; y0 -= pad; y1 += pad
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R)
  const Y = v => lowerIsBetter ? T + (v - y0) / (y1 - y0) * (H - T - B) : H - B - (v - y0) / (y1 - y0) * (H - T - B)
  const ticks = [0, 0.5, 1].map(f => y0 + (y1 - y0) * f)
  const xt = [0, 0.5, 1].map(f => x0 + (x1 - x0) * f)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {ticks.map((v, i) => <g key={i}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="#2A3138" strokeWidth="1" /><text x={L - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#9A9A9A">{fmtVal(v, unit)}</text></g>)}
        {xt.map((t, i) => <text key={i} x={X(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize="11" fill="#9A9A9A">{dlab(t)}</text>)}
        {series.map((s, si) => {
          const c = s.colour || PALETTE[si % PALETTE.length]
          const sp = [...s.points].sort((a, b) => dnum(a.x) - dnum(b.x))
          return <g key={s.name}>
            {sp.length > 1 && <polyline fill="none" stroke={c} strokeWidth="2.5" strokeLinejoin="round" points={sp.map(p => `${X(dnum(p.x))},${Y(p.y)}`).join(' ')} />}
            {sp.map((p, i) => <circle key={i} cx={X(dnum(p.x))} cy={Y(p.y)} r="3.5" fill={c}><title>{`${s.name} · ${dlab(dnum(p.x))} · ${fmtVal(p.y, unit)}`}</title></circle>)}
          </g>
        })}
      </svg>
      {series.length > 1 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', marginTop: 4 }}>
        {series.map((s, si) => <span key={s.name} style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 5, background: s.colour || PALETTE[si % PALETTE.length] }} />{s.name}</span>)}
      </div>}
      {lowerIsBetter && <div style={{ fontSize: 11, color: '#9A9A9A', marginTop: 2 }}>Faster times are higher on the chart.</div>}
    </div>
  )
}

export function BarChart({ bars = [], colour = '#F5C542', height = 150, unit = '' }) {
  if (!bars.length) return null
  const W = 640, H = height, B = 26, T = 14, max = Math.max(1, ...bars.map(b => b.value))
  const bw = (W - 8) / bars.length
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      {bars.map((b, i) => {
        const h = (b.value / max) * (H - B - T)
        return <g key={i}>
          <rect x={4 + i * bw + bw * 0.15} y={H - B - h} width={bw * 0.7} height={Math.max(h, b.value ? 2 : 0)} rx="3" fill={colour} opacity="0.9"><title>{`${b.label}: ${fmtVal(b.value, unit)}`}</title></rect>
          {b.value > 0 && <text x={4 + i * bw + bw / 2} y={H - B - h - 3} textAnchor="middle" fontSize="11" fill="#D8D8D8">{fmtVal(b.value, unit)}</text>}
          {(bars.length <= 12 || i % Math.ceil(bars.length / 12) === 0) && <text x={4 + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#9A9A9A">{b.label}</text>}
        </g>
      })}
    </svg>
  )
}

// entries -> one bar per week (Mon start) across the dates
export function weeklyBars(dates, from, to, valueOf = () => 1) {
  const start = new Date(from + 'T12:00:00'); start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const end = new Date((to < new Date().toISOString().slice(0, 10) ? to : new Date().toISOString().slice(0, 10)) + 'T12:00:00')
  const weeks = []
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) weeks.push({ k: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: 0 })
  dates.forEach((x, i) => { const iso = typeof x === 'string' ? x : x.date; const w = [...weeks].reverse().find(w => w.k <= iso); if (w) w.value += valueOf(x, i) })
  return weeks
}
export { PALETTE }
