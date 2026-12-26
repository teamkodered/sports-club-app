// 🗓 The club's posting year: a monthly advert per club plus a repeating month of posts.
// Everything here is a SUGGESTION until it is added to the calendar (marketing_posts).
// [square brackets] = something for the admin to fill in before posting.

import { ATHLETES, ATHLETE_SLOTS, ATHLETE_PUSH, athleteOf, athleteStyles, athleteText, isAthlete, plainSlug } from './athletes.js'

export const CLUBS = [['PKA', 'PKA'], ['KRBA', 'KRBA'], ['KR', 'TKR']]
const TAG = { PKA: '#DerbyPKA #Kickboxing #Derby', KRBA: '#KRBA #Boxing #Derby', KR: '#TeamKodeRed #Kickboxing #Derby' }

// month (1-12) -> theme, and each club's advert: [headline, caption]
export const MONTHS = {
  1: { theme: 'New starters', PKA: ['Fancy trying something new?', 'New year, new hobby 🥋 Beginners are always welcome and your first class is free. Message us to book in.'],
    KRBA: ['Round one.', 'Thinking about boxing this year? Start here. [Days and times]. Message us to book in.'],
    KR: ['Your season starts now', 'Fight team 🔴⚫ Ready to push yourself? [Days and times]. Message us to come and train.'] },
  2: { theme: 'Train together', PKA: ['Bring a friend!', 'Bring a Friend February 👯 Bring someone along to class this month. [Offer].'],
    KRBA: ['Bring your mate.', 'Bring a friend February. Same gym, twice the work rate. [Offer].'],
    KR: ['Bring your sparring partner', 'Bring a friend February 🔥 Bring someone who can keep up. [Offer].'] },
  3: { theme: 'Women in the club', PKA: ['Kick off your heels, Mum!', 'Mother’s Day treat 💐 Bring Mum to class. [Offer].'],
    KRBA: ['Women box here.', 'All levels, no experience needed. [Days and times].'],
    KR: ['She did. You can.', 'The women of Kode Red 🏆 Want to join them? [Days and times].'] },
  4: { theme: 'Confidence for kids', PKA: ['Easter hols? Come and kick', 'School’s out 🐣 Burn off the chocolate with us. Beginners welcome. [Dates].'],
    KRBA: ['First time in the ring.', 'Everyone has a first day. Spring starters welcome. [Days and times].'],
    KR: ['First time in the ring?', 'Spring starters 🥊 This is where it begins. [Days and times].'] },
  5: { theme: 'Meet the coaches', PKA: ['Get fitter for summer', 'Adult classes ☀️ Fitness, friends and a few kicks. No experience needed. Message us to book in.'],
    KRBA: ['In your corner.', 'Meet the coaches: [names].'],
    KR: ['In your corner', 'Meet the coaches behind the team 👊 [Coach names].'] },
  6: { theme: 'Fight season', PKA: ['One class, whole family', 'Father’s Day 👨‍👧 Train together as a family. [Offer].'],
    KRBA: ['Get Dad off the sofa.', 'Father’s Day. [Offer].'],
    KR: ['We travel as a team', 'Fight season 🔥 Next up: [event, date].'] },
  7: { theme: 'Pathways', PKA: ['Give it a go this summer', 'Looking for something new this summer? ☀️ First class free. [Dates].'],
    KRBA: ['Hard work shows.', 'Train with us this summer. [Days and times].'],
    KR: ['It starts in a Derby gym', 'The road to GB 🇬🇧 starts with one class. [Days and times].'] },
  8: { theme: 'Summer', PKA: ['Get September sorted early', 'Beat the September rush 🎒 Places open now, all levels. Message us to book in.'],
    KRBA: ['Stay sharp.', 'Summer sessions. [Days and times].'],
    KR: ['Sharp for September', 'The work goes in now 💪 [Days and times].'] },
  9: { theme: 'Back to class', PKA: ['Back to school, back to class', 'New term, new skill 🥋 First class free. [Ages and class times].'],
    KRBA: ['Back to work.', 'New term, new starters. [Days and times].'],
    KR: ['Earn the dragon', 'New season 🐉 Who’s earning their shirt? [Days and times].'] },
  10: { theme: 'Dark evenings', PKA: ['Half-term? Come and play', 'Half-term fun 🎃 Beginners welcome. [Dates].'],
    KRBA: ['Dark nights. Lights on.', '[Days and times]. Message us to book in.'],
    KR: ['Train hard. Laugh loads.', 'October half-term 🔴⚫ [Dates and times].'] },
  11: { theme: 'Respect', PKA: ['Stand tall. Be kind.', 'Anti-Bullying Week 💙 Confidence, respect and good friends. That’s what class is about.'],
    KRBA: ['Respect first.', 'Always has been.'],
    KR: ['Respect comes first', 'One team 🤝 Anti-Bullying Week.'] },
  12: { theme: 'Celebrate', PKA: ['Wrap up some kickboxing', 'Gift vouchers are here 🎁 [Price]. Message us to get yours.'],
    KRBA: ['Give them a start.', 'Gift vouchers. [Price].'],
    KR: ['What a year', 'End of Year Show 🏆 [Date and tickets].'] },
}
// dates worth planning around (checked for 2027; add the next year's when it's planned)
export const KEY_DATES = {
  '2027-02': ['Half-term: [check dates]'], '2027-03': ['Sun 7: Mother’s Day', 'Sun 28: Easter Sunday'], '2027-06': ['Sun 20: Father’s Day'],
  '2027-10': ['Half-term: [check dates]', 'Sun 31: Halloween'], '2027-11': ['Anti-Bullying Week: [check dates]', 'Fri 26: Black Friday'], '2027-12': ['Sun 12: End of Year Show'],
}

const PICK = 'Choose who, and their old and new pictures, with ⏪ Then and now (under 💡 Ideas).'
// ⏪ Throwback Thursdays: Then and now in week 1, a Throwback two weeks later, so they're spread out
const THEN_NOW = { icon: '⏪', title: 'Then and now', caption: 'Then and now ⏪ [first name + initial], [year] to today. #Throwback', note: { PKA: PICK, KRBA: PICK, KR: PICK } }
const THROWBACK = { icon: '📼', title: 'Throwback', caption: 'Throwback 📼 [event, year]. Who do you recognise? #Throwback' }

// 🎄 The same dates every year, for every club
const ANNUAL = [
  { month: 12, date: 25, slug: 'christmas', icon: '🎄', title: 'Merry Christmas',
    caption: 'Merry Christmas from all of us at {club} 🎄 Thank you for training with us this year. See you in January!' },
  { month: 12, date: 31, slug: 'look-back', icon: '🎆', title: 'Looking back at {year}',
    caption: 'What a year! 🎆 {year} in numbers: [x] new starters, [x] belts, [x] medals. Thank you to every student, parent and coach. What was your best moment? 👇',
    note: 'Fill in the year’s numbers.' },
]
const CLUB_NAME = { PKA: 'Derby PKA', KRBA: 'KRBA', KR: 'Team Kode Red' }

// The repeating month. day: 0 Mon, 1 Tue, 2 Wed, 3 Thu, 4 Fri. level: shown when a club posts this many times a week (or more).
const SLOTS = [
  { w: 1, day: 0, level: 1, slug: 'advert', icon: '📣', advert: true },
  { w: 1, day: 1, level: 3, slug: 'clip', icon: '🎬', format: 'story', title: 'Story: class clip', caption: 'Tonight’s class 🎬' },
  { w: 1, day: 2, level: 2, slug: 'belts', icon: '🏅', only: ['PKA'], idea: 'champs' },
  { w: 1, day: 2, level: 3, slug: 'moment', icon: '📸', only: ['KRBA', 'KR'], title: 'Training photo of the week', caption: 'Work going in. [Who’s in it]' },
  { w: 1, day: 4, level: 2, slug: 'houses', icon: '🏠', only: ['PKA'], title: 'House winners: {last}', caption: '[House] win {last}! 🏆 Final points: [scores from House League]. Who’s taking {month}?' },
  { w: 1, day: 4, level: 2, slug: 'coming-up', icon: '📅', only: ['KRBA', 'KR'], title: 'Coming up in {month}', caption: 'Coming up in {month} 📅 [event, date]. Who’s coming to support?' },
  { w: 2, day: 0, level: 1, slug: 'tip', icon: '💡', title: 'Training tip', caption: 'Training tip 💡 [one tip, one sentence]. Try it in your next class.', by: { KRBA: 'Every punch finishes at your chin. Bring it back.' } },
  { w: 1, day: 3, level: 2, slug: 'then-now', ...THEN_NOW },
  { w: 3, day: 3, level: 2, slug: 'throwback', ...THROWBACK },
  { w: 2, day: 3, level: 3, slug: 'poll', icon: '📊', format: 'story', title: 'Story: poll', caption: '[Question] [answer 1] or [answer 2]?' },
  { w: 2, day: 4, level: 2, slug: 'spotlight', icon: '⭐', title: 'Spotlight: athlete or coach', caption: 'Meet [name] ⭐ “[one line from them]”' },
  { w: 3, day: 0, level: 2, slug: 'reminder', icon: '📣', advert: true, again: true },
  { w: 3, day: 1, level: 3, slug: 'countdown', icon: '⏳', format: 'story', title: 'Story: countdown', caption: '[x] sleeps to [event] ⏳' },
  { w: 3, day: 2, level: 3, slug: 'question', icon: '💬', title: 'Question of the month', caption: '[Question] 💬 Tell us below.' },
  { w: 3, day: 4, level: 1, slug: 'results', icon: '🏆', title: 'Results or bout clip', caption: '[Event] results 🏆 [first name + initial: result]. Proud of every one of you.', by: { PKA: 'Well done to [first name + initial] 🏆 [what they achieved].' } },
  { w: 4, day: 0, level: 3, slug: 'behind', icon: '👀', title: 'Behind the scenes', caption: 'Behind the scenes 👀 [what’s going on].' },
  { w: 4, day: 2, level: 1, slug: 'showreel', icon: '🎞', format: 'reel', title: 'Showreel: {month}', caption: '{month} on film 🎞 Sound on.', by: { PKA: '{month} in 30 seconds 🎞 Can you spot yourself?' },
    note: { PKA: 'About 30 seconds of class clips.', KRBA: 'Wins and training only. Bout clips must be marked 🏆 Won in the Library.', KR: 'Wins and training only. Bout clips must be marked 🏆 Won in the Library.' } },
  { w: 4, day: 3, level: 3, slug: 'share', icon: '🔁', format: 'story', title: 'Story: share this month’s reel', caption: 'New reel is up 🔁' },
  { w: 4, day: 4, level: 2, slug: 'roundup', icon: '📋', title: '{month} round-up and what’s next', caption: 'That’s {month} done ✅ [x] new starters, [x] belts, [x] medals. Next up: {nextAdvert}' },
]

const pad = n => String(n).padStart(2, '0')
const monthName = m => new Date(2027, m - 1, 15).toLocaleDateString('en-GB', { month: 'long' })
// [[code, name]] for what's on screen: every club, one club, or one athlete
export const shownFor = club => club === 'ALL' ? CLUBS : [...CLUBS, ...ATHLETES.map(a => [a.code, a.first])].filter(c => c[0] === club)
export const defaultPerWeek = { PKA: 3, KRBA: 1, KR: 1 }

// first Monday of the month ('YYYY-MM') as a day number
export function firstMonday(ym) {
  const [y, m] = ym.split('-').map(Number)
  return 1 + ((8 - new Date(y, m - 1, 1, 12).getDay()) % 7)
}
export function planKey(ym, club, slug) { return `year:${ym}:${club}:${slug}` }

// Every suggested post for one club and month, in date order. ideas = loadPostIdeas() results (real belt winners etc).
export function monthPlan(ym, club, perWeek = 3, ideas = []) {
  const [y, m] = ym.split('-').map(Number)
  const info = MONTHS[m], next = m === 12 ? 1 : m + 1, last = m === 1 ? 12 : m - 1
  const lastYm = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`
  const fm = firstMonday(ym), days = new Date(y, m, 0).getDate()
  const fill = s => s.replaceAll('{month}', monthName(m)).replaceAll('{last}', monthName(last)).replaceAll('{nextAdvert}', MONTHS[next][club][0])
  const who = athleteOf(club)
  const annual = ANNUAL.filter(s => s.month === m).map(s => {
    if (who) return { key: planKey(ym, club, s.slug), date: `${ym}-${pad(s.date)}`, icon: s.icon, format: 'post', title: s.title.replaceAll('{year}', y), caption: athleteStyles(s.slug, who, ym)[1], note: null }
    const f = x => x.replaceAll('{year}', y).replaceAll('{club}', CLUB_NAME[club])
    return { key: planKey(ym, club, s.slug), date: `${ym}-${pad(s.date)}`, icon: s.icon, format: 'post', title: f(s.title), caption: `${f(s.caption)}\n\n${TAG[club]}`, note: s.note || null }
  })
  const month = (who ? ATHLETE_SLOTS : SLOTS).filter(s => s.level <= perWeek && (!s.only || s.only.includes(club))).map(s => {
    // a late first Monday can push the last few past the month's end: bring them back in
    const mon = fm + (s.w - 1) * 7, want = mon + s.day
    const date = `${ym}-${pad(want <= days ? want : Math.min(s.slug === 'roundup' ? mon + 1 : days, days))}`
    if (who) return { key: planKey(ym, club, s.slug), date, week: s.w, icon: s.icon, format: s.format || 'post', title: athleteText(s.title, who, ym), caption: athleteStyles(s.slug, who, ym)[1], note: s.note || null }
    let title, caption, note = s.note?.[club] || null
    if (s.advert) {
      title = `${s.again ? 'Reminder' : 'Advert'}: ${info[club][0]}`
      caption = s.again ? `Still time to start 👋 ${info[club][1]}` : info[club][1]
    } else if (s.idea === 'champs') {
      const real = ideas.find(i => i.key === `champs:${lastYm}:${club}`)
      title = `Class Champ belt winners: ${monthName(last)}`
      caption = real?.caption || `Our Class Champ belt winners for ${monthName(last)}! 🏅\n\n[winners fill in here once the month’s classes are done]`
      note = 'Winners come from the register. If this was added before the month finished, check the names before posting.'
      if (real) return { key: planKey(ym, club, s.slug), date, week: s.w, icon: s.icon, format: 'post', title, caption, note }
    } else {
      title = fill(s.title); caption = fill(s.by?.[club] || s.caption)
    }
    return { key: planKey(ym, club, s.slug), date, week: s.w, icon: s.icon, format: s.format || 'post', title, caption: `${caption}\n\n${TAG[club]}`, note }
  })
  // a yearly post takes its day
  return [...month.filter(s => s.format !== 'post' || !annual.some(a => a.date === s.date)), ...annual].sort((a, b) => a.date.localeCompare(b.date))
}
// 📣 pushed inside the club (notices, gradings, courses): kept in their own column, so they never use up a posting day
export const isClubPush = (key, channels) => !!key?.startsWith('event:') || /:club-\d$/.test(key || '') || (channels?.length === 1 && channels[0] === 'club')
const busyDay = (posts, brand, date) => posts.some(p => p.brand === brand && p.post_date === date && !isClubPush(p.idea_key, p.channels) && (p.format || 'post') === 'post' && p.status !== 'skipped')
export const dayTaken = busyDay
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
// the next free day the plan has for one kind of post ('then-now' or 'throwback'), looking up to a year and a half ahead
export function nextSlot(posts, club, slug, from = new Date()) {
  const today = isoOf(from)
  for (let i = 0; i < 18; i++) {
    const ym = isoOf(new Date(from.getFullYear(), from.getMonth() + i, 1, 12)).slice(0, 7)
    const s = monthPlan(ym, club, 3).find(x => x.key === planKey(ym, club, slug))
    if (s && s.date >= today && !busyDay(posts, club, s.date)) return { date: s.date, key: posts.some(p => p.idea_key === s.key) ? null : s.key }
  }
  return null
}
// a throwback goes two weeks after the latest Then and now; with none planned, on the plan's own day
export function throwbackDay(posts, club, from = new Date()) {
  const last = posts.filter(p => p.brand === club && p.status !== 'skipped' && (isThenNow(p.idea_key) || /^plan:progression:/.test(p.idea_key || '') || /^then and now/i.test(p.title || ''))).map(p => p.post_date).sort().pop()
  if (last) {
    const d = new Date(last + 'T12:00:00'); d.setDate(d.getDate() + 14)
    if (isoOf(d) >= isoOf(from) && !busyDay(posts, club, isoOf(d))) return isoOf(d)
  }
  return nextSlot(posts, club, 'throwback', from)?.date || isoOf(from)
}
// 📣 something to share in the club each week, for weeks without a grading, course or show to push
const CLUB_PUSH = ['Bring a friend', 'Follow us and tag us', 'Leave us a review', 'What’s on in {next}', 'Practise at home']
export function clubPushes(ym, club, textFor) {
  const m = Number(ym.slice(5)), next = monthName(m === 12 ? 1 : m + 1)
  return weeksOf(ym).map(w => {
    const key = planKey(ym, club, `club-${w.n}`), title = isAthlete(club) ? athleteText(ATHLETE_PUSH[w.n - 1], athleteOf(club), ym) : CLUB_PUSH[w.n - 1].replace('{next}', next), date = addDays(w.from, 1)
    return { key, date, icon: '📣', format: 'post', filler: true, title, caption: textFor({ idea_key: key, brand: club, title, post_date: date }), note: 'For inside the club: open the post and press Club for the share options.' }
  }).filter(s => s.date.startsWith(ym))
}
// 📣 the middle column of the planner
export const isAdvert = (key, title) => /:(advert|reminder|partner|open)$/.test(key || '') || /^plan:A_[A-Z]+-(partner|open):/.test(key || '') || /^plan:(new-starters|train-as-family|ladies-only|self-defence|quality-kickboxing|parking-times|giveaway):/.test(key || '') || (/^(advert|reminder)\b|free first class|first class (is )?free/i.test(title || '') && !/christmas/i.test(title))
export const iconFor = post => {
  if (/:club-\d$/.test(post.idea_key || '')) return '📣'
  if (post.idea_key?.startsWith('event:')) return '📅'
  const slug = post.idea_key?.startsWith('year:') ? post.idea_key.split(':')[3] : null
  return [...SLOTS, ...ATHLETE_SLOTS, ...ANNUAL].find(s => s.slug === slug)?.icon || (post.format === 'reel' ? '🎞' : post.format === 'story' ? '📱' : '📌')
}
export const isThenNow = key => /:then-now$/.test(key || '')
const DATED = /:(christmas|look-back|then-now|throwback)$/          // hidden once that day already has a post
export const isDated = key => DATED.test(key || '')
export const needsFilling = post => /\[[^\]]+\]/.test(post.caption || '')

export const localIso = isoOf
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return isoOf(new Date(y, m - 1 + n, 1, 12)).slice(0, 7) }
export const monthLabel = ym => new Date(ym + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
// a day the plan's main suggestions are waiting for (so an idea doesn't land on top of one)
const planned1 = {}
const planWants = (posts, club, date) => (planned1[`${club}${date.slice(0, 7)}`] ||= monthPlan(date.slice(0, 7), club, 1).filter(s => s.format === 'post')).some(s => s.date === date && !posts.some(p => p.idea_key === s.key))
// the next Monday, Wednesday or Friday without a post for this club (never on a yearly post's day)
export function nextFreeDay(posts, club, from = new Date()) {
  for (let i = 1; i < 400; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12), day = isoOf(d)
    if ([1, 3, 5].includes(d.getDay()) && !busyDay(posts, club, day) && !planWants(posts, club, day) && !ANNUAL.some(a => day.endsWith(`-${pad(a.month)}-${pad(a.date)}`))) return day
  }
  return isoOf(from)
}
// the day an idea would go on: throwbacks and Then and now have their own, everything else takes the next free day
function beforeEvent(date, posts, brand) {
  const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() - 28)
  if (isoOf(d) > isoOf(new Date()) && !busyDay(posts, brand, isoOf(d))) return isoOf(d)      // four weeks before
  const free = nextFreeDay(posts, brand, d > new Date() ? d : new Date())
  const t = new Date(); t.setDate(t.getDate() + 1)
  return free < date ? free : isoOf(t)
}
export const dayForIdea = (idea, posts) => idea.day ? idea.day : idea.event?.date ? beforeEvent(idea.event.date, posts, idea.brand) : plainSlug(idea.slug) === 'throwback' ? throwbackDay(posts, idea.brand)
  : (idea.slug === 'progression' && nextSlot(posts, idea.brand, 'then-now')?.date) || nextFreeDay(posts, idea.brand)

const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return isoOf(x) }
// the weeks of a month, Monday to Sunday: week 1 has the month's first Monday, the same as the plan
export function weeksOf(ym) {
  const out = []
  for (let d = `${ym}-${pad(firstMonday(ym))}`; d.startsWith(ym); d = addDays(d, 7)) out.push({ n: out.length + 1, from: d, to: addDays(d, 6) })
  return out
}
// the best day for an idea in the week starting on a Monday; null if the week has gone or the event has
export function bestDay(idea, posts, monday) {
  const today = isoOf(new Date()), until = idea.event?.date
  const days = [0, 1, 2, 3, 4, 5, 6].map(n => addDays(monday, n)).filter(d => d >= today && (!until || d < until))
  if (!days.length) return null
  const want = dayForIdea(idea, posts)
  if (days.includes(want)) return want
  const order = ['throwback', 'progression', 'throwback-to-now'].includes(plainSlug(idea.slug)) ? [4, 3, 5, 1, 2, 6, 0] : [1, 3, 5, 2, 4, 6, 0]
  const yearly = d => ANNUAL.some(a => d.endsWith(`-${pad(a.month)}-${pad(a.date)}`))
  const ranked = days.map(d => [(yearly(d) ? 200 : 0) + (busyDay(posts, idea.brand, d) ? 100 : 0) + (planWants(posts, idea.brand, d) ? 40 : 0) + (d === today ? 20 : 0) + order.indexOf(new Date(d + 'T12:00:00').getDay()), d]).sort((a, b) => a[0] - b[0])
  return ranked[0][1]
}
