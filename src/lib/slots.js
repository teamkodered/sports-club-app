// Daily time slots for athlete reminders / tasks (Dec 2026).
// Every question and section has a home slot; the athlete can change each slot's time, switch slots off,
// or move a single task to another slot (⏰). Settings live in athlete_profiles.pdp_notes.__notify.
export const SLOTS = [
  { key: 'morning', label: 'Morning', icon: '🌅', time: '07:30' },
  { key: 'day', label: 'Day', icon: '☀️', time: '12:30' },
  { key: 'evening', label: 'Evening', icon: '🌆', time: '17:30' },
  { key: 'night', label: 'Night', icon: '🌙', time: '21:00' },
]

// Which slot each question belongs to by default
export const SLOT_OF = {
  // Physical -- all in the morning, so the athlete can plan when today
  physical: 'morning', running: 'morning', tests: 'morning',
  // Foundation
  'wellbeing:sleep': 'morning', 'wellbeing:productivity': 'day', 'wellbeing:outdoors': 'evening', 'wellbeing:talk': 'evening',
  'wellbeing:creative': 'evening', 'wellbeing:nutrition': 'night', 'wellbeing:hydration': 'night', 'wellbeing:screenFree': 'night', 'wellbeing:journal': 'night',
  // Mentality
  'mentality:meditation': 'morning', 'mentality:coldWater': 'morning', 'mentality:visualisation': 'morning',
  'mentality:eyeTracking': 'day', 'mentality:activeRecovery': 'day', 'mentality:coachability': 'day',
  'mentality:chess': 'evening', 'mentality:gaming': 'evening',
  'mentality:reading': 'night', 'mentality:gratitude': 'night',
  // Technical / Tactical focus, PDP, MTP
  technique: 'day', tactical: 'day', pdp: 'day', mtp: 'day',
  // Other
  checkout: 'night', streak: 'night',
}

export const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
export function slotPrefs(raw) {
  const p = raw || {}
  return { times: { ...Object.fromEntries(SLOTS.map(s => [s.key, s.time])), ...(p.times || {}) }, off: p.off || {}, moved: p.moved || {} }
}
// the slot running now (the last one whose time has passed today), or null before the first
export function currentSlot(prefs, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes()
  const on = SLOTS.filter(s => !prefs.off[s.key]).sort((a, b) => toMin(prefs.times[a.key]) - toMin(prefs.times[b.key]))
  let cur = null
  for (const s of on) if (toMin(prefs.times[s.key]) <= m) cur = s.key
  return cur
}

// One extra Mentality question a day (same pick in the app card and the phone notification):
// from this fixed list, skipping the athlete's focus question.
export const MENTAL_DAILY_POOL = ['meditation', 'visualisation', 'chess', 'reading', 'gaming', 'eyeTracking', 'coldWater', 'activeRecovery', 'gratitude', 'coachability']
export function dailyMentalPick(dateStr, studentId, skipKey) {
  const pool = MENTAL_DAILY_POOL.filter(k => k !== skipKey)
  let h = 7; for (const c of `${dateStr}|${studentId || ''}`) h = (h * 31 + c.charCodeAt(0)) % 1000003
  return pool[h % pool.length]
}
