// Attendance scoring (Dec 2026) -- used by the team stat, Reports and the athlete's sessions card so they agree.
//
// Sessions due = the classes on the athlete's timetable (assigned classes, within their start / end dates).
// 🔗 Linked sessions (athlete_profiles.session_pairs = [[classIdA, classIdB, ...], ...]) are either/or:
//   they count as ONE session due, checking in to any of them ticks it. Linked classes on the same day count once
//   per day; linked classes on different days count once per Mon-Sun week.
// 🏖 Holidays (club-wide, the athlete's own, or per class): those sessions are not due. Coming in anyway is a bonus.
//   Passing includeHolidays = true counts holiday sessions as normal ('true number').
// Bonus attendances (holiday sessions, the 2nd of a linked set, classes not on their timetable) make up for misses,
// capped at 100%.
import { isDateOnHoliday } from './attendanceDays.js'

const DOW = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 }
export const daysOfClass = dw => String(dw || '').toLowerCase().split(/[\/,&+ ]+/).map(x => DOW[x.slice(0, 3)]).filter(x => x != null)
const dow = d => new Date(d + 'T12:00:00').getDay()
const mondayOf = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10) }
export const isAttendedRow = r => r && r.present !== false && !['absent', 'excused'].includes(r.attendance_type)

// days: ['YYYY-MM-DD'] (only up to today); assigns: [{class_id, start_date, end_date, classes:{id, day_of_week, active}}]
// att: attendance rows (any; filtered here); profile: {session_pairs}; opts: {holidays, studentId, includeHolidays}
export function scoreAttendance(days, assigns, att, profile, opts = {}) {
  const { holidays = [], studentId = null, includeHolidays = false } = opts
  const live = (assigns || []).filter(x => x.classes && x.classes.active !== false)
  const on = (x, d) => !((x.start_date && d < String(x.start_date).slice(0, 10)) || (x.end_date && d > String(x.end_date).slice(0, 10)))
  const daySet = new Set(days)
  const groups = (Array.isArray(profile?.session_pairs) ? profile.session_pairs : []).filter(g => Array.isArray(g) && g.length >= 2)
  const groupOf = cid => groups.findIndex(g => g.includes(cid))

  // every timetabled session in the range
  const slots = []
  days.forEach(d => live.forEach(x => {
    const cid = x.class_id || x.classes?.id
    if (on(x, d) && daysOfClass(x.classes.day_of_week).includes(dow(d))) slots.push({ d, cid, hol: isDateOnHoliday(d, holidays, [cid], studentId) })
  }))
  // group into units (a linked set counts once)
  const units = new Map()
  slots.forEach(s => {
    const g = groupOf(s.cid)
    let key = `${s.d}|${s.cid}`
    if (g >= 0) key = slots.some(o => o !== s && o.d === s.d && groupOf(o.cid) === g) ? `g${g}|${s.d}` : `g${g}|w${mondayOf(s.d)}`
    if (!units.has(key)) units.set(key, { slots: [], hit: false })
    units.get(key).slots.push(s)
  })
  units.forEach(u => { u.hol = u.slots.every(s => s.hol) })

  // match check-ins to sessions
  const rows = []; const seen = new Set()
  ;(att || []).filter(isAttendedRow).forEach(r => { if (!daySet.has(r.session_date)) return; const k = `${r.session_date}|${r.class_id || ''}`; if (!seen.has(k)) { seen.add(k); rows.push(r) } })
  rows.sort((a, b) => (a.class_id ? 0 : 1) - (b.class_id ? 0 : 1))   // exact matches first
  let credited = 0, bonus = 0, holidayAttended = 0
  rows.forEach(r => {
    let u = [...units.values()].find(u => !u.hit && u.slots.some(s => s.d === r.session_date && s.cid === r.class_id))
    if (!u && !r.class_id) u = [...units.values()].find(u => !u.hit && u.slots.some(s => s.d === r.session_date))
    const onHol = u ? u.hol : isDateOnHoliday(r.session_date, holidays, r.class_id ? [r.class_id] : [], studentId)
    if (onHol) holidayAttended++
    if (u) { u.hit = r; if (!u.hol || includeHolidays) credited++; else { bonus++; r._bonus = 'holiday' } }
    else { bonus++; r._bonus = 'extra' }
  })
  let due = 0, holidaySessions = 0
  units.forEach(u => { if (u.hol) holidaySessions++; if (!u.hol || includeHolidays) due++ })
  // the list behind the numbers (for 'tap a number' pop-ups)
  const unitList = [...units.values()].map(u => ({ d: u.slots[0].d, cids: [...new Set(u.slots.map(s => s.cid))], days: [...new Set(u.slots.map(s => s.d))], hit: u.hit ? u.hit.session_date : null, hitCid: u.hit ? u.hit.class_id : null, hol: u.hol, counted: !u.hol || includeHolidays }))
    .sort((a, b) => a.d.localeCompare(b.d))
  const extras = rows.filter(r => r._bonus === 'extra').map(r => ({ d: r.session_date, cid: r.class_id }))
  return { due, done: Math.min(due, credited + bonus), went: rows.length, holidayAttended, holidaySessions, bonus, linked: groups.length, units: unitList, extras }
}
