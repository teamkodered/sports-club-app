import { useState } from 'react'
import { createPortal } from 'react-dom'
import { PDP_GOLD } from './pdpLinks.jsx'

// 🔗 Link a PDP action to the questions that do it (Dec 2026): e.g. "Cardio" -> Running / Watt Bike.
// Logging any linked question ticks the PDP action done for the day -- that entry counts as the PDP
// entry, so nothing is typed twice. Saved on the PDP line's link as  ticks: [{ sec, label }].
// Athletes and coaches can both link; suggestions come from words in the action.

const SEC_META = {
  physical: ['Physical', '#E6B800'], technique: ['Technical', '#2F6BFF'], tactical: ['Tactical', '#FF2A2A'],
  mentality: ['Mentality', '#22B14C'], wellbeing: ['Foundation', '#C93BFF'], test: ['Tests', '#EF9F27'],
}

// words in the action -> questions that usually do it
const SUGGEST = [
  [/cardio|aerobic|endurance|engine|conditioning|stamina|fitness|gas tank|vo2/i, [['physical', 'Running'], ['physical', 'Watt Bike'], ['physical', 'Other session']]],
  [/muscular endurance|press.?up|push.?up|sit.?up|burpee|body ?weight|circuit/i, [['physical', 'Bodyweight']]],
  [/\brun|jog|sprint|road ?work/i, [['physical', 'Running']]],
  [/sprint|speed/i, [['physical', 'Running: Timed Sprints']]],
  [/interval|hiit/i, [['physical', 'Running: Interval'], ['physical', 'Watt Bike']]],
  [/bike|watt|cycl/i, [['physical', 'Watt Bike']]],
  [/strength|power|lift|weights|s ?& ?c|snc|gym|explosive/i, [['physical', 'SnC']]],
  [/flexib|stretch|mobility|splits|hamstring|hips|yoga/i, [['physical', 'Stretch flows']]],
  [/sleep|bed ?time|recover/i, [['wellbeing', 'Sleep']]],
  [/hydrat|water|drink/i, [['wellbeing', 'Hydration']]],
  [/nutrition|diet|eat|food|meal|weight cut|make weight/i, [['wellbeing', 'Nutrition']]],
  [/screen|phone/i, [['wellbeing', 'Screen free']]],
  [/journal|diary|reflect/i, [['wellbeing', 'Journal']]],
  [/outdoor|outside|fresh air|walk/i, [['wellbeing', 'Outdoors']]],
  [/jab|cross|hook|uppercut|punch|boxing|combination|combo|footwork|head movement|slip/i, [['technique', 'Boxing']]],
  [/kick|knee|kickbox|sweep/i, [['technique', 'Kickboxing']]],
  [/test|bleep|benchmark/i, [['test', '*']]],
]

export function suggestTicks(text, options) {
  const have = new Set(), out = []
  const add = (sec, label) => {
    const opt = options.find(o => o.sec === sec); if (!opt) return
    const labels = label === '*' ? opt.labels.slice(0, 2) : opt.labels.filter(l => l.toLowerCase() === label.toLowerCase())
    labels.forEach(l => { const k = `${sec}::${l}`; if (!have.has(k)) { have.add(k); out.push({ sec, label: l }) } })
  }
  SUGGEST.forEach(([re, list]) => { if (re.test(text || '')) list.forEach(([s, l]) => add(s, l)) })
  // a question whose name is in the action (e.g. "Visualisation before bed")
  const words = String(text || '').toLowerCase()
  options.forEach(o => o.labels.forEach(l => { const w = l.toLowerCase().replace(/^running: /, ''); if (w.length >= 4 && words.includes(w)) add(o.sec, l) }))
  return out.slice(0, 6)
}

export default function PdpTickLinker({ text, options, current = [], onSave, onClose }) {
  const [sel, setSel] = useState(current)
  const on = (sec, label) => sel.some(t => t.sec === sec && t.label === label)
  const flip = (sec, label) => setSel(v => on(sec, label) ? v.filter(t => !(t.sec === sec && t.label === label)) : [...v, { sec, label }])
  const sugg = suggestTicks(text, options).filter(t => !on(t.sec, t.label))
  const chip = (sec, label, active, onClick, key) => {
    const c = SEC_META[sec]?.[1] || PDP_GOLD
    return <button key={key || sec + label} type="button" onClick={onClick}
      style={{ padding: '7px 11px', borderRadius: 16, border: `1px solid ${c}`, background: active ? c : c + '18', color: active ? '#0A0A0A' : '#F2F2F2', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
      {active ? '✓ ' : ''}{label.replace(/^Running: /, 'Run: ')}</button>
  }
  return createPortal(
    <div role="dialog" aria-modal="true" onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 520, maxHeight: '86vh', overflowY: 'auto', background: '#14181C', border: `2px solid ${PDP_GOLD}`, borderBottom: 'none', borderRadius: '16px 16px 0 0', boxShadow: `0 0 24px ${PDP_GOLD}44`, padding: '16px 16px calc(16px + env(safe-area-inset-bottom, 0px))', color: '#F2F2F2' }}>
        <div style={{ fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 22, color: PDP_GOLD, lineHeight: 1.1 }}>🔗 Link “{text}”</div>
        <p style={{ fontSize: 13, color: '#BDBDBD', margin: '6px 0 12px', lineHeight: 1.4 }}>Pick the questions that do this. Logging any of them ticks it done for the day -- no need to enter it twice.</p>
        {sugg.length > 0 && <>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: PDP_GOLD, marginBottom: 6 }}>SUGGESTED · TAP TO ADD</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>{sugg.map(t => chip(t.sec, t.label, false, () => flip(t.sec, t.label), 's' + t.sec + t.label))}</div>
        </>}
        {options.map(o => (
          <div key={o.sec} style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: SEC_META[o.sec]?.[1], marginBottom: 6 }}>{(SEC_META[o.sec]?.[0] || o.sec).toUpperCase()}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{o.labels.map(l => chip(o.sec, l, on(o.sec, l), () => flip(o.sec, l)))}</div>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, position: 'sticky', bottom: 0, background: '#14181C', paddingTop: 8 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, height: 46, borderRadius: 8, border: '1px solid #3A4148', background: 'transparent', color: '#F2F2F2', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={() => onSave(sel)} style={{ flex: 2, height: 46, border: 'none', cursor: 'pointer', clipPath: 'polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%)', background: PDP_GOLD, color: '#0A0A0A', fontFamily: "'Saira Condensed', sans-serif", fontStyle: 'italic', fontWeight: 800, fontSize: 18 }}>
            {sel.length ? `Save · ${sel.length} linked` : 'Save (no links)'}
          </button>
        </div>
      </div>
    </div>, document.body)
}

// the linked questions shown on a PDP line
export function PdpTickChips({ ticks = [] }) {
  if (!ticks.length) return null
  return <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '-2px 0 8px' }}>
    <span style={{ fontSize: 11, color: '#9A9A9A' }}>🔗 Ticks when you log</span>
    {ticks.map(t => <span key={t.sec + t.label} style={{ fontSize: 11, fontWeight: 700, padding: '1px 7px', borderRadius: 10, border: `1px solid ${SEC_META[t.sec]?.[1] || PDP_GOLD}`, color: SEC_META[t.sec]?.[1] || PDP_GOLD }}>{t.label.replace(/^Running: /, 'Run: ')}</span>)}
  </div>
}
