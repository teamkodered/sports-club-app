// 🏃 Running plans (Dec 2026) -- built from the club's KR plans, the squad plans and the GB sheet, tidied into
// three goals with three blocks each (6-10 weeks), and a version of each for every age group (same layout,
// scaled numbers):  General cycle 1·2·3  ·  Bout plan 1·2·3  ·  Weight cut 1·2·3
//
// A session is a list of steps the guided run plays through:
//   S  sprints:   { k:'S', d: metres, n: reps, rest: secs, every: secs (go on every …) }
//   I  intervals: { k:'I', on, off, n }                          (secs)
//   X  mixed set: { k:'X', parts: [[on, off], …], n }            e.g. 50/10, 40/20 … ×4
//   C  hard runs: { k:'C', m: minutes, n, rest: minutes, jog }  e.g. 3 min hard / 1 min jog ×5
//   H  hills:     { k:'H', m, n }                                hard up, jog back down
//   W  walk-run:  { k:'W', walk: secs, run: mins, n }
//   T  steady:    { k:'T', lo, hi }                              minutes
//   R  rounds:    { k:'R', n, m, rest }                          fight-pace rounds (3×3 max)

export const AGE_BANDS = [
  ['u13', '9–13'], ['14_16', '14–16'], ['17_18', '17–18'], ['18p', '18+'],
]
export function bandForDob(dob) {
  if (!dob) return '18p'
  const b = new Date(dob), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--
  return a <= 13 ? 'u13' : a <= 16 ? '14_16' : a <= 18 ? '17_18' : '18p'
}

const S = (d, n, o = {}) => ({ k: 'S', d, n, rest: o.rest ?? (o.every ? null : 60), every: o.every || null })
const I = (on, off, n) => ({ k: 'I', on, off, n })
const X = (parts, n) => ({ k: 'X', parts, n })
const C = (m, n, rest = 1, jog = true) => ({ k: 'C', m, n, rest, jog })
const H = (m, n) => ({ k: 'H', m, n })
const W = (walk, run, n) => ({ k: 'W', walk, run, n })
const T = (lo, hi) => ({ k: 'T', lo, hi })
const R = (n, m, rest = 1) => ({ k: 'R', n, m, rest })
const run = (name, steps, extra = {}) => ({ name, steps, ...extra })
const BIKE = { bike: true }
const LADDER = [[50, 10], [40, 20], [30, 30], [20, 40], [10, 50]]

export const RUN_PLANS = [
  // ── GENERAL CYCLE ───────────────────────────────────────────────────────────────────────────
  { key: 'general1', family: 'general', stage: 1, name: 'General cycle 1', sub: 'Base', weeks: 8,
    bestFor: 'New to running or coming back after a break. Builds a strong base in 8 weeks.',
    note: 'Runs on grass, not concrete. Run 3 builds you up to 20–30 minutes non-stop.',
    plan: [
      [run('Sprints', [S(20, 4)]), run('Intervals', [I(20, 60, 4)]), run('Walk / run', [W(60, 4, 4)])],
      [run('Sprints', [S(20, 4)]), run('Intervals', [I(20, 60, 5)]), run('Walk / run', [W(60, 4, 4)])],
      [run('Sprints', [S(30, 4)]), run('Intervals', [I(30, 60, 4)]), run('Walk / run', [W(50, 5, 4)])],
      [run('Sprints', [S(30, 4)]), run('Intervals', [I(30, 60, 5)]), run('Walk / run', [W(30, 5, 4)])],
      [run('Sprints', [S(30, 5)]), run('Intervals', [I(30, 60, 6)]), run('Walk / run', [W(15, 5, 4)])],
      [run('Sprints', [S(30, 5)]), run('Intervals', [I(45, 60, 5)]), run('Walk / run', [W(10, 6, 4)])],
      [run('Sprints', [S(30, 6)]), run('Intervals', [I(60, 60, 4)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(30, 6)]), run('Hard / jog', [C(1, 5, 1)]), run('Steady', [T(20, 30)])],
    ] },
  { key: 'general2', family: 'general', stage: 2, name: 'General cycle 2', sub: 'Build', weeks: 8,
    bestFor: 'You can already run 20–30 minutes. Builds speed, hills and engine.',
    note: 'Sprints get longer every week; hills from week 4. Runs on grass.',
    plan: [
      [run('Sprints', [S(30, 6)]), run('Hard / jog', [C(2, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(40, 6)]), run('Hard / jog', [C(2.5, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(50, 6)]), run('Hard / jog', [C(3, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(60, 6)]), run('Hills', [H(2, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(70, 8)]), run('Hills', [H(2.5, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(80, 8)]), run('Hills', [H(3, 3)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(90, 10)]), run('Hills', [H(3, 4)]), run('Steady', [T(20, 40)])],
      [run('Sprints', [S(100, 10)]), run('Hills', [H(3, 5)]), run('Steady', [T(20, 40)])],
    ] },
  { key: 'general3', family: 'general', stage: 3, name: 'General cycle 3', sub: 'Strong', weeks: 8,
    bestFor: 'Fit and training most days. Squad-level block: max-effort intervals and 15/15s.',
    note: 'Intense runs are max effort with 1 minute rest. Add a 4th easy 20–30 min run if you feel good.',
    plan: [
      [run('Sprints', [S(20, 6)]), run('Intense', [C(4, 4)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(30, 6)]), run('Intense', [C(3, 5)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(40, 6)]), run('Intense', [C(2, 7)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(30, 6)]), run('Intense (max)', [C(1, 8)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(20, 6)]), run('Intense (max)', [C(2, 4)]), run('15/15s', [I(15, 15, 12), I(15, 15, 12)], { gap: 90 })],
      [run('Sprints', [S(10, 6)]), run('30s sprints', [I(30, 60, 6)]), run('15/15s', [I(15, 15, 16), I(15, 15, 16)], { gap: 90 })],
      [run('Sprints', [S(30, 8)]), run('30s sprints', [I(30, 60, 8)]), run('Steady', [T(30, 40)])],
      [run('Sprints', [S(30, 10)]), run('Hard / jog', [C(3, 6)]), run('Steady', [T(30, 40)])],
    ] },

  // ── BOUT PLANS (count back from the bout date) ──────────────────────────────────────────────
  { key: 'bout1', family: 'bout', stage: 1, name: 'Bout plan 1', sub: 'Full camp', weeks: 10, bout: true,
    bestFor: 'Bout 8–10 weeks away. Full camp that peaks in fight week.',
    note: '15 min warm-up before every sprint session, ready for 100%. "Go on every 60 sec" = start the next one on the minute.',
    plan: [
      [run('Repeated speed', [S(10, 4, { every: 60 }), S(15, 4, { every: 60 })]), run('Intervals', [X([[60, 60], [30, 60]], 5)]), run('Continuous', [C(10, 2, 2, false)])],
      [run('Repeated speed', [S(10, 6, { every: 60 }), S(15, 6, { every: 60 })]), run('Intervals', [X([[30, 60], [20, 60]], 6)]), run('Continuous', [C(10, 2, 2, false)])],
      [run('Repeated speed', [S(20, 4, { every: 60 }), S(15, 4, { every: 60 }), S(10, 4, { every: 60 })]), run('Intervals', [X([[30, 90], [30, 60], [30, 30]], 4)]), run('Continuous', [C(8, 2, 2, false)])],
      [run('Repeated speed', [S(20, 6, { every: 60 }), S(15, 6, { every: 60 }), S(10, 6, { every: 60 })]), run('Intervals', [I(30, 120, 4)]), run('Continuous', [C(5, 3, 1, false)])],
      [run('Repeated speed', [S(30, 3, { every: 60 }), S(20, 6, { every: 60 })]), run('Ladder (bike)', [X(LADDER, 4)], BIKE), run('Continuous', [C(4, 4, 1, false)])],
      [run('Repeated speed', [S(40, 4, { every: 90 }), S(30, 3, { every: 90 })]), run('Intervals', [X([[60, 60], [30, 60]], 5)]), run('Continuous', [C(3, 5, 1, false)])],
      [run('Repeated speed', [S(40, 4, { every: 90 }), S(30, 4, { every: 90 }), S(20, 4, { every: 90 })]), run('Intervals', [X([[30, 60], [20, 60]], 6)]), run('Continuous', [C(2, 6, 1, false)])],
      [run('Repeated speed', [S(50, 2, { every: 90 }), S(40, 2, { every: 90 }), S(30, 2, { every: 90 })]), run('Intervals', [X([[30, 90], [30, 60], [30, 30]], 4)]), run('Rounds', [R(3, 3, 1)])],
      [run('Repeated speed', [S(60, 1, { every: 90 }), S(50, 3, { every: 90 }), S(40, 3, { every: 90 })]), run('Intervals', [I(30, 120, 4)]), run('Rounds', [R(3, 3, 1)])],
      [run('Repeated speed', [S(60, 2, { every: 90 }), S(50, 2, { every: 90 }), S(40, 2, { every: 90 })]), run('Ladder (bike)', [X(LADDER, 4)], BIKE), run('Rounds (sharp)', [R(3, 2, 1)])],
    ] },
  { key: 'bout2', family: 'bout', stage: 2, name: 'Bout plan 2', sub: 'Short camp', weeks: 6, bout: true,
    bestFor: 'Bout 5–6 weeks away. Short camp: max-effort work then rounds at fight pace.',
    note: 'Rounds are run at fight pace with 1 minute rest -- the same rounds as your bout.',
    plan: [
      [run('Sprints', [S(30, 6)]), run('Intense (max)', [C(1, 8)]), run('Steady', [T(20, 30)])],
      [run('Sprints', [S(20, 6)]), run('Intense (max)', [C(2, 4)]), run('Rounds', [R(3, 3, 1)])],
      [run('Repeated speed', [S(40, 4, { every: 90 }), S(30, 3, { every: 90 })]), run('Intervals', [X([[60, 60], [30, 60]], 5)]), run('Hard / jog', [C(3, 5)])],
      [run('Repeated speed', [S(40, 4, { every: 90 }), S(30, 4, { every: 90 }), S(20, 4, { every: 90 })]), run('Intervals', [X([[30, 60], [20, 60]], 6)]), run('Rounds', [R(3, 3, 1)])],
      [run('Repeated speed', [S(50, 2, { every: 90 }), S(40, 2, { every: 90 }), S(30, 2, { every: 90 })]), run('Intervals', [X([[30, 90], [30, 60], [30, 30]], 4)]), run('Rounds', [R(3, 3, 1)])],
      [run('Sprints (sharp)', [S(10, 6)]), run('Ladder (bike)', [X(LADDER, 3)], BIKE), run('Easy', [T(15, 20)])],
    ] },
  { key: 'bout3', family: 'bout', stage: 3, name: 'Bout plan 3', sub: 'Rounds sharpener', weeks: 3, bout: true,
    bestFor: 'Bout 2–3 weeks away, or staying sharp between bouts. 3×3 rounds max.',
    note: 'Never more than 3 rounds of 3 minutes. Fight week is light -- stay sharp, stay fresh.',
    plan: [
      [run('Repeated speed', [S(30, 6, { every: 60 })]), run('Rounds', [R(3, 3, 1)]), run('15/15s', [I(15, 15, 12), I(15, 15, 12)], { gap: 90 })],
      [run('Repeated speed', [S(40, 6, { every: 90 })]), run('Rounds', [R(3, 3, 1)]), run('30/30s', [I(30, 30, 8)])],
      [run('Sprints (sharp)', [S(20, 4)]), run('Rounds (easy pace)', [R(2, 3, 1)]), run('Easy', [T(15, 20)])],
    ] },

  // ── WEIGHT CUT (low impact -- bike when making weight) ──────────────────────────────────────
  { key: 'weight1', family: 'weight', stage: 1, name: 'Weight cut 1', sub: 'Steady burn', weeks: 6, minBand: '14_16',
    bestFor: 'Keeping weight in check while staying fit. Mostly steady, low impact.',
    note: 'Bike sessions can be swapped for a run on grass. Eat and drink properly -- talk to your coach about weight.',
    plan: [
      [run('Steady', [T(20, 30)]), run('Intervals (bike)', [I(30, 60, 6)], BIKE), run('Long steady', [T(25, 35)])],
      [run('Steady', [T(25, 35)]), run('Intervals (bike)', [I(30, 60, 7)], BIKE), run('Long steady', [T(30, 40)])],
      [run('Steady', [T(25, 35)]), run('30/30s (bike)', [I(30, 30, 10)], BIKE), run('Long steady', [T(30, 40)])],
      [run('Steady', [T(30, 40)]), run('Hard / jog', [C(3, 4)]), run('Long steady', [T(30, 40)])],
      [run('Steady', [T(30, 40)]), run('30/30s (bike)', [I(30, 30, 12)], BIKE), run('Long steady', [T(35, 45)])],
      [run('Steady', [T(30, 40)]), run('Hard / jog', [C(3, 5)]), run('Long steady', [T(35, 45)])],
    ] },
  { key: 'weight2', family: 'weight', stage: 2, name: 'Weight cut 2', sub: 'Making weight', weeks: 4, minBand: '14_16',
    bestFor: '3–4 weeks to make weight. Bike-based so your legs stay fresh for quality sprints.',
    note: 'No impact on weight-making days -- bike. Never cut water to make weight; your coach sets the target.',
    plan: [
      [run('Steady (bike)', [T(30, 40)], BIKE), run('30/30s (bike)', [I(30, 30, 10)], BIKE), run('Sprints', [S(20, 6)])],
      [run('Steady (bike)', [T(30, 40)], BIKE), run('Ladder (bike)', [X(LADDER, 3)], BIKE), run('Sprints', [S(20, 6)])],
      [run('Steady (bike)', [T(35, 45)], BIKE), run('15/15s (bike)', [I(15, 15, 12), I(15, 15, 12)], { ...BIKE, gap: 90 }), run('Sprints', [S(30, 6)])],
      [run('Steady (bike)', [T(30, 40)], BIKE), run('Ladder (bike)', [X(LADDER, 4)], BIKE), run('Sprints', [S(20, 6)])],
    ] },
  { key: 'weight3', family: 'weight', stage: 3, name: 'Weight cut 3', sub: 'Fight week', weeks: 2, minBand: '14_16',
    bestFor: 'The last 1–2 weeks before a weigh-in. Light, sharp, nothing heavy.',
    note: 'Keep it light. Weigh-in plans are agreed with your coach.',
    plan: [
      [run('Easy (bike)', [T(20, 30)], BIKE), run('Sprints (sharp)', [S(10, 6)]), run('Easy (bike)', [T(20, 20)], BIKE)],
      [run('Easy (bike)', [T(15, 20)], BIKE), run('Sprints (sharp)', [S(10, 4)])],
    ] },
]
// Bout plans: Run 4 every week -- an easy steady run for aerobic base + recovery between the hard sessions
// (counts towards the week like the others; bike instead if making weight). Shorter as the bout gets close.
RUN_PLANS.filter(p => p.bout).forEach(p => p.plan.forEach((wk, i) => {
  const toGo = p.plan.length - 1 - i
  const t = toGo >= 3 ? T(25, 35) : toGo === 2 ? T(20, 25) : toGo === 1 ? T(20, 20) : T(15, 15)
  wk.push(run(toGo === 0 ? 'Shake-out (easy)' : 'Steady (easy)', [t], { easy: true, note: 'Easy pace -- bike instead if making weight' }))
}))
export const PLAN_FAMILIES = [['general', 'General cycle', '#E6B800'], ['bout', 'Bout plan', '#E24B4A'], ['weight', 'Weight cut', '#3DC8FF']]
// what comes next when a block ends (the coach can always change it)
export const NEXT_PLAN = { general1: 'general2', general2: 'general3', general3: 'general1', bout1: 'general1', bout2: 'general1', bout3: 'general1', weight1: 'general2', weight2: 'weight3', weight3: 'general1' }

// ── age versions: same layout, scaled numbers ──────────────────────────────────────────────────
const BAND = {
  u13: { f: 0.5, runs: 2, steady: [10, 20], round: 1.5 },
  '14_16': { f: 0.75, runs: 3, steady: [15, 25], round: 2 },
  '17_18': { f: 0.9, runs: 4, steady: [20, 30], round: 3 },
  '18p': { f: 1, runs: 4, steady: null, round: 3 },
}
const r5 = (v, step = 5, min = step) => Math.max(min, Math.round(v / step) * step)
const rHalf = v => Math.max(0.5, Math.round(v * 2) / 2)
function scaleStep(s, b) {
  const f = b.f
  if (f === 1) return s
  const reps = n => Math.max(2, Math.round(n * (0.55 + 0.45 * f)))
  switch (s.k) {
    case 'S': return { ...s, d: r5(s.d * (f < 0.7 ? 0.6 : f), 5, 10), n: reps(s.n) }
    case 'I': return { ...s, on: r5(s.on * Math.sqrt(f), 5, 10), n: reps(s.n) }
    case 'X': return { ...s, n: Math.max(2, Math.round(s.n * (0.5 + 0.5 * f))) }
    case 'C': return { ...s, m: rHalf(s.m * f), n: reps(s.n) }
    case 'H': return { ...s, m: rHalf(s.m * f), n: reps(s.n) }
    case 'W': return { ...s, run: rHalf(s.run * (0.6 + 0.4 * f)) }
    case 'T': { const [lo, hi] = b.steady || [s.lo, s.hi]; return { ...s, lo: Math.min(s.lo, lo), hi: Math.min(s.hi, hi) } }
    case 'R': return { ...s, m: Math.min(s.m, b.round) }
    default: return s
  }
}
export function planFor(key, band = '18p') {
  const p = RUN_PLANS.find(x => x.key === key); if (!p) return null
  const b = BAND[band] || BAND['18p']
  const sched = p.plan.map(wk => {
    let list = wk.map(r => ({ ...r, steps: r.steps.map(s => scaleStep(s, b)) }))
    if (b.runs === 2 && list.length >= 3) list = [list[0], list[2]]   // younger: 2 runs a week (the sprint day + the third run)
    else if (b.runs === 3 && list.length > 3) list = list.slice(0, 3)   // 14-16: no 4th run
    return list
  })
  return { ...p, band, sched }   // sched[week][run]
}
export const bandOk = (p, band) => !p.minBand || AGE_BANDS.findIndex(b => b[0] === band) >= AGE_BANDS.findIndex(b => b[0] === p.minBand)

// ── words for a session ───────────────────────────────────────────────────────────────────────
const sec = v => v >= 60 && v % 60 === 0 ? `${v / 60} min` : v > 60 ? `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` : `${v} sec`
const mins = v => `${v % 1 ? v.toString().replace('.5', '½') : v} min`
export function stepText(s) {
  switch (s.k) {
    case 'S': return `${s.n} × ${s.d}m sprint${s.every ? ` — go on every ${s.every} sec` : ` — ${s.rest}s rest`}`
    case 'I': return `${sec(s.on)} on / ${sec(s.off)} off × ${s.n}`
    case 'X': return `${s.parts.map(([a, b]) => `${a}s on–${b}s off`).join(', ')} × ${s.n}`
    case 'C': return `${s.n} × ${mins(s.m)} ${s.jog ? 'hard' : 'run'} (${mins(s.rest)} ${s.jog ? 'jog' : 'off'})`
    case 'H': return `Up a hill: ${mins(s.m)} hard, jog back × ${s.n}`
    case 'W': return `Walk ${sec(s.walk)}, run ${mins(s.run)} × ${s.n}`
    case 'T': return s.lo === s.hi ? `${s.lo} min steady` : `${s.lo}–${s.hi} min steady`
    case 'R': return `${s.n} × ${mins(s.m)} rounds at fight pace (${mins(s.rest)} rest)`
    default: return ''
  }
}
export const sessionText = r => r.steps.map(stepText).join(' · ') + (r.gap ? ` (${r.gap}s between sets)` : '') + (r.bike ? ' · on the bike' : '')

// ── the guided run: steps -> timed segments the player plays ──────────────────────────────────────
// segment: { kind: 'warm'|'go'|'rest'|'work'|'steady'|'tap', secs?, label, sub? }
export function segmentsFor(r, { warm = true } = {}) {
  const out = []
  const hasHard = r.steps.some(s => s.k !== 'T' && s.k !== 'W')
  if (warm) out.push({ kind: 'warm', secs: hasHard ? 600 : 300, label: 'Warm up', sub: hasHard ? 'Easy jog + drills -- be ready to go 100%' : 'Easy jog' })
  r.steps.forEach((s, si) => {
    if (si && r.gap) out.push({ kind: 'rest', secs: r.gap, label: 'Rest', sub: 'Next set coming up' })
    if (s.k === 'S') for (let i = 1; i <= s.n; i++) {
      if (s.every) { out.push({ kind: 'work', secs: s.every, label: `Sprint ${s.d}m`, sub: `${i} of ${s.n} -- walk back, next goes on the beep`, go: true }) }
      else { out.push({ kind: 'tap', label: `Sprint ${s.d}m`, sub: `${i} of ${s.n} -- tap when you finish`, go: true }); if (i < s.n) out.push({ kind: 'rest', secs: s.rest, label: 'Rest', sub: `Next: sprint ${i + 1} of ${s.n}` }) }
    }
    if (s.k === 'I') for (let i = 1; i <= s.n; i++) { out.push({ kind: 'work', secs: s.on, label: 'ON', sub: `${i} of ${s.n}`, go: true }); if (i < s.n || s.off) out.push({ kind: 'rest', secs: s.off, label: 'OFF', sub: i < s.n ? `Next: ${i + 1} of ${s.n}` : 'Last one done' }) }
    if (s.k === 'X') for (let i = 1; i <= s.n; i++) s.parts.forEach(([on, off], j) => { out.push({ kind: 'work', secs: on, label: 'ON', sub: `Set ${i} of ${s.n} · ${j + 1}/${s.parts.length}`, go: true }); out.push({ kind: 'rest', secs: off, label: 'OFF', sub: `Set ${i} of ${s.n}` }) })
    if (s.k === 'C') for (let i = 1; i <= s.n; i++) { out.push({ kind: 'work', secs: Math.round(s.m * 60), label: s.jog ? 'HARD' : 'RUN', sub: `${i} of ${s.n}`, go: true }); if (i < s.n) out.push({ kind: 'rest', secs: Math.round(s.rest * 60), label: s.jog ? 'JOG' : 'REST', sub: `Next: ${i + 1} of ${s.n}` }) }
    if (s.k === 'H') for (let i = 1; i <= s.n; i++) { out.push({ kind: 'work', secs: Math.round(s.m * 60), label: 'UP THE HILL', sub: `${i} of ${s.n}`, go: true }); out.push({ kind: 'tap', label: 'Jog back down', sub: 'Tap at the bottom' }) }
    if (s.k === 'W') for (let i = 1; i <= s.n; i++) { out.push({ kind: 'rest', secs: s.walk, label: 'WALK', sub: `${i} of ${s.n}` }); out.push({ kind: 'work', secs: Math.round(s.run * 60), label: 'RUN', sub: `${i} of ${s.n}`, go: true }) }
    if (s.k === 'T') out.push({ kind: 'steady', secs: s.lo * 60, max: s.hi * 60, label: 'STEADY', sub: s.lo === s.hi ? `${s.lo} min` : `${s.lo}–${s.hi} min -- stop any time after ${s.lo}`, go: true })
    if (s.k === 'R') for (let i = 1; i <= s.n; i++) { out.push({ kind: 'work', secs: Math.round(s.m * 60), label: `ROUND ${i}`, sub: 'Fight pace', go: true }); if (i < s.n) out.push({ kind: 'rest', secs: Math.round(s.rest * 60), label: 'REST', sub: `Round ${i + 1} next` }) }
  })
  return out
}

// ── which week the athlete is on ──────────────────────────────────────────────────────────────
const iso = d => d.toISOString().slice(0, 10)
export const mondayOf = d => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x) }
// a bout plan starts so its LAST week is the bout week
export function boutStart(plan, boutDate) { const m = new Date(mondayOf(boutDate) + 'T12:00:00'); m.setDate(m.getDate() - (plan.weeks - 1) * 7); return iso(m) }
export function weekOf(rp, today = iso(new Date())) {
  if (!rp?.start) return 1
  return Math.floor((new Date(mondayOf(today) + 'T12:00:00') - new Date(rp.start + 'T12:00:00')) / (7 * 864e5)) + 1
}
