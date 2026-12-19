// Klass Champ's own neon line icons in place of stock emoji -- same style as the made section icons
// (gold muscle arm, blue boxer, red / green heads). <AppEmoji e="🚴" /> draws the made icon; any emoji
// without one yet is shown as it is, so nothing goes missing.
const GOLD = '#E6B800', RED = '#FF2A2A', GREEN = '#22B14C', BLUE = '#2F6BFF', PURPLE = '#C93BFF', SILVER = '#C0C4CC', CYAN = '#3DC8FF', ORANGE = '#FF8A1F'

// made PNG artwork (section icons) -- used where one already exists
const IMG = {
  '💪': '/logos/neon/physical.png',
  '🧠': '/logos/neon/mentality.png',
  '♟': '/logos/neon/tactical.png',
  '🥋': '/logos/neon/technical.png',
  '🤜': '/logos/neon/technical.png',
  '🎯': '/logos/neon/pdp.png',
}

// line drawings, 24 x 24, drawn with a round neon stroke
const SVG = {
  '🏃': [GOLD, '<circle cx="14.5" cy="4" r="2"/><path d="M13.5 7.5l-3 5 3.5 2.5-1.5 6"/><path d="M10.5 12.5L7 14"/><path d="M13.5 7.5l3.5 3 3 -.5"/><path d="M13.5 8.5L9 8l-2.5 3"/><path d="M11.5 16l-4 5"/>'],
  '🚶': [GOLD, '<circle cx="13" cy="4" r="2"/><path d="M12.5 7.5l-1.5 6 2.5 3 .5 5"/><path d="M11 13.5L8.5 21"/><path d="M12.5 8l3 3.5 2.5.5M12.5 8L9 10l-1 3"/>'],
  '🚴': [GOLD, '<circle cx="5.5" cy="17" r="3.8"/><circle cx="18.5" cy="17" r="3.8"/><path d="M5.5 17l4-7h6l3 7M9.5 10l3.5 7h-7.5M15.5 10l-1-3h-2"/><circle cx="15" cy="4" r="1.6"/>'],
  '🤸': [GOLD, '<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v7"/><path d="M12 9L5 6.5M12 9l7-2.5"/><path d="M12 14.5L6.5 21M12 14.5l5.5 6.5"/>'],
  '🦘': [GOLD, '<circle cx="10" cy="3.5" r="2"/><path d="M10 6.5v6M10 8.5L6.5 5.5M10 8.5l3.5-3M10 12.5l-3 2.5 1.5 2.5M10 12.5l3 2.5-1.5 2.5"/><path d="M3 21.5h14"/><path d="M20 20V8M17.5 10.5L20 8l2.5 2.5"/>'],
  '🏋': [GOLD, '<path d="M6 12h12"/><rect x="2.5" y="8" width="3.5" height="8" rx="1"/><rect x="18" y="8" width="3.5" height="8" rx="1"/><path d="M1 10.5v3M23 10.5v3"/>'],
  '✊': [GOLD, '<path d="M7 11V8.5a1.6 1.6 0 0 1 3.2 0V11M10.2 10V7.5a1.6 1.6 0 0 1 3.2 0V10M13.4 10V8a1.6 1.6 0 0 1 3.2 0v2.5"/><path d="M16.6 10.5a1.6 1.6 0 0 1 3.2 0V14c0 4-2.6 7-6.6 7h-1.4C8 21 5 18.5 5 14.5V12a2 2 0 0 1 4 0v1.5"/>'],
  '🥊': [RED, '<path d="M7 20v-3.5C4.5 15 4 12.5 4 10V8a5 5 0 0 1 5-5h4.5A5.5 5.5 0 0 1 19 8.5V13a4 4 0 0 1-3 3.9V20z"/><path d="M7 20h9M8.5 9.5c1.5-.5 3-.3 4 .8"/><path d="M4 11.5c1.8 0 3 1 3.5 2.5"/>'],
  '🔴': [RED, '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 8 5.5M20 9l.5-3.5M20 9l-3.4-.6"/><circle cx="12" cy="12" r="3"/>'],
  '❤': [RED, '<path d="M12 20.5S3 15 3 9a4.8 4.8 0 0 1 9-2.4A4.8 4.8 0 0 1 21 9c0 6-9 11.5-9 11.5z"/><path d="M6 12h3l1.5-2.5 2 5 1.5-2.5H18"/>'],
  '⏱': [SILVER, '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/>'],
  '📹': [SILVER, '<rect x="2.5" y="6.5" width="13" height="11" rx="2"/><path d="M15.5 10.5l6-3.5v10l-6-3.5"/><circle cx="7" cy="10.5" r="1.3"/>'],
  '📷': [SILVER, '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13.5" r="3.5"/>'],
  '🔗': [CYAN, '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'],
  '▶': [GREEN, '<path d="M7 4.5v15l12-7.5z"/>'],
  '⏹': [RED, '<rect x="5.5" y="5.5" width="13" height="13" rx="2"/>'],
  '📋': [ORANGE, '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M8.5 12h7M8.5 16h5"/>'],
  '📝': [GREEN, '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'],
  '📓': [GREEN, '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 3v18M11 8h5M11 12h5"/>'],
  '📖': [GREEN, '<path d="M2.5 5.5c3-1 6.5-1 9.5 1.5 3-2.5 6.5-2.5 9.5-1.5V19c-3-1-6.5-1-9.5 1.5C9 18 5.5 18 2.5 19z"/><path d="M12 7v13.5"/>'],
  '📚': [GREEN, '<rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8" y="6" width="4" height="14" rx="1"/><path d="M13.5 7.5l3.8-1 3.7 13.5-3.8 1z"/>'],
  '📅': [ORANGE, '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h2M11 14h2M14.5 14h2M7.5 17.5h2M11 17.5h2"/>'],
  '📊': [ORANGE, '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  '📈': [GREEN, '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'],
  '📏': [SILVER, '<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3.5M10 8v2.5M14 8v3.5M18 8v2.5"/>'],
  '💬': [GREEN, '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'],
  '💧': [CYAN, '<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z"/><path d="M9 15a3 3 0 0 0 3 3"/>'],
  '🍎': [RED, '<path d="M12 7.5c-2-1.5-7-1.5-7 4.5 0 4.5 3 9 5 9 1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-4.5 5-9 0-6-5-6-7-4.5z"/><path d="M12 7.5c0-2 1-3.5 3-4.5"/>'],
  '🌱': [GREEN, '<path d="M12 21v-9"/><path d="M12 12c0-4-3-6.5-7.5-6.5 0 4.5 3 6.5 7.5 6.5zM12 14.5c0-4 2.5-6.5 7.5-6.5 0 4.5-3 6.5-7.5 6.5z"/>'],
  '🌳': [GREEN, '<path d="M12 21v-6M12 15l-3-2.5M12 16.5l3-2"/><path d="M7.5 15.5a4.5 4.5 0 0 1-1-8.8 5.5 5.5 0 0 1 11 0 4.5 4.5 0 0 1-1 8.8z"/>'],
  '😴': [PURPLE, '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><path d="M14 3.5h4l-4 4h4"/>'],
  '🌙': [PURPLE, '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'],
  '☀': [GOLD, '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'],
  '🌅': [ORANGE, '<path d="M7 16a5 5 0 0 1 10 0M2.5 16h19M5 20h14M12 4v5M9 6.5l3-3 3 3"/>'],
  '🧘': [PURPLE, '<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v6M12 9.5l-4.5 3.5 2 .5M12 9.5l4.5 3.5-2 .5"/><path d="M4 18.5c3-2 5-2.5 8-2.5s5 .5 8 2.5M6 20.5h12"/>'],
  '🙏': [PURPLE, '<path d="M12 4v9M12 4c-1.5 0-2 1-2.5 3L8 13l-3 4 3 3 4-5M12 4c1.5 0 2 1 2.5 3l1.5 6 3 4-3 3-4-5"/>'],
  '🔥': [ORANGE, '<path d="M12 21.5c-4 0-6.5-2.7-6.5-6.5 0-4 3-6 4-10 2 1.5 3 3 3 5 1-1 1.5-2 1.5-3.5 2.5 2 4.5 5 4.5 8.5 0 3.8-2.5 6.5-6.5 6.5z"/><path d="M12 21.5c-1.7 0-3-1.2-3-3 0-2 1.5-3 3-5 1.5 2 3 3 3 5 0 1.8-1.3 3-3 3z"/>'],
  '⚡': [GOLD, '<path d="M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z"/>'],
  '⌚': [SILVER, '<rect x="6" y="6.5" width="12" height="11" rx="3"/><path d="M9 6.5L9.5 2.5h5L15 6.5M9 17.5l.5 4h5l.5-4M12 9.5V12l1.8 1.5"/>'],
  '📵': [RED, '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2M3.5 3.5l17 17"/>'],
  '📱': [SILVER, '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>'],
  '🖼': [SILVER, '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/>'],
  '🎨': [PURPLE, '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.3.3-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/>'],
  '🧊': [CYAN, '<path d="M12 2.5l8.5 4.5v10L12 21.5 3.5 17V7z"/><path d="M3.5 7L12 11.5 20.5 7M12 11.5v10"/>'],
  '🤝': [GREEN, '<path d="M3 11l4-4 4 2 3-2 4 1 3 3"/><path d="M3 11l5 5c1 1 2.5 1 3.5 0l5.5-5"/><path d="M9 13l2 2M12 12l2 2"/>'],
  '👋': [GOLD, '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7.5"/><path d="M17 11.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.4-2.6L3.5 15a1.5 1.5 0 0 1 2.3-2L8 15"/>'],
  '👁': [CYAN, '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
  '🔁': [GREEN, '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3"/><path d="M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>'],
  '📶': [GREEN, '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>'],
  '🏆': [GOLD, '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5v4h-5z"/>'],
  '🏅': [GOLD, '<circle cx="12" cy="15" r="5"/><path d="M8.5 11L6 3h4l2 5 2-5h4l-2.5 8"/>'],
  '🏁': [SILVER, '<path d="M5 21V3.5"/><path d="M5 4h14v9H5"/><path d="M9.7 4v9M14.3 4v9M5 8.5h14"/>'],
  '🎮': [GREEN, '<path d="M7 9h10a4 4 0 0 1 4 4v2a3 3 0 0 1-5.2 2L14 15h-4l-1.8 2A3 3 0 0 1 3 15v-2a4 4 0 0 1 4-4z"/><path d="M8 12v3M6.5 13.5h3M15.5 13h.01M17.5 14.5h.01"/>'],
  '🎭': [PURPLE, '<path d="M3 4h10v6a5 5 0 0 1-10 0z"/><path d="M6 8h.01M10 8h.01M6 12c1 1 3 1 4 0"/><path d="M13 9h8v6a5 5 0 0 1-8.5 3.5"/><path d="M15.5 12h.01M18.5 12h.01M15.5 16.5c1-1 2-1 3 0"/>'],
  '🎬': [SILVER, '<rect x="3" y="9" width="18" height="12" rx="1.5"/><path d="M3 9l17-5 .8 3L3.8 12"/><path d="M8 7.5l2.5 2.5M13 6l2.5 2.5"/>'],
  '⚖': [SILVER, '<path d="M12 3v18M7 21h10M4 7h16"/><path d="M6.5 7l-3 7a3 3 0 0 0 6 0zM17.5 7l-3 7a3 3 0 0 0 6 0z"/>'],
  kettlebell: [GOLD, '<path d="M8.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5"/><path d="M7 21h10a2 2 0 0 0 2-2.3 7 7 0 1 0-14 0A2 2 0 0 0 7 21z"/><path d="M10 14.5h4"/>'],
  barbell: [GOLD, '<circle cx="12" cy="7.5" r="1.8"/><path d="M2.5 4.5h19M4.5 2.5v4M19.5 2.5v4M8 4.5l2 5.5h4l2-5.5M10 10l-1 5-2 6M14 10l1 5 2 6M9.5 15h5"/>'],
  '✅': [GREEN, '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7.5 12.5l3 3 6-7"/>'],
  '🧩': [PURPLE, '<path d="M4 8h3.5a2 2 0 1 1 4 0H15v3.5a2 2 0 1 1 0 4V19H4v-3.5a2 2 0 1 0 0-4z"/>'],
  '💡': [GOLD, '<path d="M9 17.5h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1v1.5h5V16c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'],
  '⭐': [GOLD, '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'],
}
const norm = e => String(e || '').replace(/[\uFE0F\uFE0E]/g, '').trim()

export const hasAppEmoji = e => { const k = norm(e); return !!(IMG[k] || SVG[k]) }

export default function AppEmoji({ e, size = '1.25em', color, style, title }) {
  const k = norm(e)
  if (typeof e !== 'string' || !k) return e ?? null
  const box = { display: 'inline-block', width: size, height: size, verticalAlign: '-0.25em', flexShrink: 0, ...style }
  if (IMG[k]) return <img src={IMG[k]} alt="" title={title} aria-hidden="true" style={{ ...box, objectFit: 'contain' }} />
  if (SVG[k]) {
    const [c, body] = SVG[k]
    return <svg viewBox="0 0 24 24" width={size} height={size} title={title} aria-hidden="true" fill="none" stroke={color || c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ ...box, filter: `drop-shadow(0 0 2px ${(color || c)}88)` }} dangerouslySetInnerHTML={{ __html: body }} />
  }
  return e   // no made icon yet -- keep the emoji
}

// a label that starts with an emoji ("📹 Time from video") -> made icon + the rest of the text
export function EmojiLabel({ text, size }) {
  const m = String(text || '').match(/^(\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*)\s*(.*)$/u)
  if (!m || !hasAppEmoji(m[1])) return text
  return <><AppEmoji e={m[1]} size={size} /> {m[2]}</>
}
