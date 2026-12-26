import { iconFor, needsFilling, monthLabel, shiftMonth, localIso } from '../../lib/yearPlan.js'
import { BRANDS } from '../../lib/postIdeas.js'

// 📅 A big month: every day shows its posts and how ready they are. Press a day to open it.
export const STATE = { pending: ['Pending', '#EF9F27'], scheduled: ['Scheduled', '#4A9EE0'], posted: ['Posted', '#1D9E75'], skipped: ['Skipped', '#888'] }
export const stateOf = p => p.status === 'posted' ? 'posted' : p.status === 'skipped' ? 'skipped' : p.look_status === 'approved' && !needsFilling(p) ? 'scheduled' : 'pending'
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function PostMonth({ ym, onMonth, posts, day, onDay, from, free }) {
  const today = localIso(new Date())
  const [y, m] = ym.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7, count = new Date(y, m, 0, 12).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)]
  while (cells.length % 7) cells.push(null)
  const by = {}
  posts.forEach(p => { if (p.post_date.startsWith(ym)) (by[p.post_date] ||= []).push(p) })
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <button className="btn" aria-label="Month before" onClick={() => onMonth(shiftMonth(ym, -1))}>◀</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>{monthLabel(ym)}</div>
        <button className="btn" aria-label="Month after" onClick={() => onMonth(shiftMonth(ym, 1))}>▶</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
        {DAYS.map(d => <div key={d} style={{ fontSize: 12, fontWeight: 600, textAlign: 'center', color: 'var(--text-secondary)', paddingBottom: 2 }}>{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />
          const list = by[d] || [], on = d === day, off = from && d < from
          return (
            <button key={d} type="button" disabled={off} onClick={() => onDay(d)} aria-pressed={on}
              aria-label={`${new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${list.length ? list.map(p => `${p.title}, ${STATE[stateOf(p)][0]}`).join('; ') : 'no posts'}`}
              style={{ font: 'inherit', color: 'var(--text)', textAlign: 'left', cursor: off ? 'default' : 'pointer', opacity: off ? 0.35 : 1, minHeight: 74, padding: 4, borderRadius: 8, minWidth: 0, overflow: 'hidden',
                display: 'flex', flexDirection: 'column', gap: 3, background: list.length ? 'var(--bg-secondary)' : 'transparent',
                border: on ? '2px solid var(--text)' : free && !list.length && !off ? '1.5px dashed #1D9E75' : '1px solid var(--border)' }}>
              <span style={{ fontSize: 13, fontWeight: d === today ? 800 : 500, ...(d === today ? { background: '#EC4899', color: '#fff', borderRadius: 10, padding: '0 6px', alignSelf: 'flex-start' } : {}) }}>{Number(d.slice(8))}</span>
              {list.slice(0, 3).map(p => (
                <span key={p.id} style={{ display: 'block', width: '100%', fontSize: 12, lineHeight: '18px', borderRadius: 4, padding: '0 3px', whiteSpace: 'nowrap', overflow: 'hidden', background: STATE[stateOf(p)][1], color: '#111', borderLeft: `4px solid ${BRANDS[p.brand]?.colour || '#888'}` }}>
                  {iconFor(p)} <span className="post-month-title">{p.title}</span></span>
              ))}
              {list.length > 3 && <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>+{list.length - 3}</span>}
            </button>
          )
        })}
      </div>
      <style>{'@media (max-width: 640px) { .post-month-title { display: none } }'}</style>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '8px 0 14px', fontSize: 12, color: 'var(--text-secondary)' }}>
        {['pending', 'scheduled', 'posted'].map(k => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: STATE[k][1] }} />{{ pending: 'Pending: still needs something', scheduled: 'Scheduled: ready to go', posted: 'Posted' }[k]}</span>)}
      </div>
    </div>
  )
}
