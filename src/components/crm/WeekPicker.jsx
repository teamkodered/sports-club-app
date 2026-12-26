import { useState } from 'react'
import { BRANDS } from '../../lib/postIdeas.js'
import { weeksOf, bestDay, dayForIdea, monthLabel, shiftMonth, localIso } from '../../lib/yearPlan.js'

// 🗓 Adding an idea: press a week and it goes on the best free day in it.
const short = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const day = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
export default function WeekPicker({ idea, posts, onAdd, onCancel }) {
  const want = dayForIdea(idea, posts), now = localIso(new Date()).slice(0, 7)
  const [ym, setYm] = useState(() => [want.slice(0, 7), shiftMonth(want.slice(0, 7), -1)].find(m => weeksOf(m).some(w => want >= w.from && want <= w.to)) || want.slice(0, 7))
  const [busy, setBusy] = useState(false)
  return (
    <div className="card" style={{ padding: 14, borderLeft: `4px solid ${BRANDS[idea.brand]?.colour || '#888'}` }}>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Add to the planner</div>
      <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>{idea.icon} {idea.title}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '14px 0 10px' }}>
        <button className="btn" aria-label="Month before" disabled={ym <= now} onClick={() => setYm(shiftMonth(ym, -1))}>◀</button>
        <div style={{ fontSize: 17, fontWeight: 700 }}>{monthLabel(ym)}</div>
        <button className="btn" aria-label="Month after" onClick={() => setYm(shiftMonth(ym, 1))}>▶</button>
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {weeksOf(ym).map(w => {
          const d = bestDay(idea, posts, w.from), here = posts.filter(p => p.brand === idea.brand && p.status !== 'skipped' && p.post_date >= w.from && p.post_date <= w.to)
          const best = want >= w.from && want <= w.to
          return (
            <button key={w.from} className="btn" disabled={!d || busy} onClick={async () => { setBusy(true); await onAdd(d); setBusy(false) }}
              style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', width: '100%', padding: '11px 14px', opacity: d ? 1 : 0.4, ...(best ? { borderColor: '#1D9E75', borderWidth: 2 } : {}) }}>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block', fontSize: 16, fontWeight: 700 }}>Add to week {w.n}</span>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 400, color: 'var(--text-secondary)', marginTop: 2 }}>{d ? `Goes on ${day(d)}` : w.to < localIso(new Date()) ? 'Already gone' : 'Too late for this event'}</span>
              </span>
              <span style={{ fontSize: 12, fontWeight: 400, color: best && d ? '#1D9E75' : 'var(--text-secondary)', textAlign: 'right' }}>{best && d ? 'Suggested' : `${short(w.from)} to ${short(w.to)}`}<br />{here.length ? `${here.length} ${here.length === 1 ? 'post' : 'posts'}` : 'Free'}</span>
            </button>
          )
        })}
      </div>
      <button className="btn" style={{ marginTop: 12 }} onClick={onCancel}>Cancel</button>
    </div>
  )
}
