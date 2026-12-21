import { useState } from 'react'

// 🙏 Self gratitude cues & tips (Dec 2026): small everyday triggers that remind the athlete to pause and
// appreciate their own effort, body and resilience. A cue of the day (from their chosen cues, else all),
// up to 3 'My cues', a focus (changes the entry prompt), and a quick-reference tips list.
export const GRATITUDE_CUES = [
  { type: 'Routine', name: 'Morning alarm', tip: 'Before checking messages, take ten seconds to thank yourself for getting up and facing the day. Rename your alarm to a positive prompt.' },
  { type: 'Routine', name: 'Mirror moment', tip: 'Brushing your teeth or washing your face: look in the mirror and name one quality, skill or past hurdle you handled well.' },
  { type: 'Routine', name: 'Mealtime pause', tip: 'Before the first bite, appreciate the energy your body uses to keep you going -- or thank yourself for making the meal.' },
  { type: 'Routine', name: 'Bedtime', tip: 'As your head hits the pillow, recall one choice you made today that your future self will appreciate.' },
  { type: 'Object', name: 'Pocket object', tip: 'Keep a stone, coin or ring in your pocket. Every time you touch it, name one thing your body or mind let you do today.' },
  { type: 'Object', name: 'Doorways', tip: 'Turning a door handle or stepping through a doorway = drop your shoulders and acknowledge your effort so far.' },
  { type: 'Object', name: 'Lock screen', tip: 'Set a short self-gratitude phrase or a photo of a proud moment as your wallpaper -- you see it every unlock.' },
  { type: 'Sound', name: 'Kettle / beep', tip: 'A kettle boiling, microwave beep or notification tone = one deep breath and a silent thanks for your patience.' },
  { type: 'Mindset', name: 'Self-critical thought', tip: 'Caught yourself thinking "I messed that up" or "I\'m behind"? Straight away pair it with one thing you did right or learned.' },
  { type: 'Mindset', name: 'Frustration', tip: 'When traffic, delays or tech test your patience, pause and name one strength helping you cope -- adaptability, humour.' },
  { type: 'Mindset', name: 'Tired muscles', tip: 'When your muscles feel tired after training, appreciate what your body carried you through instead of the exhaustion.' },
]
export const GRATITUDE_FOCUS = {
  'Body': 'What did my body let me do today? What felt strong in training? How did I look after it?',
  'Confidence': 'A skill I showed today… something I handled well… a past hurdle I got over…',
  'Beat self-criticism': 'A thought I caught and turned round… one thing I did right… what I learned from a mistake…',
}
const TIPS = [
  ['Routine', 'Brushing teeth or washing hands', 'Name one personal strength or recent effort in the mirror.'],
  ['Object', 'Touching a key, ring or pocket stone', 'Acknowledge one thing your body or mind handled well today.'],
  ['Sound', 'Kettle boiling or phone alert', 'Take one breath and appreciate your patience in the moment.'],
  ['Mindset', 'Noticing a self-critical thought', 'Follow the critique with one specific thing you appreciate about yourself.'],
]
const G = '#22B14C'
const chip = on => ({ display: 'inline-block', margin: '0 6px 6px 0', padding: '7px 11px', borderRadius: 14, border: `1px solid ${on ? G : '#3A4148'}`, background: on ? G + '1A' : 'transparent', color: on ? G : '#C8C8C8', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' })
const box = { border: '1px solid #2A3138', borderRadius: 10, padding: '10px 12px', marginBottom: 10, background: '#14181C' }
const lab = { fontSize: 11, letterSpacing: 1, color: '#9A9A9A', textTransform: 'uppercase', marginBottom: 6 }

export default function SelfGratitudeCues({ cues = [], setCues, focus, setFocus }) {
  const pool = cues.length ? GRATITUDE_CUES.filter(c => cues.includes(c.name)) : GRATITUDE_CUES
  const day = Math.floor(Date.now() / 86400000)
  const [skip, setSkip] = useState(0)
  const cue = pool[(day + skip) % pool.length] || GRATITUDE_CUES[0]
  const [showTips, setShowTips] = useState(false)
  const toggle = n => setCues?.(cues.includes(n) ? cues.filter(x => x !== n) : cues.length < 3 ? [...cues, n] : cues)
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ ...box, borderColor: G }}>
        <div style={lab}>Today's cue · {cue.type}</div>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4, color: '#F2F2F2' }}>{cue.name}</div>
        <div style={{ color: '#C8C8C8', fontSize: 13, lineHeight: 1.45 }}>{cue.tip}</div>
        {pool.length > 1 && <button type="button" style={{ ...chip(false), margin: '8px 0 0' }} onClick={() => setSkip(s => s + 1)}>↻ Another cue</button>}
      </div>
      <div style={box}>
        <div style={lab}>My cues (pick up to 3){cues.length ? ` · ${cues.length}/3` : ''}</div>
        {GRATITUDE_CUES.map(c => (
          <button key={c.name} type="button" aria-pressed={cues.includes(c.name)} style={{ ...chip(cues.includes(c.name)), opacity: !cues.includes(c.name) && cues.length >= 3 ? 0.45 : 1 }} onClick={() => toggle(c.name)}>{c.name}</button>
        ))}
      </div>
      <div style={box}>
        <div style={lab}>My focus</div>
        {Object.keys(GRATITUDE_FOCUS).map(k => (
          <button key={k} type="button" aria-pressed={focus === k} style={chip(focus === k)} onClick={() => setFocus?.(focus === k ? '' : k)}>{k}</button>
        ))}
      </div>
      <div style={box}>
        <button type="button" onClick={() => setShowTips(v => !v)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', width: '100%', ...lab, marginBottom: showTips ? 6 : 0 }}>
          <span style={{ flex: 1 }}>💡 Tips · quick reference</span><span>{showTips ? '▲' : '▼'}</span>
        </button>
        {showTips && TIPS.map(([t, trig, act]) => (
          <div key={t} style={{ display: 'flex', gap: 8, fontSize: 13, padding: '6px 0', borderTop: '1px solid #2A3138', lineHeight: 1.4 }}>
            <b style={{ width: 66, flexShrink: 0, color: G }}>{t}</b>
            <span style={{ color: '#C8C8C8' }}><span style={{ color: '#F2F2F2' }}>{trig}</span> → {act}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
