// 🥊 Athletes with their own marketing (CRM > Marketing > Posts > Athlete). Each has the same pages as a club.
// code is what's saved as the post's brand. test: true = for trying things out: posting and sharing are switched off.
// [square brackets] = something to fill in before posting. Never write someone's words or feelings for them: leave a gap.
export const ATHLETES = [
  { code: 'A_CHANTELLE', id: '73fef7ed-751a-4f44-ab01-ca88ff894e1d', first: 'Chantelle', shown: 'Chantelle', handle: 'chantelle_reid1_', find: 'chantelle', theme: 'Road to LA 2028', tags: '#ChantelleReid #Boxing #Derby',
    // from her social media strategy: one personal story a month
    stories: ['The comeback: why I came back to boxing', 'My first coach', 'The women who inspired me', 'Where it started', 'Before I was an Olympian: my 9-to-5', 'My dad, my coach', 'What the Olympics taught me', 'What I love outside boxing', 'Coaching the next generation', 'Derby, my home', 'The bout I still think about', 'What this year meant to me'] },
  // under 18 and media consent is No (Dec 2026): no surname, and the consent check keeps pictures of him out
  { code: 'A_ANDREAS', id: '7f2a3539-de4b-420d-9116-fa84373fa740', first: 'Andreas', shown: 'Andreas K.', handle: 'test', find: null, theme: 'Testing', tags: '#KRBA #Boxing #Derby', test: true },
]
const STORIES = ['Why I started boxing', 'My first coach', 'Who I look up to', 'Where it started', 'A normal week for me', 'My family', 'The hardest thing I’ve learned', 'What I love outside boxing', 'My team', 'My home gym', 'The bout I still think about', 'What this year meant to me']
export const athleteOf = code => ATHLETES.find(a => a.code === code) || null
export const isAthlete = code => !!athleteOf(code)
export const isTest = code => !!athleteOf(code)?.test
export const plainSlug = slug => (slug || '').replace(/^A_[A-Z]+-/, '')

export const BOXING_TIPS = ['Every punch finishes at your chin. Bring it back.', 'Jab first. Everything else follows it.', 'Chin down, eyes up.', 'Turn your hip on the cross.', 'Don’t cross your feet when you move.', 'Breathe out on every shot.',
  'Move your head after you punch, not just before.', 'Relax your shoulders. Tight is slow.', 'Step with your jab.', 'Drill your defence like you drill your punches.', 'Skipping builds your feet. Don’t skip it.', 'Finish every combination with your guard up.']
const POLLS = ['Morning run or evening run?', 'Jab or hook?', 'Bag or pads?', 'Strength day or sparring day?', 'Music on or off?', 'Sweet or savoury after training?', 'Skipping or running?', 'Head or body?', 'Early start or late finish?', 'Speed or power?', 'Ice bath: yes or no?', 'Rest day or extra session?']

// The repeating month. day: 0 Mon to 4 Fri. level: shown when this many posts a week are chosen (or more).
export const ATHLETE_SLOTS = [
  { w: 1, day: 1, level: 1, slug: 'training', icon: '🥊', format: 'reel', title: 'Training session', note: 'A 15 to 30 second reel with music. Mix wide shots and close-ups. No lost bouts.' },
  { w: 2, day: 1, level: 1, slug: 'diary', icon: '📔', title: 'Monthly diary: {month}', note: 'A carousel of 5 to 8 photos: training, travel, recovery, teammates, highs and lows.' },
  { w: 3, day: 1, level: 1, slug: 'life', icon: '🎥', format: 'reel', title: 'A day in my life', note: 'A short vlog. Film a few moments through one interesting day.' },
  { w: 4, day: 0, level: 1, slug: 'story', icon: '💬', title: '{story}', note: 'One photo or a carousel, old and new. Use the athlete’s own words.' },
  { w: 2, day: 4, level: 1, slug: 'partner', icon: '🤝', title: 'Partner post: [sponsor]', note: 'If a sponsor has paid or given anything, the post must clearly say it’s an ad. Keep #ad at the start.' },
  { w: 4, day: 3, level: 2, slug: 'open', icon: '📣', title: 'Looking for partners', note: 'Good for LinkedIn too. Have the sponsor pack ready to send.' },
  { w: 1, day: 3, level: 2, slug: 'then-now', icon: '⏪', title: 'Then and now', note: 'Choose the old and new pictures with ⏪ Then and now (under 💡 Ideas).' },
  { w: 3, day: 3, level: 2, slug: 'throwback', icon: '📼', title: 'Throwback' },
  { w: 2, day: 3, level: 2, slug: 'tip', icon: '💡', title: 'Boxing tip' },
  { w: 1, day: 4, level: 2, slug: 'linkedin', icon: '💼', title: 'LinkedIn update', note: 'For LinkedIn, where business owners and sponsors are.' },
  { w: 3, day: 4, level: 2, slug: 'community', icon: '🏫', title: 'Community visit or event', note: 'Children in the picture need consent from their school, club or parents.' },
  { w: 1, day: 2, level: 3, slug: 'poll', icon: '📊', format: 'story', title: 'Story: poll' },
  { w: 2, day: 2, level: 3, slug: 'qa', icon: '🙋', format: 'story', title: 'Story: ask me anything' },
  { w: 3, day: 2, level: 3, slug: 'countdown', icon: '⏳', format: 'story', title: 'Story: countdown' },
  { w: 4, day: 2, level: 3, slug: 'behind', icon: '👀', format: 'story', title: 'Story: behind the scenes' },
]
export const ATHLETE_PUSH = ['Follow {first}', 'Share {first}’s latest post', 'Where to watch {first} next', 'Ask {first} a question', 'Thank {first}’s sponsors']

const monthName = m => new Date(2027, (m + 11) % 12, 15).toLocaleDateString('en-GB', { month: 'long' })
export function athleteText(s, a, ym) {
  const [y, m] = ym.split('-').map(Number)
  return s.replaceAll('{first}', a.shown).replaceAll('{handle}', a.test ? '[handle]' : `@${a.handle}`).replaceAll('{story}', (a.stories || STORIES)[m - 1]).replaceAll('{tip}', BOXING_TIPS[m - 1]).replaceAll('{poll}', POLLS[m - 1]).replaceAll('{month}', monthName(m)).replaceAll('{year}', y)
}
// slug -> [short, friendly, question]. The athlete's own posts speak as them; club-1 to club-5 are the club talking about them.
const TEXT = {
  training: ['Work going in 🥊', 'Another session done 🥊 [What you worked on]. This is the bit people don’t see.', 'What part of training would you find hardest? 🥊'],
  diary: ['{month} 📔', '{month} in pictures 📔 [Best moment]. [Hardest moment]. [What’s next].', '{month} in pictures 📔 [Best moment]. Which one’s your favourite? 👇'],
  life: ['A day in my life 🎥', 'Come and spend the day with me 🎥 [Where you’re going and what you’re doing].', 'A day in my life 🎥 What would you like to see more of? 👇'],
  story: ['{story}.', '{story}. [Tell the story in your own words, two or three sentences]. [Why it matters to you].', '{story}. [Tell the story in your own words]. What’s yours? 👇'],
  partner: ['#ad Thank you to [sponsor] 🤝', '#ad Thank you to [sponsor] for supporting me 🤝 [What they do for you, and how it helps]. Go and give them a follow: [@sponsor].', '#ad [Sponsor] have been helping me with [what they do] 🤝 Have you tried them? 👇'],
  open: ['I’m looking for new partners 📣 Message me.', 'I’m looking for businesses to join me on the next part of my journey 📣 [What you’re working towards]. If that sounds like you, message me and I’ll send you the details.', 'Do you know a business that would like to support a Derby athlete? 📣 Tag them below 👇'],
  'then-now': ['[Year] ➡️ now. #Throwback', '[Year] to today ⏪ [What’s changed, and what hasn’t]. #Throwback', '[Year] to today ⏪ Where were you in [year]? 👇 #Throwback'],
  throwback: ['[Event, year] 📼 #Throwback', 'Throwback to [event, year] 📼 [What you remember about it]. #Throwback', '[Event, year] 📼 Who was there? 👇 #Throwback'],
  tip: ['{tip} 🥊', 'Boxing tip 💡 {tip} Try it slowly first, then add the speed.', 'Boxing tip 💡 {tip} What’s the best tip you’ve been given? 👇'],
  linkedin: ['[News in one sentence].', '[News in one sentence]. [What it took to get there]. [What’s next]. Thank you to everyone who supports me. If your business would like to be part of it, please get in touch.', '[News in one sentence]. [What you learned from it]. What’s helped you most when things got tough?'],
  community: ['Great to visit [place] today.', 'Loved visiting [place] today. [What you did and who it was for]. Thank you for having me.', 'Loved visiting [place] today. [What you did]. Where should I visit next? 👇'],
  poll: ['{poll}', 'Help me settle this one 😄 {poll}', '{poll} Vote now 👇'],
  qa: ['Ask me anything 🙋', 'Ask me anything 🙋 Training, food, travel, nerves. I’ll answer as many as I can.', 'What have you always wanted to ask a boxer? 🙋'],
  countdown: ['[x] days to [event] ⏳', '[x] days to [event] ⏳ [How it’s going].', '[x] days to [event] ⏳ Who’s watching?'],
  behind: ['Behind the scenes 👀', 'Behind the scenes 👀 [What’s going on].', 'Guess where I am 👀 👇'],
  result: ['[Result]. [Event].', '[Result] at [event]. [How it felt, in your own words]. Thank you to my team and everyone who sent messages.', '[Result] at [event]. [How it felt]. Did you watch it? 👇'],
  press: ['Thank you [publication] for having me.', 'Thank you [publication] for telling my story. [What it’s about]. Link in my bio.', 'Have you read this one? [Publication], [what it’s about]. Tell me what you think 👇'],
  christmas: ['Merry Christmas 🎄', 'Merry Christmas 🎄 Thank you for all your support this year. Have a lovely day with the people you love.', 'Merry Christmas 🎄 What’s on your plate today? 👇'],
  'look-back': ['{year} ✅', '{year} 🎆 [Best moment]. [Hardest moment]. [What’s next]. Thank you to everyone who’s been part of it.', '{year} 🎆 [Best moment]. What was yours? 👇'],
  'club-1': ['Follow {first} 🥊 {handle}', 'One of our own 🥊 Give {first} a follow and see what goes into it: {handle}', 'Are you following {first} yet? 🥊 {handle}'],
  'club-2': ['New post from {first} 🔁', 'New post from {first} 🔁 Give it a like and share it. It really helps.', 'Have you seen {first}’s latest post? 🔁 Give it a share.'],
  'club-3': ['Next up for {first}: [event, date] 📺', 'Next up for {first} 📺 [Event, date]. [How to watch]. Let’s get behind it.', 'Who’s watching {first}? 📺 [Event, date]. [How to watch].'],
  'club-4': ['Got a question for {first}? 🙋', 'Got a question for {first}? 🙋 Tell your coach and we’ll pass it on.', 'What would you ask {first}? 🙋 Tell your coach and we’ll pass it on.'],
  'club-5': ['Thank you to {first}’s sponsors 🤝 [names].', 'Thank you to the businesses supporting {first} 🤝 [names]. Please support them back.', 'Know a business that would like to support {first}? 🤝 Put them in touch with us.'],
}
export const athleteStyles = (slug, a, ym) => (TEXT[slug] || []).map(t => `${athleteText(t, a, ym)}\n\n${a.tags}`)

const IDEAS = [
  ['training', 'Reel: training session', 'monthly', 'Share'], ['diary', 'Monthly diary', 'monthly', 'Share'], ['life', 'A day in my life', 'monthly', 'Share'], ['story', 'Personal story', 'monthly', 'Share'],
  ['result', 'Fight result or highlights', 'monthly', 'Share', '🏆', 'Post the official result first, then add the athlete’s own view. No lost bouts in reels.'], ['community', 'Community visit or event', 'quarterly', 'Share'],
  ['press', 'In the press', 'quarterly', 'Share', '📰', 'Tag the publication. Link to the article, don’t copy it.'],
  ['tip', 'Boxing tip', 'monthly', 'Interact'], ['qa', 'Ask me anything', 'monthly', 'Interact'], ['poll', 'Poll', 'fortnightly', 'Interact'], ['throwback', 'Throwback', 'monthly', 'Interact'],
  ['partner', 'Partner post', 'monthly', 'Promote'], ['open', 'Looking for partners', 'quarterly', 'Promote'], ['linkedin', 'LinkedIn update', 'monthly', 'Promote'],
]
export const ATHLETE_IDEAS = ym => ATHLETES.flatMap(a => IDEAS.map(([k, title, freq, mix, icon, note]) => {
  const slot = ATHLETE_SLOTS.find(s => s.slug === k)
  return { slug: `${a.code}-${k}`, freq, mix, icon: icon || slot.icon, brand: a.code, title: k === 'story' ? `Personal story: ${athleteText('{story}', a, ym)}` : title, headline: title, subline: a.shown, note: note || slot?.note || null, caption: athleteStyles(k, a, ym)[1], tagged: true }
}))
