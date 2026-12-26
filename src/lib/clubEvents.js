import { supabase } from './supabase.js'
import { takesDate } from './posterDate.js'

// 📅 Things worth posting about: notices, the club calendar (gradings, comps, shows) and the shared Google calendars.
// The same event in two places is only listed once; a notice wins because it has the poster and details.
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function kindOf(title) {
  const t = title.toLowerCase()
  if (/grading/.test(t)) return 'grading'
  if (/photo ?shoot/.test(t)) return 'photoshoot'
  if (/course|seminar|workshop|boot ?camp/.test(t)) return 'course'
  if (/\bshow\b|awards/.test(t)) return 'show'
  if (/\bopen\b|championship|\bcomps?\b|competition|\bcup\b|nationals|europeans|worlds|slam|tournament/.test(t)) return 'comp'
  return null
}
export const EVENT_ICON = { grading: '🥋', photoshoot: '📸', course: '📚', show: '🏆', comp: '🔥' }
const clean = t => t.replace(/^[^\p{L}\p{N}]+/u, '').replace(/\bS\/D\b/i, 'Self Defence').trim()
const THEME = [/self.?defence/i, /nunchaku/i, /photo ?shoot/i, /black belt course|brown.*belt course/i]
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase()
const clubsFor = e => e.kind === 'show' ? ['PKA', 'KRBA', 'KR'] : ['PKA', 'KRBA', 'KR'].includes(e.team) ? [e.team] : /box/i.test(e.title) ? ['KRBA'] : e.kind === 'comp' ? ['KR'] : ['PKA']

async function google(from, to) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return []
    const res = await fetch(`/.netlify/functions/calendar-events?from=${from}&to=${to}`, { headers: { Authorization: `Bearer ${session.access_token}` } })
    return (await res.json()).events || []
  } catch { return [] }                                   // the club's own calendar still works
}

export async function loadClubEvents() {
  const today = iso(new Date()), end = new Date(); end.setDate(end.getDate() + 390)
  const [{ data: notices }, { data: fixtures }, { data: shows }, g] = await Promise.all([
    supabase.from('courses').select('id, title, start_date, location, price, poster_url').order('start_date'),
    supabase.from('fixtures').select('id, title, date, venue, team, status').gte('date', today).order('date'),
    supabase.from('show_events').select('id, name, event_date, venue, status').gte('event_date', today),
    google(today, iso(end)),
  ])
  const upcoming = []
  const add = e => {
    e.title = clean(e.title || ''); e.kind = e.kind || kindOf(e.title)
    if (!e.title || !e.kind || !e.date || e.date < today) return
    const twin = upcoming.find(x => x.date === e.date && (same(x.title, e.title) || (x.kind === e.kind && e.kind !== 'comp')))
    if (twin) { twin.place ||= e.place; twin.team ||= e.team } else upcoming.push(e)
  }
  const fromNotice = n => ({ id: `n-${n.id}`, title: n.title, date: n.start_date, place: n.location || '', price: n.price || '', poster: n.poster_url || null, kind: kindOf(n.title || '') || 'course' })
  ;(notices || []).forEach(n => add(fromNotice(n)))
  ;(shows || []).filter(s => s.status !== 'draft').forEach(s => add({ id: `s-${s.id}`, title: s.name, date: s.event_date, place: s.venue || '', kind: 'show' }))
  ;(fixtures || []).filter(f => f.title && !/cancel/i.test(f.status || '') && !/\bbout\b/i.test(f.title)).forEach(f => add({ id: `f-${f.id}`, title: f.title, date: f.date, place: f.venue || '', team: f.team }))
  // Google calendars also hold bookings and people's names, so only clear club events are taken from them
  g.filter(e => !/intro|1.?2.?1|one.to.one|\bbout\b/i.test(`${e.feed} ${e.title}`) && kindOf(e.title)).forEach(e =>
    add({ id: `g-${e.id.replace(/[^a-z0-9]+/gi, '-').slice(0, 80)}`, title: e.title, date: iso(new Date(e.start)), place: '', team: /box/i.test(e.feed) ? 'KRBA' : null }))
  // no poster of its own: offer the one from the last notice of the same name (its printed date will need checking)
  const past = (notices || []).filter(n => n.start_date < today).map(fromNotice).reverse()
  upcoming.forEach(e => {
    // a "DATE TBC" poster of the same kind is best: the date gets written in
    const tbc = !e.poster && past.find(p => p.kind === e.kind && takesDate(p.poster))
    if (tbc) e.poster = tbc.poster
    const old = past.find(p => same(p.title, e.title)) || past.find(p => p.kind === e.kind && e.kind === 'grading') || past.find(p => THEME.some(t => t.test(p.title) && t.test(e.title)))
    if (old) { e.place ||= old.place; if (!e.poster && old.poster) { e.poster = old.poster; e.posterFrom = old.date } }
    e.stamp = takesDate(e.poster)
  })
  const again = past.filter((p, i) => !upcoming.some(e => same(e.title, p.title)) && past.findIndex(x => same(x.title, p.title)) === i)
    .map(p => ({ ...p, past: true, was: p.date, date: null, posterFrom: p.date }))
  return [...upcoming.sort((a, b) => a.date.localeCompare(b.date)), ...again].flatMap(e => clubsFor(e).map(club => ({ ...e, club })))
}

const longDay = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '[date]'
export const shortDay = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''
// [short, friendly, question]. when: '7' = the reminder a week before
export function eventCaptions(e, when) {
  const d = longDay(e.date), at = e.place ? `at ${e.place}` : 'at [place]', t = e.title
  const set = {
    grading: [`${t} 🥋 ${d}.`, `${t} is coming up 🥋 ${d} ${at}. Not sure if you’re ready? Have a word with your coach. [How to book].`, `Who’s grading next? 🥋 ${d} ${at}. Tell us which belt you’re going for 👇`],
    course: [`${t} 📚 ${d}.`, `${t} 📚 ${d} ${at}. A great chance to learn something new. [Price]. Message us to book your place.`, `Who’s joining us? 📚 ${t}, ${d} ${at}. [Price]. Tag someone who’d enjoy it 👇`],
    photoshoot: [`${t} 📸 ${d}.`, `${t} 📸 ${d} ${at}. Clean kit, big smiles and your best stance. [How to book].`, `What’s your best pose? 📸 ${t}, ${d} ${at}. [How to book] 👇`],
    show: [`${t} 🏆 ${d}.`, `Save the date 🏆 ${t}, ${d} ${at}. The whole club in one room. [Tickets].`, `Who’s coming? 🏆 ${t}, ${d} ${at}. [Tickets] 👇`],
    comp: [`Next up: ${t} 🔥 ${d}.`, `Next up: ${t} 🔥 ${d}. The team’s been putting the work in. Come and get behind them.`, `Who’s coming to support? 🔥 ${t}, ${d} 👇`],
  }[e.kind].map(s => when === '7' ? `One week to go ⏳ ${s}` : s)
  return e.club === 'KRBA' ? set.map(s => s.replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, '').trim()) : set
}
export const eventKey = (e, when) => `event:${e.id}:${e.club}${when ? ':' + when : ''}`
const shift = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return iso(x) }
// 🗓 In the planner: a save-the-date four weeks before, and a reminder a week before
export function eventPosts(events, ym, club, tags) {
  return events.filter(e => e.club === club && !e.past).flatMap(e => [['28', 'Save the date'], ['7', 'Reminder']].map(([w, l]) => ({
    key: eventKey(e, w), date: shift(e.date, -Number(w)), icon: EVENT_ICON[e.kind], format: 'post', event: e, title: `${l}: ${e.title}`,
    caption: `${eventCaptions(e, w)[1]}\n\n${tags}`, note: `${e.title}: ${shortDay(e.date)}.` }))).filter(s => s.date.startsWith(ym))
}
export function eventIdeas(events, tagsFor) {
  return events.map(e => ({
    key: eventKey(e), type: 'event', event: e, past: !!e.past, icon: EVENT_ICON[e.kind], brand: e.club, date: e.date || e.was, title: e.title, headline: e.title, subline: [shortDay(e.date), e.place].filter(Boolean).join(' · '),
    people: [], hidden: 0, when: e.past ? `last run ${shortDay(e.was)}` : shortDay(e.date),
    note: [e.price && `Price on the notice: ${e.price}.`, e.stamp && 'The date is written onto the notice poster for you.', e.posterFrom && `The poster is from the ${shortDay(e.posterFrom)} notice, so check the date printed on it.`].filter(Boolean).join(' ') || null,
    caption: `${eventCaptions(e)[1]}\n\n${tagsFor(e.club)}`,
  }))
}
// the post's own event, from its key
export const eventOf = (key, events) => key?.startsWith('event:') ? events.find(e => key === eventKey(e) || key.startsWith(eventKey(e) + ':')) : null
