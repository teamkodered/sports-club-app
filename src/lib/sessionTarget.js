// Attendance scoring (Dec 2026).
// Default: sessions attended / sessions on the athlete's timetable (assigned classes), capped.
// Weekly target (athlete_profiles.session_target): each Mon-Sun week needs N sessions (part weeks scaled by days/7);
// ANY session they attend counts. Either/or pairs (athlete_profiles.session_pairs = [[classIdA, classIdB], ...]):
// each pair needs at least one of its two sessions that week -- skipping both costs a session even if they did
// extra elsewhere. Going to both is fine (the extra counts towards the target).
const DOW = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 }
export const daysOfClass = dw => String(dw || '').toLowerCase().split(/[\/,&+ ]+/).map(x => DOW[x.slice(0, 3)]).filter(x => x != null)
const dow = d => new Date(d + 'T12:00:00').getDay()

// days: ['YYYY-MM-DD', ...] in order; assigns: [{class_id, start_date, end_date, classes:{day_of_week, active}}]
// att: [{session_date, class_id}] (attended only); profile: {session_target, session_pairs}
export function scoreAttendance(days, assigns, att, profile) {
  const live = (assigns || []).filter(x => x.classes && x.classes.active !== false)
  const on = (x, d) => !((x.start_date && d < x.start_date) || (x.end_date && d > x.end_date))
  const daySet = new Set(days)
  const seen = new Set(), sessions = []
  ;(att || []).forEach(r => { if (!daySet.has(r.session_date)) return; const k = `${r.session_date}|${r.class_id || ''}`; if (!seen.has(k)) { seen.add(k); sessions.push(r) } })
  const target = Number(profile?.session_target) || 0
  if (!target) {
    let due = 0
    live.forEach(x => { const dws = daysOfClass(x.classes.day_of_week); days.forEach(d => { if (on(x, d) && dws.includes(dow(d))) due++ }) })
    return { due, done: Math.min(sessions.length, due), went: sessions.length, mode: 'timetable' }
  }
  const pairs = (Array.isArray(profile?.session_pairs) ? profile.session_pairs : []).filter(p => Array.isArray(p) && p.length >= 2)
  const weeks = []; days.forEach((d, i) => { if (i === 0 || dow(d) === 1) weeks.push([]); weeks[weeks.length - 1].push(d) })
  let due = 0, done = 0
  weeks.forEach(w => {
    const wDue = target * w.length / 7
    const wSet = new Set(w)
    const mine = sessions.filter(r => wSet.has(r.session_date))
    let req = 0, hit = 0
    pairs.forEach(p => {
      // the pair is due this week if one of its classes falls on a day of this (part) week and is on their timetable
      const due_ = p.some(cid => live.some(x => x.class_id === cid && w.some(d => on(x, d) && daysOfClass(x.classes.day_of_week).includes(dow(d)))))
      if (!due_) return
      req++
      if (mine.some(r => p.includes(r.class_id))) hit++
    })
    req = Math.min(req, wDue)
    const rest = mine.length - hit
    const wDone = Math.min(wDue, Math.min(hit, req) + Math.min(rest, Math.max(0, wDue - req)))
    due += wDue; done += wDone
  })
  return { due, done, went: sessions.length, mode: 'target' }
}
