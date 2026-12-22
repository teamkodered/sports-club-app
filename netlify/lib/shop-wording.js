// Shop wording: what admins type <-> the website's bullet points. A line starting with - is a bullet, anything else a paragraph.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', pound: '£' }
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : NAMED[e.toLowerCase()] ?? m)

function toHtml(text) {
  const out = []; let list = null, para = null
  const end = () => { if (list) out.push(`<ul>\n${list.map(l => `<li>${esc(l)}</li>`).join('\n')}\n</ul>`); if (para) out.push(`<p>${para.map(esc).join('<br>')}</p>`); list = para = null }
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim(), b = line.match(/^[-•*]\s*(.+)$/)
    if (!line) end()
    else if (b) { if (para) end(); (list ||= []).push(b[1]) }
    else { if (list) end(); (para ||= []).push(line) }
  }
  end()
  return out.join('\n')
}
// null = has links, pictures or layout that plain typing would lose, so it's left for WordPress
function toText(html) {
  const h = String(html || '')
  if ((h.match(/<\/?([a-z0-9]+)/gi) || []).some(t => !/^<\/?(ul|li|p|br)$/i.test(t)) || /\[\w+[^\]]*\]/.test(h)) return null
  return decode(h.replace(/\s*\n\s*/g, ' ').replace(/<li[^>]*>/gi, '\n- ').replace(/<br[^>]*>/gi, '\n').replace(/<\/?(p|ul)[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, ''))
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
module.exports = { toHtml, toText }
