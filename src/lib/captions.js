import { monthPlan, planKey } from './yearPlan.js'
import { eventCaptions } from './clubEvents.js'
import { ATHLETES, BOXING_TIPS, athleteOf, athleteStyles, plainSlug } from './athletes.js'

// 📝 Three ready-written captions for a post: Short, Friendly, Question. All written in advance, nothing is generated live.
// PKA is warm with emoji, KRBA is short and plain, TKR is bold. [square brackets] = fill in before posting.
export const STYLES = ['Short', 'Friendly', 'Question']
export const TAGS = { PKA: '#DerbyPKA #Kickboxing #Derby', KRBA: '#KRBA #Boxing #Derby', KR: '#TeamKodeRed #Kickboxing #Derby', ...Object.fromEntries(ATHLETES.map(a => [a.code, a.tags])) }

// month -> club -> [short, friendly, question]
const ADVERTS = {
  1: { PKA: ['New year, new hobby 🥋 Your first class is free.', 'Fancy trying something new this year? 🥋 Everyone starts as a beginner here, and we’ll look after you from day one. Your first class is free. Message us to book in.', 'What’s the one thing you want to try this year? 👇 If it’s kickboxing, your first class is free.'],
    KRBA: ['Round one. [Days and times].', 'Thinking about boxing this year? Come down. All levels train here and nobody expects you to know it all. [Days and times]. Message us to book in.', 'What’s stopping you starting? [Days and times]. Message us and we’ll sort the rest.'],
    KR: ['Your season starts now 🔴⚫ [Days and times].', 'New season, new goals 🔴⚫ If you’re ready to push yourself, come and train with the team. [Days and times].', 'What’s your goal for the season? 👇 Say it here, then come and work for it. [Days and times].'] },
  2: { PKA: ['Bring a Friend February 👯 [Offer].', 'Class is better with a friend 👯 Bring someone along this month and show them what you’ve been learning. [Offer].', 'Who would you bring to class? Tag them 👇 [Offer].'],
    KRBA: ['Bring your mate. [Offer].', 'Bring a friend February. Same gym, twice the work rate, someone to hold the pads. [Offer].', 'Who’s your training partner? Tag them. [Offer].'],
    KR: ['Bring your sparring partner 🔥 [Offer].', 'Bring a Friend February 🔥 Know someone who can keep up? Bring them down to train with the team. [Offer].', 'Who could keep up with you? Tag them 👇 [Offer].'] },
  3: { PKA: ['Kick off your heels, Mum! 💐 [Offer].', 'Mother’s Day treat 💐 Bring Mum to class. She’s watched enough from the side, now it’s her turn. [Offer].', 'Could your mum out-kick you? 😄 Bring her along and find out. [Offer].'],
    KRBA: ['Women box here. [Days and times].', 'Women box here. All levels, no experience needed, and a gym that will have your back. [Days and times].', 'Who’s the toughest woman you know? Tag her. [Days and times].'],
    KR: ['She did. You can. 🏆 [Days and times].', 'The women of Kode Red 🏆 They all started with a first class. Want to join them? [Days and times].', 'Which woman in sport inspires you? 👇 Tell us, then come and train with ours. [Days and times].'] },
  4: { PKA: ['School’s out 🐣 Come and kick. [Dates].', 'Easter holidays 🐣 If the kids have energy to burn, we’ve got the mats. Beginners welcome. [Dates].', 'How many Easter eggs is too many? 🐣 Come and burn some off with us. [Dates].'],
    KRBA: ['Everyone has a first day. [Days and times].', 'Never boxed before? Good. Everyone here had a first day too. Spring starters welcome. [Days and times].', 'What do you remember about your first session? Yours could be this week. [Days and times].'],
    KR: ['This is where it begins 🥊 [Days and times].', 'First time in the ring? 🥊 Every fighter on this team was a beginner once. Spring starters welcome. [Days and times].', 'Remember your first time in the ring? 🥊 Tell us how it went 👇'] },
  5: { PKA: ['Get fitter for summer ☀️ Message us to book in.', 'Adult classes ☀️ Get fit, make friends and learn a few kicks along the way. No experience needed. Message us to book in.', 'Gym, run or kickboxing? ☀️ We know our answer. Come and try an adult class and tell us yours 👇'],
    KRBA: ['In your corner.', 'Meet the coaches: [names]. They hold the pads, they give the advice and they’re in your corner when it counts.', 'What’s the best advice a coach has given you?'],
    KR: ['In your corner 👊 [Coach names].', 'Meet the coaches behind the team 👊 [Coach names]. Early mornings, long drives and always in your corner.', 'What’s the best thing a coach has ever said to you? 👇'] },
  6: { PKA: ['One class, whole family 👨‍👧 [Offer].', 'Father’s Day 👨‍👧 Skip the socks this year and train together instead. All ages, all levels. [Offer].', 'Who’s got the better kick, you or your dad? 😄 Bring him along and settle it. [Offer].'],
    KRBA: ['Get Dad off the sofa. [Offer].', 'Father’s Day. Bring Dad down for a session. He’ll moan, then he’ll be back next week. [Offer].', 'Would your dad last three rounds? Bring him down. [Offer].'],
    KR: ['We travel as a team 🔥 Next up: [event, date].', 'Fight season 🔥 Bags packed, team ready. Next up: [event, date]. Come and support them.', 'Who’s coming to support? 🔥 Next up: [event, date]. Tell us below 👇'] },
  7: { PKA: ['Give it a go this summer ☀️ First class free. [Dates].', 'Looking for something new this summer? ☀️ Come and give kickboxing a go. It’s friendly, it’s fun and the first class is free. [Dates].', 'What’s on the kids’ summer list? ☀️ Add one free kickboxing class. [Dates].'],
    KRBA: ['Hard work shows. [Days and times].', 'Summer’s a good time to start. Come and put the work in with us, whatever your level. [Days and times].', 'What are you training for this summer? [Days and times].'],
    KR: ['It starts in a Derby gym 🇬🇧 [Days and times].', 'The road to GB 🇬🇧 starts in a Derby gym with one class. Ours is open. [Days and times].', 'How far do you want to go? 🇬🇧 Tell us, then come and start. [Days and times].'] },
  8: { PKA: ['Get September sorted early 🎒 Places open now.', 'Beat the September rush 🎒 Book your child’s place now and that’s one job off the list. All levels welcome. Message us to book in.', 'Which new skill should your child start this September? 🎒 We’ve got places open now.'],
    KRBA: ['Stay sharp. [Days and times].', 'Summer sessions are on. Keep ticking over now and September feels easy. [Days and times].', 'Still training through the summer? Who’s in this week? [Days and times].'],
    KR: ['The work goes in now 💪 [Days and times].', 'Sharp for September 💪 The season is won in the sessions nobody sees. [Days and times].', 'Who’s putting the work in this summer? 💪 Tag your training partner. [Days and times].'] },
  9: { PKA: ['New term, new skill 🥋 First class free.', 'Back to school, back to class 🥋 New friends, new skills and a first class that’s free. [Ages and class times].', 'What’s your child starting this term? 🥋 Come and try a class for free. [Ages and class times].'],
    KRBA: ['Back to work. [Days and times].', 'Back to work. If you’ve had the summer off, come back. If you’ve never been, start now. [Days and times].', 'Who’s back this week? [Days and times].'],
    KR: ['Earn the dragon 🐉 [Days and times].', 'New season 🐉 The shirt isn’t given, it’s earned. Come and earn yours. [Days and times].', 'Who’s earning their shirt this season? 🐉 Tag them 👇'] },
  10: { PKA: ['Half-term fun 🎃 [Dates].', 'Half-term? Come and play 🎃 Games, pads and new friends, and beginners are always welcome. [Dates].', 'Scariest thing about half-term: bored kids? 🎃 We can help with that. [Dates].'],
    KRBA: ['Dark nights. Lights on. [Days and times].', 'Dark nights, but the lights are on and the gym’s warm. Come and train. [Days and times]. Message us to book in.', 'Sofa or gym tonight? [Days and times].'],
    KR: ['Train hard. Laugh loads. 🔴⚫ [Dates and times].', 'October half-term 🔴⚫ Hard work, good people and plenty of laughs. [Dates and times].', 'Who makes you laugh most at training? 😄 Tag them 👇 [Dates and times].'] },
  11: { PKA: ['Stand tall. Be kind. 💙', 'Anti-Bullying Week 💙 Confidence, respect and good friends. That’s what class is about, and everyone is welcome here.', 'How do you show kindness in class? 💙 Tell us below 👇'],
    KRBA: ['Respect first. Always has been.', 'Respect first. It’s how we train, how we spar and how we treat people outside the gym.', 'What does respect mean to you?'],
    KR: ['Respect comes first 🤝', 'One team 🤝 We push each other, we look after each other and nobody gets left out. Anti-Bullying Week.', 'Who’s always got your back at training? 🤝 Tag them 👇'] },
  12: { PKA: ['Gift vouchers are here 🎁 [Price].', 'Wrap up some kickboxing 🎁 A present that won’t end up in a drawer. Gift vouchers are here. [Price]. Message us to get yours.', 'Know someone who’d love to try kickboxing? 🎁 Get them a gift voucher. [Price].'],
    KRBA: ['Give them a start. Gift vouchers. [Price].', 'Know someone who keeps saying they’ll start boxing? Give them a start. Gift vouchers. [Price]. Message us.', 'Who needs a push to get started? Gift vouchers. [Price].'],
    KR: ['What a year 🏆 [Date and tickets].', 'What a year 🏆 Come and celebrate it with us at the End of Year Show. [Date and tickets].', 'What was your moment of the year? 🏆 Tell us below. End of Year Show: [date and tickets].'] },
}

// one for each month, so they don't repeat within a year
const TIPS = {
  PKA: ['Bring your punch back as fast as you threw it.', 'Lift your knee first, then kick.', 'Keep your hands up, even when you’re tired.', 'Turn your standing foot on a round kick, so your hips can do the work.', 'Breathe out on every punch and kick.', 'Look at your partner, not at your feet.',
    'Slow and tidy beats fast and messy.', 'Land back in your stance after every kick.', 'Stay on the balls of your feet, ready to move.', 'Practise both sides, especially the one you don’t like.', 'Warm up before you stretch.', 'Five minutes of practice at home shows in your next class.'],
  KRBA: BOXING_TIPS,
  KR: ['Score, then move. Don’t admire your work.', 'Win the distance and you win the exchange.', 'Bring the kick back as fast as you sent it.', 'Hide your first move. Start everything from the same stance.', 'Train both sides. Make them guess.', 'Set the kick up with your hands.',
    'Reset after every exchange. The next point starts now.', 'Know the rules as well as you know your kicks.', 'Watch your own bouts back. Pick one thing to fix.', 'Spar with a plan, not just for a workout.', 'Hands stay up when you kick.', 'Recovery is training too. Sleep well before you compete.'],
}
const QUESTIONS = {
  PKA: ['What are you most looking forward to learning this year?', 'What’s your favourite kick?', 'What’s one thing kickboxing has helped you with?', 'What belt are you working towards?', 'Pads, sparring or games: what’s your favourite part of class?', 'What made you start kickboxing?',
    'What song would you walk out to?', 'What was the hardest thing to learn?', 'What would you tell someone before their first class?', 'Which superhero would be best at kickboxing?', 'Who always encourages you in class?', 'What are you proudest of this year?'],
  KRBA: ['What’s your best punch?', 'What’s the one thing your coach always tells you?', 'Skipping or shadow boxing?', 'Who’s your favourite boxer of all time?', 'What got you into boxing?', 'What’s your walk-out song?',
    'Which round is always the hardest?', 'What’s the best fight you’ve ever watched?', 'What would you tell someone on their first day?', 'Bag work or pads?', 'What keeps you coming back?', 'What are you taking into next year?'],
  KR: ['What’s your go-to scoring technique?', 'What do you do the night before you compete?', 'Which bout do you still think about?', 'Points fighting, light contact or kick light?', 'What’s in your kit bag that shouldn’t be?', 'Who’s your toughest training partner?',
    'What’s your walk-out song?', 'What’s the best venue you’ve fought at?', 'What got you into competing?', 'What do you say to yourself before you step on?', 'Win ugly or lose pretty?', 'Sum up your year in one word.'],
}
const POLLS = {
  PKA: ['Round kick or side kick?', 'Morning class or evening class?', 'Pads or games?', 'Left leg or right leg?', 'Sparring or pads?', 'Water or squash?', 'High kick or fast kick?', 'Red gloves or black gloves?', 'Jumping kick or spinning kick?', 'Skipping or star jumps?', 'Stripes or belts?', 'Mince pies or chocolate?'],
  KRBA: ['Jab or cross?', 'Bag or pads?', 'Orthodox or southpaw?', 'Skipping or running?', 'Head or body?', 'Morning run or evening gym?', 'Hook or uppercut?', 'Music on or off?', 'Three rounds or six?', 'Speed or power?', 'Sparring or drills?', 'Gym on Boxing Day: yes or no?'],
  KR: ['Kick or punch to score?', 'Attack or counter?', 'Points or continuous?', 'Front leg or back leg?', 'Home crowd or away day?', 'Head kick or body kick?', 'Speed or timing?', 'Gold at home or silver abroad?', 'Early bout or late bout?', 'Spin or straight?', 'Team event or individual?', 'Rest day or extra session?'],
}
const tip = c => ({ PKA: t => [`Training tip 💡 ${t}`, `Training tip 💡 ${t} Try it in your next class and see the difference.`, `Training tip 💡 ${t} What’s the best tip you’ve been given? 👇`],
  KRBA: t => [t, `${t} Simple, but it’s what separates people. Work on it this week.`, `${t} What does your coach always tell you?`],
  KR: t => [`${t} 🔴⚫`, `Training tip 🔴⚫ ${t} Take it into your next session.`, `Training tip 🔴⚫ ${t} What’s yours? 👇`] }[c])
const all = v => ({ PKA: v, KRBA: v, KR: v })

const POSTS = {
  clip: { PKA: ['Tonight’s class 🎬', 'Smiles, sweat and a few big kicks 🎬 Tonight’s class.', 'Can you spot yourself? 🎬'], KRBA: ['Tonight.', 'Good session tonight. Everyone worked.', 'Who was in tonight?'], KR: ['Tonight’s work 🔴⚫', 'The team putting the work in tonight 🔴⚫', 'Who trained tonight? 🔴⚫'] },
  moment: { PKA: ['Work going in 💪 [Who’s in it]', 'One of our favourite moments from class this week 📸 [Who’s in it]', 'What was your best moment in class this week? 📸 [Who’s in it]'], KRBA: ['Work going in. [Who’s in it]', '[Who’s in it] putting a shift in this week. This is how it’s done.', 'Who worked hardest this week? [Who’s in it]'], KR: ['Work going in 🔴⚫ [Who’s in it]', '[Who’s in it] putting the work in this week 🔴⚫ This is what the results are built on.', 'Who’s your training partner this week? 🔴⚫ [Who’s in it]'] },
  houses: all(['[House] win {last}! 🏆', '[House] win {last}! 🏆 Final points: [scores from House League]. Well done to every student who earned a point, because every one counted.', '[House] take {last} 🏆 Final points: [scores from House League]. Which house are you in, and who’s taking {month}? 👇']),
  'coming-up': { PKA: ['Coming up in {month} 📅 [event, date]', 'Here’s what’s coming up in {month} 📅 [event, date]. Pop it in the diary!', 'Who’s joining us in {month}? 📅 [event, date] 👇'], KRBA: ['{month}: [event, date].', 'Coming up in {month}: [event, date]. Come down and support.', '{month}: [event, date]. Who’s coming?'], KR: ['Next up: [event, date] 🔥', 'Coming up in {month} 🔥 [event, date]. The team’s ready. Come and get behind them.', 'Who’s coming to support? 🔥 [event, date] 👇'] },
  'then-now': { PKA: ['Then ➡️ now. [First name + initial], [year] to today. #Throwback', 'Then ➡️ now 🥋 [First name + initial] started in [year]. One class at a time, look how far they’ve come. #Throwback', 'Then ➡️ now 🥋 [First name + initial], [year] to today. How long have you been training? 👇 #Throwback'], KRBA: ['[Year]. Now. #Throwback', '[First name + initial], [year] to today. Years of turning up. That’s all it takes. #Throwback', '[First name + initial], [year] to today. When did you start? #Throwback'], KR: ['[Year] ➡️ now 🔴⚫ #Throwback', '[First name + initial], [year] to today 🔴⚫ Years of work behind every result. #Throwback', '[First name + initial], [year] to today 🔴⚫ Where were you in [year]? 👇 #Throwback'] },
  throwback: { PKA: ['Throwback 📼 [event, year]. #Throwback', 'Throwback 📼 [event, year]. A few younger faces in this one, and a lot of good memories. #Throwback', 'Throwback 📼 [event, year]. Who do you recognise? Tag them 👇 #Throwback'], KRBA: ['[Event, year]. #Throwback', 'From the archive. [Event, year]. The gym’s changed, the work hasn’t. #Throwback', '[Event, year]. Who was there? #Throwback'], KR: ['From the archive 📼 [event, year]. #Throwback', 'From the archive 📼 [event, year]. The people who built this team. #Throwback', 'From the archive 📼 [event, year]. Who do you recognise? 👇 #Throwback'] },
  spotlight: { PKA: ['Meet [name] ⭐', 'Meet [name] ⭐ “[one line from them]” Say hello next time you see them in class.', 'Meet [name] ⭐ “[one line from them]” What would you like to ask them? 👇'], KRBA: ['[Name].', 'Meet [name]. “[one line from them]” First in, last out.', 'Meet [name]. “[one line from them]” Who should we feature next?'], KR: ['[Name] 🔴⚫', 'Meet [name] 🔴⚫ “[one line from them]” Part of what makes this team.', 'Meet [name] 🔴⚫ “[one line from them]” Who should be next? 👇'] },
  countdown: { PKA: ['[x] sleeps to [event] ⏳', 'Only [x] sleeps to [event] ⏳ We can’t wait!', '[x] sleeps to [event] ⏳ Who’s excited?'], KRBA: ['[x] days. [Event].', '[x] days to [event]. The work’s nearly done.', '[x] days to [event]. Ready?'], KR: ['[x] days to [event] 🔥', '[x] days to [event] 🔥 Last sessions going in now.', '[x] days to [event] 🔥 Who’s ready?'] },
  results: { PKA: ['Well done [first name + initial] 🏆 [what they achieved].', 'We’re so proud of [first name + initial] 🏆 [what they achieved]. All those classes paid off.', '[First name + initial] 🏆 [what they achieved]. Leave them a well done 👇'], KRBA: ['[First name + initial]. [Result].', '[First name + initial]. [Result] at [event]. Composed, patient, earned.', '[First name + initial]. [Result] at [event]. What did you make of that finish?'], KR: ['[Event] 🏆 [first name + initial: result].', '[Event] results 🏆 [first name + initial: result]. Proud of every one of you who stepped on.', '[Event] results 🏆 [first name + initial: result]. Who stood out for you? 👇'] },
  behind: { PKA: ['Behind the scenes 👀 [what’s going on].', 'Behind the scenes 👀 [what’s going on]. There’s a lot that goes on before the class starts!', 'Behind the scenes 👀 Can you guess what we’re up to? 👇'], KRBA: ['Before the bell. [What’s going on].', 'The bit you don’t see. [What’s going on].', 'What’s your routine before you train? [What’s going on].'], KR: ['Behind the scenes 👀 [what’s going on].', 'The bit nobody sees 👀 [what’s going on].', 'Guess where we are 👀 👇'] },
  showreel: { PKA: ['{month} in 30 seconds 🎞', '{month} in 30 seconds 🎞 Thank you to everyone who trained with us this month. We loved every class.', '{month} in 30 seconds 🎞 Can you spot yourself? 👇'], KRBA: ['{month}.', '{month} on film. Good work, good people, same standards.', '{month} on film. Best moment?'], KR: ['{month} on film 🎞', '{month} on film 🎞 Training, travelling and hands raised.', '{month} on film 🎞 Which moment was yours? 👇'] },
  share: all(['New reel is up 🔁', 'New reel is up 🔁 Go and have a look, you might be in it!', 'New reel is up 🔁 Have you seen it yet?']),
  roundup: { PKA: ['That’s {month} done ✅', 'That’s {month} done ✅ [x] new starters, [x] belts, [x] medals. Thank you for a brilliant month. Next up: {nextAdvert}', 'That’s {month} done ✅ [x] new starters, [x] belts, [x] medals. What was your best bit? 👇'], KRBA: ['{month}. Done.', '{month} done. [x] new starters, [x] bouts, [x] wins. On to the next.', '{month} done. What are you working on next?'], KR: ['{month} ✅', '{month} ✅ [x] events, [x] medals. Good month. On to the next one.', '{month} ✅ [x] events, [x] medals. What was your highlight? 👇'] },
  'club-1': { PKA: ['Class is better with a friend 👯 Bring one along.', 'Know someone who’d love class? 👯 Send them this and bring them along. Their first class is free.', 'Who would you bring to class? 👯 Send them this. Their first class is free.'], KRBA: ['Bring someone.', 'Know someone who should be boxing? Send them this and bring them down.', 'Who should be in here with you? Send them this.'], KR: ['Bring someone who can keep up 🔴⚫', 'Know someone who’d suit the team? 🔴⚫ Send them this and bring them down to train.', 'Who should be training with us? 🔴⚫ Send them this.'] },
  'club-2': all(['Follow us and tag us 📱', 'Follow us and tag us in your training photos 📱 We love seeing them. Please check with parents first if other children are in the picture.', 'Are you following us yet? 📱 Tag us in your training photos, and check with parents first if other children are in the picture.']),
  'club-3': all(['Enjoying your training? ⭐ Leave us a review.', 'Enjoying your training? ⭐ A quick review helps other people find us, and it means a lot to the coaches. [Review link].', 'What would you tell someone thinking of joining? ⭐ Pop it in a review for us. [Review link].']),
  'club-4': all(['{next} dates 📅 [dates].', 'Here’s what’s coming up in {next} 📅 [dates]. Pop them in the diary now.', 'Have you got {next} in the diary? 📅 [dates]. Ask your coach if you’re not sure what’s for you.']),
  'club-5': { PKA: ['Five minutes at home 🏠 One kick, ten each side.', 'Five minutes at home makes a big difference 🏠 Pick one kick and do ten each side, slow and tidy. Show your coach next class.', 'What are you practising at home this week? 🏠 Pick one kick and do ten each side.'], KRBA: ['Three rounds of skipping at home. That’s it.', 'Work to do at home: three rounds of skipping, then three of shadow boxing. Show us at the next session.', 'What are you working on at home this week?'], KR: ['Homework 🔴⚫ One technique, fifty each side.', 'Homework for the week 🔴⚫ One technique, fifty each side. Quality first. Show your coach at the next session.', 'What are you sharpening this week? 🔴⚫ One technique, fifty each side.'] },
  christmas: { PKA: ['Merry Christmas from Derby PKA 🎄', 'Merry Christmas from all of us at Derby PKA 🎄 Thank you to every student, parent and coach for a brilliant year. Enjoy the break, and see you in January!', 'Merry Christmas from all of us at Derby PKA 🎄 Did anyone get new gloves today? 👇'], KRBA: ['Merry Christmas from KRBA.', 'Merry Christmas from everyone at KRBA. Eat well, rest up, and we’ll see you in January.', 'Merry Christmas from KRBA. Who’s training tomorrow?'], KR: ['Merry Christmas from Team Kode Red 🎄🔴⚫', 'Merry Christmas from Team Kode Red 🎄 Thank you to every fighter, family and coach who travelled with us this year.', 'Merry Christmas from Team Kode Red 🎄 What’s the best thing in your stocking? 👇'] },
  'look-back': { PKA: ['{year} ✅ Thank you, everyone.', 'What a year! 🎆 {year} in numbers: [x] new starters, [x] belts, [x] medals. Thank you to every student, parent and coach who made it happen.', 'What a year! 🎆 [x] new starters, [x] belts, [x] medals. What was your best moment of {year}? 👇'], KRBA: ['{year}. Good work.', '{year}. [x] bouts, [x] wins, and a lot of rounds nobody saw. Thank you to everyone who trained with us.', '{year} done. What did you learn this year?'], KR: ['{year} 🔴⚫ What a team.', '{year} 🔴⚫ [x] events, [x] medals and a lot of miles. Thank you to every fighter, family and coach.', '{year} 🔴⚫ [x] events, [x] medals. What was your moment of the year? 👇'] },
  // ideas list
  'tonights-session': all(['Tonight’s session 🔥', 'Tonight’s session 🔥 This is what it’s all about: good people working hard together.', 'Tonight’s session 🔥 Who was there? 👇']),
  'throwback-to-now': all(['Where it started ⏪ Where it’s got to.', 'From first class to where they are now ⏪ Some go on to lead, some to compete, some to coach. They all started as beginners.', 'From first class to where they are now ⏪ Where would you like kickboxing to take you? 👇']),
  'new-starters': all(['Beginners welcome 👋 Your first class is free.', 'Thinking about starting? 👋 You don’t need to be fit, flexible or brave, just come as you are. Your first class is free. Message us to book.', 'What’s stopped you trying a class so far? 👋 Ask us anything below. Your first one is free.']),
  'train-as-family': all(['Train together 👨‍👩‍👧 First class free.', 'Train together 👨‍👩‍👧 Friendly, non-contact kickboxing for all ages, and something you can all talk about on the way home. Message us for a free first class.', 'Who in your family would win on the pads? 👨‍👩‍👧 Come and find out. First class free.']),
  'ladies-only': all(['Ladies only 💪 [Day and time].', 'Ladies only 💪 Get fit, build confidence and learn real skills with a group who’ll cheer you on. [Day and time]. Message us to book in.', 'Who would you bring with you? 💪 Ladies only, [day and time]. Tag her 👇']),
  'self-defence': all(['Darker evenings 🌙 Learn to look after yourself.', 'Darker evenings 🌙 A few simple skills can make you feel a lot more confident getting home. Message us to try a class.', 'What would help you feel more confident on dark evenings? 🌙 Come and try a class with us.']),
  'whats-happening': all(['This week 📣 [what’s on]', 'Here’s what’s on at the club this week 📣 [what’s on: gradings, comps, socials, class changes]. See you there!', 'This week at the club 📣 [what’s on]. Which are you coming to? 👇']),
  'upcoming-events': all(['Save the date 📅 [event + date]', 'Coming up 📅 [event + date]. It’s going to be a good one, so save the date and bring the family.', 'Coming up 📅 [event + date]. Who’s in? 👇']),
  'parking-times': all(['Free on-site parking 🅿️', 'Free on-site parking 🅿️ so that’s one less thing to worry about. Classes for every age and level, times in the comments 👇', 'Which class suits you best? 🅿️ Free parking on site, and times in the comments 👇']),
  'positive-feedback': all(['⭐ “[paste a real review, with their permission]”', 'Messages like this make our day ⭐ “[paste a real review, with their permission]” Thank you!', '“[paste a real review, with their permission]” ⭐ What do you enjoy most about training with us? 👇']),
  'kickboxing-legends': all(['Greatest of all time? 🏆', 'We all have that one fighter we could watch all day 🏆 Tell us yours, and the bout we need to see.', 'Who’s the best fighter you’ve ever watched? 🏆 Tell us below 👇']),
  'brain-teaser': all(['Name the technique 🧠', 'Brain teaser 🧠 Have a look, have a guess, and no asking your coach! Answers below 👇', 'Can you name this technique? 🧠 Bonus point if you can say when you’d use it 👇']),
  giveaway: all(['GIVEAWAY 🎁 [prize]. Like, share and tag a friend. Closes [date].', 'GIVEAWAY 🎁 A thank you to everyone who supports the club. Win [prize]. To enter, like, share and tag a friend who should train with you. Closes [date].', 'Who would you share it with? 🎁 Win [prize]. Like, share and tag them below. Closes [date].']),
  'funny-quote': all(['Tag someone this is 😂', 'We’ve all trained with one of these 😂 Tag them, they’ll know why.', 'Is this you, or your training partner? 😂 👇']),
  'quality-kickboxing': all(['Good coaching. Good people. 🥋', 'Quality kickboxing 🥋 Qualified coaches, a proven grading pathway and a club that feels like family.', 'What made you choose our club? 🥋 Tell us below 👇']),
  'share-kode-red': all(['Team Kode Red 🔴', 'Our Team Kode Red fighters doing the club proud 🔴 Every one of them started in a class like yours.', 'Would you like to compete one day? 🔴 Our Team Kode Red fighters started just where you are 👇']),
}
POSTS['training-tip'] = POSTS.tip = 'tip'
POSTS.progression = POSTS['then-now']

// Posts built from real names (belt winners, gradings, awards…) keep their names: only the words around them change.
const ASK = { champs: 'Know one of them? Leave them a well done 👇', belts: 'Know one of them? Leave them a well done 👇', grading: 'Which belt are you working towards? 👇', awards: 'Who would you give an award to? 👇', record: 'Leave them a well done 👇', pb: 'What’s your latest PB? 👇',
  milestone: 'How many have you done this year? 👇', welcome: 'What do you remember about your first class? 👇', birthday: 'Leave them a 🎂 below', roundup: 'What was your best moment? 👇' }
const isTags = p => /^(#[\w]+\s*)+$/.test(p.trim())
function around(caption, kind) {
  const parts = (caption || '').split(/\n\n+/).filter(p => p.trim())
  const tags = parts.filter(isTags), text = parts.filter(p => !isTags(p))
  if (text.length < 2) return null
  const names = text.slice(0, Math.max(2, text.length - 1)), end = tags.length ? tags : (text.at(-1).match(/#[\w]+/g) ? [text.at(-1).match(/#[\w]+/g).join(' ')] : [])
  const put = a => [...a, ...end].join('\n\n')
  return [put(names), caption, put([...names, ASK[kind] || 'Leave them a well done 👇'])]
}

// A post typed in by hand has no plan behind it, so go by its title
const BY_TITLE = [[/christmas/i, 'christmas'], [/look(ing)? back at 20/i, 'look-back'], [/then and now|throwback to now/i, 'then-now'], [/throwback|archive/i, 'throwback'], [/first class|new starters|year starters/i, 'new-starters'], [/training tip/i, 'tip'],
  [/name the (combination|technique)/i, 'brain-teaser'], [/bout clip|results/i, 'results'], [/come and train/i, 'advert'], [/showreel/i, 'showreel'], [/spotlight/i, 'spotlight'], [/behind the scenes/i, 'behind'], [/round-?up/i, 'roundup'], [/house winners/i, 'houses']]

// { styles: [[name, text]…], known: every caption the app itself wrote for this post }. base = the caption it first came with.
export function captionsFor({ idea_key: key = '', brand, title = '', post_date }, base = '', event = null) {
  const club = TAGS[brand] ? brand : 'KR', date = post_date || new Date().toISOString().slice(0, 10)
  const [kind, a, , slugY] = (key || '').split(':')
  const who = athleteOf(brand)
  if (who) {
    const slug = kind === 'year' ? slugY : kind === 'plan' && !a.startsWith('own-') ? plainSlug(a) : BY_TITLE.find(([re]) => re.test(title))?.[1]
    const three = athleteStyles(slug, who, kind === 'year' ? a : date.slice(0, 7))
    return { styles: three.map((t, k) => [STYLES[k], t]), known: [kind && base, ...three].filter(Boolean) }
  }
  if (kind === 'event') {
    const three = event ? eventCaptions(event, slugY).map((s, k) => [STYLES[k], `${s}\n\n${TAGS[club]}`]) : []
    return { styles: three, known: [base, ...three.map(x => x[1])].filter(Boolean) }
  }
  let slug = kind === 'year' ? slugY : kind === 'plan' ? a : null, ym = kind === 'year' ? a : date.slice(0, 7)
  const own = slug?.startsWith('own-')
  if (!kind || own) slug = BY_TITLE.find(([re]) => re.test(title))?.[1]
  const [y, m] = ym.split('-').map(Number), i = m - 1
  const name = n => new Date(2027, (n + 11) % 12, 15).toLocaleDateString('en-GB', { month: 'long' })
  const next = m === 12 ? 1 : m + 1
  const fill = s => s.replaceAll('{month}', name(m)).replaceAll('{last}', name(m - 1)).replaceAll('{next}', name(next)).replaceAll('{year}', y).replaceAll('{nextAdvert}', monthPlan(`${y}-${String(next).padStart(2, '0')}`, club, 3).find(p => p.key.endsWith(':advert'))?.title.replace(/^Advert: /, '') || '')
  let set = null
  if (slug === 'belts' || (kind && !['year', 'plan'].includes(kind))) {
    const three = around(base, slug || kind)
    return { styles: three ? STYLES.map((n, k) => [n, three[k]]) : [], known: [base, ...(three || [])] }
  }
  if (slug === 'advert') set = ADVERTS[m][club]
  else if (slug === 'reminder') set = ADVERTS[m][club].map(s => (club === 'KRBA' ? 'Still time. ' : 'Still time 👋 ') + s)
  else if (POSTS[slug] === 'tip') set = tip(club)(TIPS[club][i])
  else if (slug === 'question') set = [QUESTIONS[club][i], club === 'KRBA' ? `One for the gym. ${QUESTIONS[club][i]}` : `Quick one for you 👋 ${QUESTIONS[club][i]} We’d love to hear.`, `${QUESTIONS[club][i]} Tell us below${club === 'KRBA' ? '.' : ' 👇'}`]
  else if (slug === 'poll') set = [POLLS[club][i], club === 'KRBA' ? `Settle it. ${POLLS[club][i]}` : `Help us settle this one 😄 ${POLLS[club][i]}`, `${POLLS[club][i]} Vote now${club === 'KRBA' ? '.' : ' 👇'}`]
  else set = POSTS[slug]?.[club]
  const planned = kind === 'year' ? monthPlan(ym, club, 3).find(p => p.key === planKey(ym, club, slug))?.caption : ''
  if (club === 'KRBA' && /^club-/.test(slug || '')) set = set.map(s => s.replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, ''))
  const styles = (set || []).map((s, k) => [STYLES[k], `${fill(s)}\n\n${TAGS[club]}`])
  return { styles, known: [planned, base && kind ? base : '', ...styles.map(s => s[1])].filter(Boolean) }
}
