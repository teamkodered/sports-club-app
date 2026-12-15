// 📄 A student's progress report (the saved snapshot) -- shown on the private link page and as the
// admin's preview. Only the sections ticked when it was made are shown.
const fmt = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const mon = m => new Date(m + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'short' })
const ageOf = dob => { if (!dob) return null; const b = new Date(dob + 'T12:00:00'), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a }
const since = d => { if (!d) return ''; const a = new Date(d + 'T12:00:00'), n = new Date(); let m = (n.getFullYear() - a.getFullYear()) * 12 + n.getMonth() - a.getMonth(); if (n.getDate() < a.getDate()) m--; const y = Math.floor(m / 12); m %= 12; return [y && `${y} yr${y > 1 ? 's' : ''}`, m && `${m} mth${m > 1 ? 's' : ''}`].filter(Boolean).join(' ') || 'new' }

export default function StudentReportView({ r }) {
  if (!r) return null
  const on = k => r.sections?.[k] !== false
  const Row = ({ a, b, c }) => <div className="sr-row"><span>{a}</span><b style={c ? { color: c } : undefined}>{b}</b></div>
  const Stat = ({ n, l, c }) => <div className="sr-stat"><b style={c ? { color: c } : undefined}>{n}</b><span>{l}</span></div>
  const max = Math.max(1, ...(r.attendance?.months || []).map(m => m[1]))
  const initials = (r.name || '?').split(' ').map(w => w[0]).slice(0, 2).join('')
  return (
    <div className="sr">
      <header className="sr-head">
        <div className="sr-av">{initials}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="sr-lab">{r.venue?.toUpperCase()} · PROGRESS REPORT</div>
          <h1>{r.name}</h1>
          <div className="sr-sub">{fmt(r.from)} – {fmt(r.to)}{ageOf(r.dob) != null ? ` · age ${ageOf(r.dob)}` : ''}</div>
        </div>
      </header>

      <section className="sr-card"><div className="sr-lab">ABOUT {r.first_name?.toUpperCase()}</div>
        {r.start_date && <Row a="Member since" b={`${fmt(r.start_date)} · ${since(r.start_date)}`} />}
        <Row a="Trains at" b={[r.venue, ...(r.classes || [])].join(' · ')} />
        {r.house && <Row a="House" b={r.house} />}
        {r.groups?.length > 0 && <Row a="Groups" b={r.groups.join(' · ')} />}
      </section>

      {on('attendance') && r.attendance && (
        <section className="sr-card"><div className="sr-lab">ATTENDANCE</div>
          <div className="sr-stats"><Stat n={r.attendance.sessions} l="sessions" /><Stat n={r.attendance.pct != null ? `${r.attendance.pct}%` : '—'} l="attendance" c="#1D9E75" /><Stat n={r.attendance.best_streak_weeks} l="best streak (weeks)" c="#EF9F27" /></div>
          {(r.attendance.months || []).length > 1 && (
            <div className="sr-bars" aria-label="Sessions each month">{r.attendance.months.map(([m, n]) => (
              <div key={m} title={`${mon(m)}: ${n}`}><i style={{ height: `${Math.round(52 * n / max)}px` }} /><span>{mon(m)[0]}</span></div>
            ))}</div>
          )}
          {r.attendance.last && <Row a="Last trained" b={fmt(r.attendance.last)} />}
          {r.attendance.missed > 0 && <Row a="Missed (not on holiday)" b={`${r.attendance.missed} session${r.attendance.missed === 1 ? '' : 's'}`} />}
          <small className="sr-sub">Attendance % = classes attended out of the classes they're booked into (holidays don't count).</small>
        </section>
      )}

      {on('grades') && (
        <section className="sr-card"><div className="sr-lab">GRADES</div>
          <div className="sr-grade"><b>{r.grade || '—'}</b>{r.gradings?.[0] && <span>since {fmt(r.gradings[0].grading_date)}</span>}</div>
          {(r.gradings || []).map((g, i) => <Row key={i} a={`${g.from_belt || '?'} → ${g.to_belt || '?'}`} b={`${fmt(g.grading_date)} · ${g.result || ''}`} />)}
          {r.next_grading && <Row a="Next grading" b={fmt(r.next_grading)} c="#EF9F27" />}
        </section>
      )}

      {on('points') && r.points && (
        <section className="sr-card"><div className="sr-lab">POINTS</div>
          <div className="sr-stats"><Stat n={r.points.total} l="points this period" c="#E24B4A" /><Stat n={r.points.house_points} l="house points (all)" /><Stat n={r.points.champion} l="class champion" c="#EF9F27" /></div>
          {r.points.reasons?.length > 0 && <><div className="sr-mini">Where they came from</div>{r.points.reasons.map(([k, v]) => <Row key={k} a={k} b={v} />)}</>}
        </section>
      )}

      {on('awards') && (r.awards?.length > 0 || r.events?.length > 0) && (
        <section className="sr-card"><div className="sr-lab">AWARDS & EVENTS</div>
          <div className="sr-chips">{(r.awards || []).map(a => <span key={a} className="gold">🏆 {a}</span>)}{(r.events || []).map(e => <span key={e}>{e}</span>)}</div>
        </section>
      )}

      {on('athlete') && r.athlete && (
        <section className="sr-card"><div className="sr-lab">ATHLETE</div>
          <div className="sr-stats"><Stat n={r.athlete.record.wins} l="wins" c="#1D9E75" /><Stat n={r.athlete.record.losses} l="losses" c="#E24B4A" /><Stat n={r.athlete.record.draws} l="draws" /></div>
          {r.athlete.competitions > 0 && <Row a="Competitions this period" b={r.athlete.competitions} />}
          {r.athlete.f2f_sessions > 0 && <Row a="Fit II Fight sessions logged" b={r.athlete.f2f_sessions} />}
          {r.athlete.weight_from != null && <Row a="Weight" b={r.athlete.weight_from === r.athlete.weight_to ? `${r.athlete.weight_to} kg` : `${r.athlete.weight_from} kg → ${r.athlete.weight_to} kg`} />}
          {r.athlete.wearable_sessions > 0 && <Row a="Wearable sessions" b={`${r.athlete.wearable_sessions}${r.athlete.avg_hr ? ` · avg ${r.athlete.avg_hr} bpm` : ''}`} />}
        </section>
      )}

      {r.comment && (
        <section className="sr-card"><div className="sr-lab">COACH'S COMMENT</div>
          <p className="sr-comment">{r.comment}</p>{r.coach && <div className="sr-sub">-- {r.coach}</div>}
        </section>
      )}
      <p className="sr-sub" style={{ textAlign: 'center' }}>Questions? Reply to the email or contact the club.{r.expires ? ` This private link works until ${fmt(String(r.expires).slice(0, 10))}.` : ''}</p>
    </div>
  )
}
