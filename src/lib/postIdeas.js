import { supabase } from './supabase.js'
import { fetchAll } from './fetchAll.js'
import { loadClubEvents, eventIdeas } from './clubEvents.js'
import { monthPlan, planKey, shiftMonth } from './yearPlan.js'
import { ATHLETES, ATHLETE_IDEAS } from './athletes.js'

// 📸 Post ideas built from what's already in the app.
// SAFEGUARDING: a person only ever appears if their student record says media consent = 'Yes'
// (blank / No / Limited are all left out). Under-18s -- and anyone whose age isn't known --
// show as first name + initial, and no idea ever includes a venue, school or age.

export const BRANDS = {
  KR:   { label: 'KR',   colour: '#FF3B3B', logo: '/kr-logo.png' },
  PKA:  { label: 'PKA',  colour: '#FFD400', logo: '/images/pka-logo.png' },
  F2F:  { label: 'F2F',  colour: '#39FF88', logo: '/logos/f2f-logo.png' },
  KRBA: { label: 'KRBA', colour: '#2F9BFF', logo: '/logos/krba-logo.png' },
  ...Object.fromEntries(ATHLETES.map(a => [a.code, { label: a.first, colour: '#A855F7', logo: '/logos/krba-logo.png', athlete: true }])),
}
const TAGS = '#KRCentre #TeamKodeRed #Derby'

const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ageOf = dob => {
  if (!dob) return null
  const b = new Date(dob + 'T12:00:00'), n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
  return a
}
export function postName(st) {
  const m = st?.members || {}
  const first = (m.first_name || '').trim(), last = (m.last_name || '').trim()
  const age = ageOf(m.date_of_birth)
  if (age != null && age >= 18) return `${first} ${last}`.trim()
  return `${first}${last ? ' ' + last[0].toUpperCase() + '.' : ''}`   // child or age unknown
}
export const consentOk = st => st?.media_restriction === 'Yes'
// Names in captions and graphics: everyone can be NAMED. Anyone without media consent is always
// first name + last initial (whatever their age), and is never in a photo or video -- the
// post's Look only offers media that has passed the consent check.
export function nameFor(st) {
  if (!st) return ''
  if (consentOk(st)) return postName(st)
  const first = (st.members?.first_name || '').trim(), last = (st.members?.last_name || '').trim()
  return `${first}${last ? ' ' + last[0].toUpperCase() + '.' : ''}`
}
const listNames = names => names.length <= 1 ? (names[0] || '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
const plural = (n, one, many) => (n === 1 ? one : many)

// everyone named; noPhoto = how many have no media consent (named only, never in photos)
function pick(ids, byId) {
  const seen = new Set(), people = []
  let hidden = 0
  for (const id of ids) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    const st = byId[id]
    if (!st) continue
    people.push({ id, name: nameFor(st), noConsent: !consentOk(st) })
    if (!consentOk(st)) hidden++
  }
  return { people, hidden }
}

export async function loadPostIdeas(days = 30) {
  const today = new Date()
  const since = isoDay(new Date(Date.now() - days * 864e5))
  const todayIso = isoDay(today)

  const [{ data: students }, { data: planned }] = await Promise.all([
    fetchAll(() => supabase.from('students').select('id, media_restriction, discipline, is_kr, members(first_name, last_name, date_of_birth, status, joined_date)').order('id')),
    supabase.from('marketing_posts').select('idea_key').not('idea_key', 'is', null),
  ])
  const byId = Object.fromEntries((students || []).map(s => [s.id, s]))
  const plannedKeys = new Set((planned || []).map(p => p.idea_key))
  const ideas = []
  const add = idea => { if (idea.people.length || idea.allowEmpty) ideas.push({ ...idea, planned: plannedKeys.has(idea.key) }) }

  // 1. Gradings: ONE post per grading day (per brand), every belt listed in it
  const { data: grads } = await supabase.from('grading_expressions').select('student_id, grading_for, grading_date, discipline')
    .gte('grading_date', since).lte('grading_date', todayIso)
  const gGroups = {}
  ;(grads || []).forEach(g => { const k = `${g.grading_date}|${g.discipline === 'KRBA' ? 'KRBA' : 'PKA'}`; (gGroups[k] ||= []).push(g) })
  Object.entries(gGroups).forEach(([k, rows]) => {
    const [date, brand] = k.split('|')
    const { people, hidden } = pick(rows.map(r => r.student_id), byId)
    const byBelt = {}
    rows.forEach(r => { if (byId[r.student_id]) (byBelt[(r.grading_for || 'New').trim()] ||= []).push(nameFor(byId[r.student_id])) })
    const lines = Object.entries(byBelt).map(([belt, names]) => `🥋 ${belt}: ${listNames([...new Set(names)])}`)
    add({
      key: `grading:${date}:${brand}`, type: 'grading', icon: '🥋', date, brand, people, hidden,
      title: `Grading results — ${people.length} new ${plural(people.length, 'belt', 'belts')}`,
      headline: 'Grading results', subline: `${people.length} new ${plural(people.length, 'belt', 'belts')} — congratulations!`,
      note: 'Check everyone on the list passed before posting.',
      caption: `Grading results are in! 🥋🔥\n\nHuge congratulations to everyone who graded:\n\n${lines.join('\n')}\n\nAll that hard work paying off. So proud of you all!\n\n${TAGS} #Kickboxing #Grading`,
    })
  })

  // 1b. Class Champ belt winners: ONE post per month, everyone who won the belt that month
  const monthStart = since.slice(0, 8) + '01'
  const { data: champs } = await supabase.from('points_log').select('student_id, awarded_at').eq('point_type', 'Class Champ').gte('awarded_at', monthStart)
  const cGroups = {}
  ;(champs || []).forEach(c => {
    const st = byId[c.student_id]; if (!st) return
    const brand = st.discipline === 'KRBA' ? 'KRBA' : 'PKA'
    ;(cGroups[`${String(c.awarded_at).slice(0, 7)}|${brand}`] ||= []).push(c)
  })
  Object.entries(cGroups).forEach(([k, rows]) => {
    const [month, brand] = k.split('|')
    const { people, hidden } = pick(rows.map(r => r.student_id), byId)
    const wins = {}
    rows.forEach(r => { if (byId[r.student_id]) wins[r.student_id] = (wins[r.student_id] || 0) + 1 })
    const names = Object.entries(wins).sort((a, b) => b[1] - a[1]).map(([id, n]) => `${nameFor(byId[id])}${n > 1 ? ` ×${n}` : ''}`)
    const monthName = new Date(month + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    const done = month < todayIso.slice(0, 7)
    add({
      key: `champs:${month}:${brand}`, type: 'champs', icon: '🏅', date: done ? `${month}-28` : todayIso, brand, people, hidden,
      title: `Class Champ belt winners — ${monthName}`, headline: 'Class Champs', subline: monthName,
      note: done ? 'Class Champ pictures do best — use photos from the classes if there are any.' : 'Month not finished yet — best posted after the last class of the month.',
      caption: `Our Class Champ belt winners for ${monthName}! 🏅\n\n${listNames(names)} — best in class and wearing the belt. Brilliant effort, every one of you!\n\nWho's taking it next month? 👀\n\n${TAGS} #ClassChamp`,
    })
  })

  // 2. Club awards: the latest year with winners
  const { data: aw } = await supabase.from('awards_categories').select('year, name, winner_name, winner_student_id').not('winner_student_id', 'is', null).order('year', { ascending: false })
  const lastYear = aw?.[0]?.year
  if (lastYear) {
    const rows = aw.filter(a => a.year === lastYear)
    const { people, hidden } = pick(rows.map(r => r.winner_student_id), byId)
    const groups = awardGroups(rows, byId)
    const lines = groups.map(g => `${g.icon} ${g.label}: ${g.names.join(g.ranked ? ' · ' : ', ')}`)
    add({
      key: `awards:${lastYear}`, type: 'awards', icon: '🏆', date: `${lastYear}-12-31`, brand: 'KR', people, hidden, groups,
      title: `Club award winners ${lastYear}`, headline: `Award winners ${lastYear}`, subline: 'KR Centre club awards',
      caption: `Our ${lastYear} club award winners! 🏆\n\n${lines.join('\n')}\n\nWell deserved, every one of you. ${TAGS} #Awards`,
    })
  }

  // 3. Fight records updated recently
  const { data: rec, error: recErr } = await supabase.from('students').select('id, discipline, wins, losses, draws, record_updated_at')
    .gte('record_updated_at', since).gt('wins', 0)
  if (!recErr) (rec || []).forEach(r => {
    const { people, hidden } = pick([r.id], byId)
    if (!people.length) return
    const w = r.wins || 0, l = r.losses || 0, d = r.draws || 0
    const brand = r.discipline === 'KRBA' ? 'KRBA' : 'KR'
    add({
      key: `record:${r.id}:${String(r.record_updated_at).slice(0, 10)}`, type: 'record', icon: '🥊', date: String(r.record_updated_at).slice(0, 10), brand, people, hidden,
      title: `${people[0].name} — record ${w}-${l}-${d}`, headline: people[0].name, subline: `Record ${w}W ${l}L ${d}D`,
      note: 'Add the event name and result to the caption.',
      caption: `Another one for ${people[0].name}! 🥊🔥 Record now ${w}W ${l}L ${d}D.\n\nProud of the work going in. ${TAGS} #Fight`,
    })
  })

  // 4. Coach-confirmed PBs
  const { data: pbs } = await supabase.from('points_pending').select('student_id, label, detail, decided_at').eq('kind', 'pb').eq('status', 'approved').gte('decided_at', since)
  const okPbs = (pbs || []).filter(p => byId[p.student_id])
  if (okPbs.length) {
    const { people, hidden } = pick((pbs || []).map(p => p.student_id), byId)
    const lines = okPbs.map(p => `💪 ${nameFor(byId[p.student_id])} — ${p.label.replace(/^PB:\s*/, '').replace(/\s*\(.*\)\s*$/, '')}: ${String(p.detail || '').replace(/\s*\(was.*\)$/, '')}`)
    const last = okPbs.map(p => String(p.decided_at).slice(0, 10)).sort().pop()
    add({
      key: `pbs:${last}`, type: 'pb', icon: '💪', date: last, brand: 'F2F', people, hidden,
      title: `${okPbs.length} new ${plural(okPbs.length, 'PB', 'PBs')}`, headline: 'New PBs', subline: 'Hard work = results',
      caption: `New PBs! 💪📈\n\n${lines.join('\n')}\n\nThe work is working. ${TAGS} #PB #FitIIFight`,
    })
  }

  // 5. Session milestones
  const { data: ms } = await supabase.rpc('kc_session_milestones', { p_days: days })
  const mGroups = {}
  ;(ms || []).forEach(m => { (mGroups[m.milestone] ||= []).push(m) })
  Object.entries(mGroups).forEach(([n, rows]) => {
    const { people, hidden } = pick(rows.map(r => r.student_id), byId)
    const last = rows.map(r => r.reached_on).sort().pop()
    add({
      key: `milestone:${n}:${last}`, type: 'milestone', icon: '🎯', date: last, brand: 'KR', people, hidden,
      title: `${n} sessions club`, headline: `${n} sessions`, subline: 'Consistency is king',
      caption: `${n} sessions! 🎯 Massive well done to ${listNames(people.map(p => p.name))} — turning up week after week is what it's all about.\n\n${TAGS} #Consistency`,
    })
  })

  // 6. New adult members (children are never included in welcome posts)
  const joiners = (students || []).filter(s => s.members?.status === 'active' && s.members?.joined_date >= since && (ageOf(s.members?.date_of_birth) ?? 0) >= 18)
  if (joiners.length) {
    const { people, hidden } = pick(joiners.map(s => s.id), byId)
    const last = joiners.map(s => s.members.joined_date).sort().pop()
    add({
      key: `welcome:${last}`, type: 'welcome', icon: '👋', date: last, brand: 'KR', people, hidden,
      title: `Welcome ${people.length} new ${plural(people.length, 'member', 'members')}`, headline: 'Welcome to the team', subline: 'New members',
      note: 'Adults only. Check they are happy to be welcomed publicly.',
      caption: `A big welcome to our newest members! 👋\n\n${listNames(people.map(p => p.name))} — great to have you with us.\n\nThinking about starting? Message us to book a free trial. ${TAGS}`,
    })
  }

  // 7. Birthdays in the next 7 days (no ages ever shown)
  const soon = []
  for (let i = 0; i < 7; i++) { const d = new Date(today); d.setDate(d.getDate() + i); soon.push(isoDay(d).slice(5)) }
  const bdays = (students || []).filter(s => s.members?.status === 'active' && s.members?.date_of_birth && soon.includes(s.members.date_of_birth.slice(5)))
  if (bdays.length) {
    const { people, hidden } = pick(bdays.map(s => s.id), byId)
    const weekKey = isoDay(today)
    add({
      key: `birthdays:${weekKey.slice(0, 4)}-w${Math.ceil((((today - new Date(today.getFullYear(), 0, 1)) / 864e5) + 1) / 7)}`, type: 'birthday', icon: '🎂', date: todayIso, brand: 'KR', people, hidden,
      title: `${people.length} ${plural(people.length, 'birthday', 'birthdays')} this week`, headline: 'Happy birthday', subline: 'From all at KR',
      caption: `Happy birthday to ${listNames(people.map(p => p.name))}! 🎂🎉 Have a great one from everyone at the club.\n\n${TAGS}`,
    })
  }

  // 📊 Round-ups: last month (all month long) and the year (December and January). Numbers only, no names.
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const lmFrom = isoDay(lastMonth), lmTo = isoDay(new Date(now.getFullYear(), now.getMonth(), 0))
  const lmName = lastMonth.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  try {
    const m = await roundUp(lmFrom, lmTo)
    if (m.any) add({
      key: `roundup:${lmFrom.slice(0, 7)}`, type: 'roundup', icon: '📊', date: lmTo, brand: 'KR', people: [], hidden: 0, allowEmpty: true,
      title: `${lmName} round-up`, headline: `${lastMonth.toLocaleDateString('en-GB', { month: 'long' })} round-up`, subline: m.lines.slice(0, 3).join(' · '),
      note: 'Numbers come from the app. Add a photo or two from the month.',
      caption: `That's a wrap on ${lmName}! 📊\n\n${m.lines.map(l => '✅ ' + l).join('\n')}\n\nThank you to every athlete, parent and coach. On to the next one! 💪\n\n${TAGS}`,
    })
  } catch { /* round-ups are optional */ }
  const ry = now.getMonth() === 11 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : null
  if (ry) {
    try {
      const y = await roundUp(`${ry}-01-01`, `${ry}-12-31`)
      if (y.any) add({
        key: `roundup:${ry}`, type: 'roundup', icon: '🎆', date: `${ry}-12-31`, brand: 'KR', people: [], hidden: 0, allowEmpty: true,
        title: `${ry} — the year in numbers`, headline: `${ry} in numbers`, subline: y.lines.slice(0, 3).join(' · '),
        note: 'Registers in the app only go back to July 2026, so session numbers are from then. Pair it with the awards post.',
        caption: `What a year! ${ry} in numbers 🎆\n\n${y.lines.map(l => '🔥 ' + l).join('\n')}\n\nThank you for being part of the KR family. Here's to next year! 🥂\n\n${TAGS}`,
      })
    } catch { /* optional */ }
  }

  ideas.sort((a, b) => String(b.date).localeCompare(String(a.date)))
  // 📋 content-plan ideas come back on their own frequency (weekly / fortnightly / monthly / quarterly / off)
  const { data: fq } = await supabase.from('settings').select('value').eq('key', 'plan_frequency').maybeSingle()
  const freqs = fq?.value || {}
  // ✨ your own ideas, and what's been hidden or uploaded on any idea
  const [events, { data: own }, { data: st }] = await Promise.all([loadClubEvents().catch(() => []), supabase.from('post_ideas').select('*').order('created_at', { ascending: false }), supabase.from('post_idea_state').select('*')])
  const state = Object.fromEntries((st || []).map(r => [r.idea_key, r]))
  // (a copy of the blank belt-winners post isn't shown: the real blank is under Class Champs)
  const mine = (own || []).filter(r => !(/^Class Champ belt winners/.test(r.title) && /\[winners/i.test(r.caption || ''))).map(r => ({ slug: `own-${r.id}`, id: r.id, own: true, icon: '✨', brand: r.brand, title: r.title, headline: r.title, subline: '', freq: r.freq, link: r.link,
    ownNote: r.note, ownCaption: r.caption, note: r.note, caption: r.caption || '' }))
  const withState = i => { const stateKey = i.stateKey ? i.stateKey : i.slug ? `plan:${i.slug}` : i.key; return { ...i, stateKey, trashed: !!state[stateKey]?.hidden, files: state[stateKey]?.files || [], savedCaption: state[stateKey]?.caption || null, savedMedia: state[stateKey]?.media_ids || [] } }
  const tagsFor = c => ({ PKA: '#DerbyPKA #Kickboxing #Derby', KRBA: '#KRBA #Boxing #Derby', KR: '#TeamKodeRed #Kickboxing #Derby' }[c])
  const dated = eventIdeas(events, tagsFor).map(i => ({ ...i, planned: plannedKeys.has(i.key) || plannedKeys.has(`${i.key}:28`) }))
  // 🏅 a blank belt-winners post for the next month without one, to put in the planner early. It uses the plan's own key, so it's never there twice.
  const blanks = []
  for (let n = 1; n < 14 && !blanks.length; n++) {
    const post = shiftMonth(todayIso.slice(0, 7), n), month = shiftMonth(post, -1), key = planKey(post, 'PKA', 'belts')
    if (plannedKeys.has(key) || ideas.some(i => i.key === `champs:${month}:PKA`)) continue
    const p = monthPlan(post, 'PKA', 3).find(x => x.key === key)
    if (p) blanks.push({ key, stateKey: 'champs-blank', type: 'champs', blank: true, icon: '🏅', date: p.date, day: p.date, brand: 'PKA', people: [], hidden: 0, title: p.title, headline: 'Class Champs', subline: p.title.split(': ')[1],
      when: '🔁 Monthly · blank, the winners go in later', caption: p.caption, note: 'Add it now to hold the day. Once the month’s classes are done, open the post and press “Put the winners in”.' })
  }
  return [...blanks, ...ideas, ...dated, ...[...mine, ...PLAN_IDEAS, ...ATHLETE_IDEAS(todayIso.slice(0, 7))].map(i => {
    const freq = freqs[i.slug] || i.freq || 'monthly'
    const key = `plan:${i.slug}:${periodKey(freq, today)}`
    return { ...i, key, freq, type: 'plan', date: todayIso, people: [], hidden: 0, allowEmpty: true,
      caption: i.own || i.tagged ? i.caption : `${i.caption}\n\n${TAGS}`, planned: plannedKeys.has(key) }
  }).sort((a, b) => (a.freq === 'off') - (b.freq === 'off'))].map(withState)
}

export const FREQS = ['weekly', 'fortnightly', 'monthly', 'quarterly', 'off']
export const FREQ_LABEL = { once: '1️⃣ Once', weekly: '🔁 Weekly', fortnightly: '🔁 Every 2 weeks', monthly: '🔁 Monthly', quarterly: '🔁 Every 3 months', off: '⏸ Off' }
function periodKey(freq, d) {
  const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  const wk = Math.floor(monday.getTime() / (7 * 864e5))
  if (freq === 'once') return 'once'
  if (freq === 'weekly') return isoDay(monday)
  if (freq === 'fortnightly') return `f${Math.floor(wk / 2)}`
  if (freq === 'quarterly') return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`
  return isoDay(d).slice(0, 7)
}

// Numbers for a round-up post between two dates (inclusive). Counts only, so no consent issue.
async function roundUp(from, to) {
  const toEnd = to + 'T23:59:59'
  const cnt = async q => { const { count, error } = await q; return error ? 0 : count || 0 }
  const [sessions, belts, champs, joined, comps] = await Promise.all([
    cnt(supabase.from('attendance').select('*', { count: 'exact', head: true }).eq('present', true).gte('session_date', from).lte('session_date', to)),
    cnt(supabase.from('grading_expressions').select('*', { count: 'exact', head: true }).gte('grading_date', from).lte('grading_date', to)),
    cnt(supabase.from('points_log').select('*', { count: 'exact', head: true }).eq('point_type', 'Class Champ').gte('awarded_at', from).lte('awarded_at', toEnd)),
    cnt(supabase.from('members').select('id', { count: 'exact', head: true }).gte('joined_date', from).lte('joined_date', to)),
    supabase.from('fixtures').select('id, title').gte('date', from).lte('date', to),
  ])
  const compList = (comps.data || []).filter(c => c.title)
  let compAthletes = 0
  if (compList.length) compAthletes = new Set(((await supabase.from('fixture_athletes').select('student_id').in('fixture_id', compList.map(c => c.id))).data || []).map(r => r.student_id)).size
  const lines = []
  if (sessions) lines.push(`${sessions.toLocaleString()} training sessions attended`)
  if (joined) lines.push(`${joined} new ${joined === 1 ? 'member' : 'members'} welcomed`)
  if (belts) lines.push(`${belts} new ${belts === 1 ? 'belt' : 'belts'} at gradings`)
  if (champs) lines.push(`${champs} Class Champ ${champs === 1 ? 'belt' : 'belts'} won`)
  if (compList.length) lines.push(`${compList.length} ${compList.length === 1 ? 'competition' : 'competitions'}${compAthletes ? ` with ${compAthletes} athletes competing` : ''}`)
  return { lines, any: lines.length > 0 }
}

// 📋 Evergreen ideas from the club's content plan (PKA Social media plan.xlsx). Mix: ⅓ promote, ⅓ interact, ⅓ share.
// No people are named, so there's nothing to consent-check here -- but any photo/video used still is.
export const PLAN_IDEAS = [
  { slug: 'tonights-session', freq: 'weekly', mix: 'Share', icon: '🎬', brand: 'KR', title: 'Short clip of tonight’s session', headline: 'Tonight’s session', subline: 'KR Centre', note: 'A 10–20 s clip from tonight. Check who’s in it.', caption: 'Tonight’s session 🔥 This is what it’s all about.' },
  { slug: 'training-tip', freq: 'weekly', mix: 'Share', icon: '💡', brand: 'KRBA', title: 'Training tip', headline: 'Training tip', subline: 'Hands home after every punch', caption: 'Training tip 💡 Bring your hands home after every punch — that’s when you get caught. Practise it slow, then fast.' },
  { slug: 'progression', mix: 'Promote', icon: '📈', brand: 'PKA', title: 'Progression video — then and now', headline: 'Then and now', subline: 'Progress takes time', note: 'Pair an old clip with a recent one of the same student (consent for both).', caption: 'Then ➡️ now. Every session counts. 📈 Proud of the progress!' },
  { slug: 'throwback', mix: 'Share', when: '2 weeks after Then and now', icon: '📼', brand: 'PKA', title: 'Throwback', headline: 'Throwback', subline: 'Who do you recognise?', note: 'An old club photo or clip. Added to the calendar two weeks after the latest Then and now, so they’re spread out.', caption: 'Throwback 📼 [event, year]. Who do you recognise? Tag them below 👇\n\n#Throwback #DerbyPKA' },
  { slug: 'throwback-to-now', mix: 'Share', icon: '⏪', brand: 'PKA', title: 'Pathways: throwback to now', headline: 'Throwback to now', subline: 'Where it started', note: 'Junior to coach / leader / competitor pathways.', caption: 'Throwback ⏪ From first class to where they are now — leadership, competing, coaching. This is the pathway.' },
  { slug: 'new-starters', mix: 'Promote', icon: '👋', brand: 'PKA', title: 'New starters welcome — free first class', headline: 'Start this week', subline: 'Free first class', caption: 'Thinking about starting? 👋 Beginners are always welcome — your first class is free. Message us to book.' },
  { slug: 'train-as-family', mix: 'Promote', icon: '👨‍👩‍👧', brand: 'PKA', title: 'Train as a family', headline: 'Train as a family', subline: 'Non-contact kickboxing for all ages', caption: 'Train together 👨‍👩‍👧 Family-friendly, non-contact kickboxing — fitness, confidence and fun for all ages. Message us for a free first class.' },
  { slug: 'ladies-only', mix: 'Promote', icon: '💪', brand: 'KR', title: 'Ladies only sessions', headline: 'Ladies only', subline: 'Fitness and confidence', note: 'Add the session day and time.', caption: 'Ladies only 💪 Get fit, build confidence and learn real skills in a supportive class. Message us to book in.' },
  { slug: 'self-defence', mix: 'Promote', icon: '🌙', brand: 'KR', title: 'Darker evenings — self-defence', headline: 'Darker evenings', subline: 'Feel confident getting home', caption: 'Darker evenings 🌙 Build the skills and confidence to look after yourself. Message us to try a class.' },
  { slug: 'whats-happening', mix: 'Share', icon: '📣', brand: 'KR', title: 'What’s happening in the club this week', headline: 'This week at the club', subline: 'KR Centre', caption: 'This week at the club 📣 [add what’s on: gradings, comps, socials, class changes]' },
  { slug: 'upcoming-events', mix: 'Promote', icon: '📅', brand: 'KR', title: 'Upcoming events', headline: 'Coming up', subline: 'Save the date', note: 'Add the event name and date.', caption: 'Coming up 📅 [event + date]. Save the date!' },
  { slug: 'parking-times', mix: 'Promote', icon: '🅿️', brand: 'KR', title: 'On-site parking + class times', headline: 'Free on-site parking', subline: 'Class times in the comments', note: 'Add this week’s class times.', caption: 'Free on-site parking 🅿️ and classes for every age and level. Class times below 👇' },
  { slug: 'positive-feedback', mix: 'Share', icon: '⭐', brand: 'PKA', title: 'Positive feedback from a parent / member', headline: '“…”', subline: 'What our members say', note: 'Use a real review only, with their OK. Never make one up.', caption: 'What our members say ⭐ [paste a real review, with their permission]' },
  { slug: 'kickboxing-legends', mix: 'Interact', icon: '🏆', brand: 'KR', title: 'Kickboxing legends — who’s your favourite?', headline: 'Kickboxing legends', subline: 'Who’s your favourite?', caption: 'Kickboxing legends 🏆 Who’s the best fighter you’ve ever watched? Tell us below 👇' },
  { slug: 'brain-teaser', mix: 'Interact', icon: '🧠', brand: 'PKA', title: 'Brain teaser / name the technique', headline: 'Name the technique', subline: 'Answers below 👇', caption: 'Brain teaser 🧠 Can you name this technique? Answers below 👇' },
  { slug: 'giveaway', mix: 'Interact', icon: '🎁', brand: 'KR', title: 'Giveaway', headline: 'Giveaway', subline: 'Like, share, tag a friend', note: 'Add the prize and closing date.', caption: 'GIVEAWAY 🎁 [prize]. To enter: like, share and tag a friend who should train with you. Closes [date].' },
  { slug: 'funny-quote', mix: 'Interact', icon: '😂', brand: 'KR', title: 'Funny quote share', headline: '“…”', subline: 'Tag someone this is', caption: 'Tag someone this is 😂' },
  { slug: 'quality-kickboxing', mix: 'Promote', icon: '🥋', brand: 'PKA', title: 'Quality kickboxing — what makes us different', headline: 'Quality kickboxing', subline: 'Qualified coaches · proven pathway', caption: 'Quality kickboxing 🥋 Qualified coaches, a proven grading pathway and a club that feels like family.' },
  { slug: 'share-kode-red', mix: 'Share', icon: '🔴', brand: 'PKA', title: 'Share a Team Kode Red post', headline: 'Team Kode Red', subline: 'Our competition team', caption: 'Our Team Kode Red fighters doing the club proud 🔴' },
]

// Awards in a set order, winners of the same award together (Best newcomer: A, B, C);
// numbered awards (Dragon House #1, #2, #3) become one ranked line: 1st A · 2nd B · 3rd C.
const AWARD_ORDER = ['student of the year', 'most improved', 'most committed', 'most determined', 'best newcomer',
  'coaches fighter', 'fighters fighter', 'junior leader', 'tinys leader', 'kr athlete league winner', 'krba athlete league winner',
  'athlete league', 'student house winner', 'dragon house', 'ice house', 'jet house', 'super house']
const ORD = ['1st', '2nd', '3rd', '4th', '5th']
export function awardGroups(rows, byId) {
  const g = {}
  rows.forEach(r => {
    const st = byId[r.winner_student_id]; if (!st) return
    const m = String(r.name).match(/^(.*?)\s*#\s*(\d+)\s*$/)
    const label = (m ? m[1] : r.name).trim()
    const k = label.toLowerCase()
    ;(g[k] ||= { label, ranked: !!m, icon: /house/i.test(label) ? '🏠' : /league/i.test(label) ? '📊' : '🏆', items: [] })
      .items.push({ pos: m ? Number(m[2]) : 0, name: nameFor(st) })
  })
  const rank = k => { const i = AWARD_ORDER.findIndex(o => k.startsWith(o)); return i < 0 ? 99 : i }
  return Object.entries(g).sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0])).map(([, v]) => ({
    label: v.label, icon: v.icon, ranked: v.ranked,
    names: v.ranked ? v.items.sort((a, b) => a.pos - b.pos).map(x => `${ORD[x.pos - 1] || x.pos + 'th'} ${x.name}`) : v.items.map(x => x.name),
  }))
}
