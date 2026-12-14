// 🎭 Shows: shared bits for the sign-up (apps) and the admin page (CRM)
import { ALL_GRADES } from './mediaConstants.js'

export const SHOW_QUESTIONS = [
  ['bout', 'Competitive bout', 'Active squad only'],
  ['pads', 'Pad work demonstration', 'Everyone'],
  ['leader', 'Leader on the night', 'Leaders only'],
  ['photographer', 'Photographer slot', 'Everyone'],
  ['sponsor', 'Sponsorship', 'Everyone'],
  ['raffle', 'Raffle prize', 'Everyone'],
]
export const SPONSOR_OPTS = [['business', 'I have / know a business that would'], ['interested', "Not a business, but I'm interested"], ['no', 'No']]
export const RAFFLE_OPTS = [['business', 'I have / know a business that would'], ['donate', "Not a business, but I'd like to donate"], ['no', 'No']]

// who each question is for
export const isSquad = s => !!(s?.is_kr || s?.in_comp)
export const isLeader = s => !!s?.is_leader
export const asks = (ev, key, s) => !!ev?.questions?.[key] && (key === 'bout' ? isSquad(s) : key === 'leader' ? isLeader(s) : true)

export const ageOn = (dob, on = new Date()) => {
  if (!dob) return null
  const b = new Date(dob + 'T12:00:00'), n = new Date(on)
  let a = n.getFullYear() - b.getFullYear()
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--
  return a
}
export const gradeOf = s => s?.discipline === 'KRBA' ? (s.krba_level || 'Beginner') : (s?.pka_belt || 'Ungraded')
// grade order: PKA belts in belt order, then KRBA levels (alphabetical), unknown last
export const gradeRank = s => {
  const g = gradeOf(s)
  const i = ALL_GRADES.findIndex(x => x.toLowerCase() === String(g).toLowerCase())
  return s?.discipline === 'KRBA' ? 100 : i >= 0 ? i : 99
}
export const venueOf = s => /derby moor/i.test(s?.class_schedule || '') ? 'Derby Moore' : /moorway/i.test(s?.class_schedule || '') ? 'Moorways' : 'KR Centre'
export const trainsAt = s => [venueOf(s), [s?.class_schedule && !/derby moor|moorway/i.test(s.class_schedule) ? s.class_schedule : null, s?.class_time].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
export const money = n => '£' + (Math.round(Number(n || 0) * 100) / 100).toLocaleString('en-GB', { minimumFractionDigits: Number(n) % 1 ? 2 : 0 })
export const showDate = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''
export const isOpen = ev => ev?.status === 'open' && (!ev.closes_on || ev.closes_on >= new Date().toISOString().slice(0, 10))
