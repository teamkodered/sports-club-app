// 🥋 belt colours (PKA) for showing a grade in its own colour; KRBA levels / unknown -> null
import { ALL_GRADES } from './mediaConstants.js'
const COLOURS = [['black', '#0B0B0B'], ['brown', '#A0682E'], ['purple', '#9B5CF6'], ['blue', '#3B8BEB'], ['green', '#22A660'], ['orange', '#F28C28'], ['yellow', '#F5C518'], ['red', '#E5343D'], ['white', '#E8E8E8'], ['ungraded', '#BFC5CC']]
export const beltColour = b => { const n = String(b || '').toLowerCase(); return (COLOURS.find(([k]) => n.includes(k)) || [])[1] || null }
// text style in the belt's colour (black belt gets a light edge so it shows on a dark page)
export const beltStyle = b => { const c = beltColour(b); if (!c) return undefined; return c === '#0B0B0B' ? { color: c, textShadow: '0 0 1px #fff, 0 0 2px #fff' } : { color: c } }
export const beltRank = b => { const i = ALL_GRADES.findIndex(x => x.toLowerCase() === String(b || '').toLowerCase()); return i < 0 ? -1 : i }
