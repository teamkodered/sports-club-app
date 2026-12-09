// Enquiries: ⭐ what they're interested in (a group) and 📅 their free intro session.
export const INTEREST_GROUPS = ['Tiny Tots', 'Juniors', 'Adults', 'Ladies', 'Boxing']

// a group guessed from the enquiry's notes (Facebook form, website enquiry, booking) -- shown as a guess
export function guessInterest(enq) {
  const n = `${enq?.notes || ''}`
  if (/\b(tiny|tinys|tots)\b/i.test(n)) return 'Tiny Tots'
  if (/\b(ladies|women only)\b/i.test(n)) return 'Ladies'
  if (/\b(boxing|krba)\b/i.test(n) && !/kickboxing/i.test(n)) return 'Boxing'
  if (/\b(kids?|junior|juniors|jnr|small soldiers|jedi|child|children)\b/i.test(n)) return 'Juniors'
  if (/\b(adults?|mixed|men|14\+|16\+|senior)\b/i.test(n)) return 'Adults'
  return null
}
export const interestOf = enq => enq?.interest_group ? { group: enq.interest_group, guessed: false } : (guessInterest(enq) ? { group: guessInterest(enq), guessed: true } : null)

// the next date (on/after `from`) that falls on `dayName` (Monday…Sunday)
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export function nextDateForDay(dayName, from = new Date()) {
  const want = DAYS.findIndex(d => d.startsWith(String(dayName || '').trim().toLowerCase().slice(0, 3)))
  if (want < 0) return null
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  d.setDate(d.getDate() + ((want - d.getDay() + 7) % 7))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const VENUE_ADDRESS = {
  'The KR Centre': 'The KR Centre\nKedleston House\nAspen Drive\nSpondon\nDerby\nDE21 7SS',
  'Derby Moore': 'Derby Moor Spencer Academy\nMoorway Lane\nDerby\nDE23 2FS',
  'Moorways': 'Moorways Sports Village\nMoor Lane\nDerby\nDE24 9HY',
}
export const venueOfClass = name => /derby moore/i.test(name || '') ? 'Derby Moore' : /moorway/i.test(name || '') ? 'Moorways' : 'The KR Centre'
const fmtTime = t => { if (!t) return ''; const [h, m] = String(t).split(':').map(Number); const h12 = ((h + 11) % 12) + 1; return `${h12}${m ? '.' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}` }

// everything a message needs about the intro session
export function introOf(enq, classes = []) {
  // a class picked on the website booking form on its own isn't an intro (that's arranged by conversation) -- see interestClassOf
  if (!enq?.intro_date && !enq?.intro_class_id) return null
  const cls = classes.find(c => c.id === enq.intro_class_id)
  const date = enq.intro_date ? new Date(enq.intro_date + 'T12:00:00') : null
  let time = cls ? fmtTime(cls.start_time) : ''
  if (!time && enq.intro_label) { const m = enq.intro_label.match(/(\d{1,2})[.:](\d{2})/); if (m) time = fmtTime(`${m[1]}:${m[2]}`) }
  const venue = cls ? venueOfClass(cls.name) : (/derby moore/i.test(enq.intro_label || '') ? 'Derby Moore' : /moorway/i.test(enq.intro_label || '') ? 'Moorways' : 'The KR Centre')
  return {
    date: date ? date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '',
    day: date ? date.toLocaleDateString('en-GB', { weekday: 'long' }) : (cls?.day_of_week || ''),
    time, venue, address: VENUE_ADDRESS[venue] || venue,
    className: cls?.name || (enq.intro_label || '').split(',')[0] || '',
    short: [date ? date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '', time, venue].filter(Boolean).join(' · '),
  }
}

// ⭐ the class they picked on the website booking form (kept as what they're interested in, not a booked intro)
// "Mixed, Monday 19.00 - 20.00, The KR Centre" -> "Mixed · Mon 7pm · KR Centre"
export function interestClassOf(enq) {
  if (!enq?.intro_label || enq.intro_date || enq.intro_class_id) return null
  const parts = String(enq.intro_label).split(',').map(s => s.trim()).filter(Boolean)
  const out = parts.map(p => {
    const m = p.match(/^([A-Za-z]+)\s+(\d{1,2})[.:](\d{2})/)
    if (m) return `${m[1].slice(0, 3)} ${fmtTime(`${m[2]}:${m[3]}`)}`
    return p.replace(/^The\s+/i, '')
  })
  return out.join(' · ')
}

// 📅 Intros arranged by conversation are put in the club's Google calendar. This finds, for each Enquiry /
// Contacted enquiry with no intro date yet, a calendar event that names them (first + last name) or has
// their phone number in it. Ambiguous ones (an event that could be two enquiries) are left alone.
const nameWords = n => String(n || '').toLowerCase().replace(/\b(mr|mrs|miss|ms|dr|mx)\.?\s+/g, ' ').replace(/[^a-z\s'-]/g, ' ')
  .split(/[\s'-]+/).filter(w => w.length >= 2)
const localISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function matchIntrosFromCalendar(enquiries = [], events = [], classes = [], dismissed = new Set(), now = new Date()) {
  const open = enquiries.filter(e => ['not_started', 'contacted'].includes(e.status || 'not_started') && !e.intro_date)
  const evs = events.map(ev => {
    const text = ` ${`${ev.title || ''} ${ev.description || ''}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ')} `
    return { ev, text, digits: `${ev.title || ''} ${ev.description || ''}`.replace(/\D/g, '') }
  })
  const hits = new Map()   // event id -> [{ enq, byPhone }]
  for (const enq of open) {
    const words = nameWords(enq.name)
    const phone = String(enq.contact_phone || '').replace(/\D/g, '').slice(-10)
    for (const x of evs) {
      if (dismissed.has(`${enq.id}|${x.ev.uid}`)) continue
      const byPhone = phone.length === 10 && x.digits.includes(phone)
      const byName = words.length >= 2 && words.every(w => x.text.includes(` ${w} `))
      if (byPhone || byName) (hits.get(x.ev.id) || hits.set(x.ev.id, []).get(x.ev.id)).push({ enq, ev: x.ev, byPhone })
    }
  }
  const perEnq = new Map()
  for (const list of hits.values()) {
    const phoneHits = list.filter(h => h.byPhone)
    const use = list.length === 1 ? list : phoneHits.length === 1 ? phoneHits : []   // two people could be this event: leave it
    for (const h of use) (perEnq.get(h.enq.id) || perEnq.set(h.enq.id, []).get(h.enq.id)).push(h)
  }
  const today = localISO(now)
  const out = []
  for (const list of perEnq.values()) {
    // the next one coming up, else the most recent one
    const sorted = [...list].sort((a, b) => a.ev.start.localeCompare(b.ev.start))
    const h = sorted.find(x => localISO(new Date(x.ev.start)) >= today) || sorted[sorted.length - 1]
    const start = new Date(h.ev.start)
    const day = start.toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase()
    const mins = start.getHours() * 60 + start.getMinutes()
    const cls = h.ev.allDay ? null : classes.find(c => String(c.day_of_week || '').toLowerCase() === day && c.start_time &&
      Math.abs(Number(c.start_time.slice(0, 2)) * 60 + Number(c.start_time.slice(3, 5)) - mins) <= 20)
    out.push({ enq: h.enq, ev: h.ev, date: localISO(start), classId: cls?.id || null })
  }
  return out
}
