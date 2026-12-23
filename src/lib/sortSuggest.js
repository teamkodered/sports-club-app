// 📥 To sort (Dec 2026): where each new photo / video should go, worked out from what the app
// already knows about the day and time it was taken. Suggestions only -- an admin checks them on the
// To sort screen before anything moves.
//
//   Brand folders: PKA · Team Kode Red · KRBA · Club     Layout: <brand>/<year>/<event or type>
//   e.g. PKA/2026/2026-12-13 Grading · PKA/2026/Class Champs/2026-12 · Team Kode Red/2026/2026-09 WAKO Worlds/Bouts
//
// Clues, strongest first: a calendar event that day (competition, awards, show, grading) · the grading
// list that day · Class Champ belts awarded that day · which class was on when it was taken (register) ·
// words in the file / folder name. No clue = "needs a look".
import { supabase } from './supabase.js'
import { loadCalendarItems } from './footageEvents.js'

export const BRAND_FOLDER = { PKA: 'PKA', KR: 'Team Kode Red', KRBA: 'KRBA', Club: 'Club' }
export const TYPES = ['Training', 'Sparring', 'Bouts', 'Competition', 'Grading', 'Class Champs', 'Awards', 'Christmas', 'Event', 'Promo']
const CATEGORY = { Training: 'training', Sparring: 'sparring', Bouts: 'fight', Competition: 'fight', Grading: 'grading', 'Class Champs': 'event', Awards: 'event', Christmas: 'event', Event: 'event', Promo: 'promo' }

const day = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
const mins = d => { const x = new Date(d); return x.getHours() * 60 + x.getMinutes() }
const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim()

// Everything the suggestions need for these files, loaded once.
export async function loadSortContext(items) {
  const days = [...new Set(items.map(i => i.taken_at && day(i.taken_at)).filter(Boolean))]
  if (!days.length) return { cal: [], grading: {}, champs: {}, att: {}, isKr: {} }
  const lo = days.slice().sort()[0], hi = days.slice().sort().pop()
  const [cal, gr, ch, att] = await Promise.all([
    loadCalendarItems().catch(() => []),
    supabase.from('grading_expressions').select('grading_date, discipline').gte('grading_date', lo).lte('grading_date', hi),
    supabase.from('points_log').select('awarded_at').eq('point_type', 'Class Champ').gte('awarded_at', lo).lte('awarded_at', hi + 'T23:59:59'),
    supabase.from('attendance').select('session_date, student_id, classes(name, discipline, start_time, end_time)').in('session_date', days).eq('present', true),
  ])
  const grading = {}; (gr.data || []).forEach(g => { grading[g.grading_date] = g.discipline === 'KRBA' ? 'KRBA' : 'PKA' })
  const champs = {}; (ch.data || []).forEach(c => { champs[day(c.awarded_at)] = true })
  const attRows = att.data || []
  const ids = [...new Set(attRows.map(a => a.student_id))]
  const isKr = {}
  if (ids.length) { const { data } = await supabase.from('students').select('id, is_kr, in_comp').in('id', ids); (data || []).forEach(s => { isKr[s.id] = !!(s.is_kr || s.in_comp) }) }
  const byDay = {}; attRows.forEach(a => { (byDay[a.session_date] ||= []).push(a) })
  return { cal, grading, champs, att: byDay, isKr }
}

function brandOfClass(c, people, isKr) {
  if (!c) return null
  if (c.discipline === 'KRBA') return 'KRBA'
  if (/^kr$/i.test(String(c.name).trim())) return 'KR'
  const kr = people.filter(id => isKr[id]).length
  return people.length >= 3 && kr / people.length >= 0.6 ? 'KR' : 'PKA'
}

// the time a file was taken: from the index, or -- when the index only knew the date (12:00) -- from a
// phone-style name like 20261218_201227
export function whenTaken(it) {
  const name = String(it.name || '')
  const m = name.match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[ _\-T.]+([01]\d|2[0-3])[.\-:]?([0-5]\d)[.\-:]?([0-5]\d)/)
  const t = it.taken_at ? new Date(it.taken_at) : null
  if (m && (!t || (t.getUTCHours() === 12 && t.getUTCMinutes() === 0 && t.getUTCSeconds() === 0))) return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`)
  return t
}

export function suggestSort(it, ctx) {
  const name = String(it.name || it.path?.split('/').pop() || '')
  const when = whenTaken(it)
  const text = `${it.path || ''}`.toLowerCase()
  const isVideo = it.kind === 'video'
  const d = when ? day(when) : null
  const year = d ? d.slice(0, 4) : 'Undated'
  const ym = d ? d.slice(0, 7) : 'Undated'
  const why = []
  let brand = null, type = null, event = null, sure = false, people = []

  // 1. a calendar event that day (multi-day events: up to 3 days after the start)
  if (d) {
    const ev = (ctx.cal || []).find(c => c.date <= d && d <= day(new Date(new Date(c.date + 'T12:00:00').getTime() + 3 * 864e5)))
    if (ev) {
      event = clean(ev.name); sure = true; why.push(`📅 ${ev.name} (${ev.source})`)
      if (/award|presentation|end of year|show/i.test(ev.name)) { brand = 'Club'; type = 'Awards' }
      else if (/grading/i.test(ev.name)) { brand = /krba|box/i.test(ev.name) ? 'KRBA' : 'PKA'; type = 'Grading' }
      else { brand = /krba|boxing|abae|england boxing/i.test(ev.name) ? 'KRBA' : 'KR'; type = isVideo ? 'Bouts' : 'Competition' }
    }
  }
  // 2. grading list that day
  if (!type && d && ctx.grading?.[d]) { brand = ctx.grading[d]; type = 'Grading'; sure = true; why.push('🥋 Grading that day') }
  // 3. which class was on (register): a class running at that minute first, else the nearest within an hour
  if (d && ctx.att?.[d]) {
    const m = mins(when)
    const byClass = {}
    ctx.att[d].forEach(a => { if (a.classes?.start_time) (byClass[`${a.classes.name}|${a.classes.start_time}`] ||= { c: a.classes, ids: [] }).ids.push(a.student_id) })
    const fit = Object.values(byClass).map(x => {
      const s0 = toMin(x.c.start_time), e0 = toMin(x.c.end_time || x.c.start_time) || s0 + 60
      return { ...x, miss: m >= s0 && m <= e0 ? 0 : Math.min(Math.abs(m - s0), Math.abs(m - e0)) }
    }).filter(x => x.miss <= 60).sort((a, b) => a.miss - b.miss || b.ids.length - a.ids.length)
    if (fit.length) {
      const best = fit[0]
      people = [...new Set(best.ids)]
      if (!type) {
        brand = brandOfClass(best.c, people, ctx.isKr || {}); type = 'Training'; sure = true
        why.push(`🕒 ${best.c.name} ${String(best.c.start_time).slice(0, 5)} class (${people.length} on the register)`)
      }
    }
  }
  // 4. Class Champ belts that day (photos)
  if (d && ctx.champs?.[d] && !isVideo && (!type || (type === 'Training' && brand === 'PKA'))) { type = 'Class Champs'; brand = brand || 'PKA'; sure = true; why.push('🏅 Class Champ belts awarded that day') }
  // 5. words in the file / folder name
  if (/christmas|xmas|santa/.test(name.toLowerCase()) && !/^(Grading|Bouts|Competition)$/.test(type || '')) { type = 'Christmas'; why.push('🎄 “Christmas” in the name') }
  const words = [
    [/spar/, 'Sparring'], [/bout|fight|final|semi|quarter|ring\b/, 'Bouts'], [/grading/, 'Grading'],
    [/class ?champ/, 'Class Champs'], [/award|trophy|presentation/, 'Awards'], [/advert|promo|flyer/, 'Promo'],
  ]
  for (const [re, t] of words) if (re.test(text)) {
    if (!type) { type = t; why.push(`🔤 “${t.toLowerCase()}” in the name`) }
    else if (t === 'Sparring' && type === 'Training') { type = 'Sparring'; why.push('🔤 “sparring” in the name') }
    break
  }
  if (!brand) {
    if (/krba|boxing/.test(text)) brand = 'KRBA'
    else if (/pka|junior|tiny|little/.test(text)) brand = 'PKA'
    else if (/team kode red|kode red|\bkr\b/.test(text)) brand = 'KR'
    else if (it.discipline && BRAND_FOLDER[it.discipline]) brand = it.discipline
  }
  if (isVideo && type === 'Training' && (brand === 'KR' || brand === 'KRBA')) why.push('Could be sparring — the frame check (stage 3) will tell')

  const folder = folderFor({ brand, type, event, d, year, ym })
  return { brand, type, event, folder, sure: !!(sure && brand && type), why, people, name }
}

export function folderFor({ brand, type, event, d, year, ym }) {
  const b = BRAND_FOLDER[brand] || 'Needs a look'
  if (type === 'Christmas') return `${BRAND_FOLDER.Club}/Christmas/${year}`   // one shared folder for every brand; the brand stays on the label
  if (!type) return `${b}/${year}/Unsorted`
  if (type === 'Grading') return `${b}/${year}/${d || year} Grading`
  if (type === 'Awards') return `${b}/${year}/${event || 'Awards ' + year}`
  if ((type === 'Bouts' || type === 'Competition') && event) return `${b}/${year}/${ym} ${event}/${type}`
  if (type === 'Event' && event) return `${b}/${year}/${ym} ${event}`
  return `${b}/${year}/${type}/${ym}`
}

export const categoryFor = type => CATEGORY[type] || null
export const disciplineFor = brand => (brand === 'Club' ? null : brand || null)
