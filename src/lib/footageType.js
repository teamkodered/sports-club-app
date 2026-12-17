// What kind of fight video a fight_footage row is (Dec 2026) -- drives the Bouts / Sparring /
// Training / Opponents split in athlete media. Stored as the first tag (e.g. tags = ['Sparring', 'July Sparring']).
export const FOOTAGE_TYPES = {
  bout: { label: 'Bout', icon: '🥊', section: 'Bouts' },
  sparring: { label: 'Sparring', icon: '🤜', section: 'Sparring' },
  training: { label: 'Training', icon: '🏋️', section: 'Training' },
  opponent: { label: 'Opponent', icon: '👤', section: 'Opponents' },
  other: { label: 'Other', icon: '🎬', section: 'Other' },
  study: { label: 'Study', icon: '📚', section: 'Study' },
}
const BY_LABEL = Object.fromEntries(Object.entries(FOOTAGE_TYPES).map(([k, t]) => [t.label.toLowerCase(), k]))

export function footageCategory(item) {
  for (const t of item?.tags || []) { const k = BY_LABEL[String(t).toLowerCase()]; if (k) return k }
  return 'bout'   // uploads without a type tag stay with the bouts, as before
}

// Work out the type of a Drive video from its folders and file name.
// segs = folders under the shared Drive folder, e.g. ['KRBA Media', 'Chantelle Reid', 'Chantelle Reid Sparring', 'Strandja 2026']
const COMP = /\b(final|finals|semi|quarter|prelim|prelims|r16|r32|round of|bout|bouts)\b/
const EVENT = /\b(games|cup|championships?|champs|strandja|open|nationals|worlds|europeans|commonwealth|olympics?|tournament|gb|eubc|wako)\b/
export function driveFootageType(segs, fileName = '') {
  if (/^study$/i.test(segs[1] || '')) return 'study'
  const folders = segs.slice(2).join(' / ').toLowerCase().replace(/_/g, ' ')
  const name = String(fileName).toLowerCase().replace(/\.[^.]+$/, '').replace(/_/g, ' ')
  const lastFolder = String(segs[segs.length - 1] || '').toLowerCase().replace(/_/g, ' ')
  if (/opponent/.test(folders)) return 'opponent'
  if (/\bcamp\b|spar/.test(name)) return 'sparring'                         // "… Round Robin Ireland Training Camp 2026"
  if (COMP.test(name)) return 'bout'                                       // "… 70kg Final Commonwealth Games 2026"
  if (/ - \d{2} \d{2} \d{4} \d{2} \d{2}/.test(name)) return 'sparring'     // sparring camera names: "A v B - 12 08 2026 10 46 0"
  if (/training/.test(name) && !/\bcamp\b/.test(name)) return 'training'
  if (segs.length > 3 && EVENT.test(lastFolder) && !/\bcamp\b|spar/.test(lastFolder)) return 'bout'   // a competition folder
  if (/spar/.test(folders)) return 'sparring'
  if (/\bcamp\b/.test(folders)) return 'sparring'
  if (/bout|fight/.test(folders)) return 'bout'
  if (/training|\btr\b/.test(folders)) return 'training'
  return 'other'
}
