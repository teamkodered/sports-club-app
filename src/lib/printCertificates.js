import { supabase } from './supabase.js'

// 🏅 Grading certificates, printed straight onto the pre-printed PKA certificate (A5 landscape, 210 × 148 mm),
// one per page, in one go. Positions are millimetres from the top-left corner of the sheet, taken from the
// Grading_Certificate.docx template; adjustable in CRM -> Grading list -> ⚙️ Certificate layout (settings
// 'cert_layout'), plus a nudge for the whole page if the printer feeds a little off.
export const DEFAULT_CERT_LAYOUT = {
  font: 'Dancing Script', size: 18,          // pt (template: Dancing Script 18)
  name: { x: 105, y: 77 },                   // centred on x
  belt: { x: 105, y: 99 },                   // centred on x
  day: { x: 67, y: 110 },                    // centred on x ("21st")
  monthYear: { x: 136, y: 110 },             // left edge ("November 2026")
  nudgeX: 0, nudgeY: 0,                      // move everything (mm, + = right / down)
}
export async function loadCertLayout() {
  try { const { data } = await supabase.from('settings').select('value').eq('key', 'cert_layout').maybeSingle(); return { ...DEFAULT_CERT_LAYOUT, ...(data?.value || {}) } }
  catch { return DEFAULT_CERT_LAYOUT }
}
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th')
const esc = v => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))

// certs: [{ name, belt, date: 'YYYY-MM-DD' }]; test = guide lines + boxes on plain paper to check the positions
export function printCertificates(certs, layout = DEFAULT_CERT_LAYOUT, { test = false } = {}) {
  const L = { ...DEFAULT_CERT_LAYOUT, ...layout }
  const px = v => `${v}mm`
  const at = (p, centred) => `left:${px(p.x + L.nudgeX)};top:${px(p.y + L.nudgeY)};transform:translate(${centred ? '-50%' : '0'}, -80%);`
  const page = c => {
    const d = c.date ? new Date(c.date + 'T12:00:00') : new Date()
    const guides = test ? `
      <div class="g" style="left:0;top:0;width:210mm;height:148mm;border:0.3mm dashed #999"></div>
      ${[['name', true], ['belt', true], ['day', true], ['monthYear', false]].map(([k, cen]) => `
        <div class="g" style="left:${px(L[k].x + L.nudgeX)};top:0;height:148mm;border-left:0.2mm dotted #e33"></div>
        <div class="g" style="left:0;top:${px(L[k].y + L.nudgeY)};width:210mm;border-top:0.2mm dotted #e33"></div>
        <div class="lbl" style="left:${px(L[k].x + L.nudgeX + 1)};top:${px(L[k].y + L.nudgeY + 1)}">${k} ${L[k].x},${L[k].y} mm${cen ? ' (centre)' : ' (left edge)'}</div>`).join('')}
      ${Array.from({ length: 22 }, (_, i) => `<div class="tick" style="left:${i * 10}mm;top:0">${i * 10}</div>`).join('')}
      ${Array.from({ length: 15 }, (_, i) => `<div class="tick" style="left:0;top:${i * 10}mm">${i * 10}</div>`).join('')}` : ''
    return `<section class="sheet">${guides}
      <div class="t" style="${at(L.name, true)}">${esc(c.name)}</div>
      <div class="t" style="${at(L.belt, true)}">${esc(c.belt)}</div>
      <div class="t" style="${at(L.day, true)}">${ord(d.getDate())}</div>
      <div class="t" style="${at(L.monthYear, false)}">${d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
    </section>`
  }
  const w = window.open('', '_blank')
  if (!w) { alert('Please allow pop-ups to print.'); return }
  w.document.write(`<!doctype html><html><head><title>${test ? 'Certificate test print' : `Certificates (${certs.length})`}</title>
    <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;600&display=swap" rel="stylesheet">
    <style>
      @page { size: 210mm 148mm; margin: 0; }
      html, body { margin: 0; padding: 0; }
      .sheet { position: relative; width: 210mm; height: 148mm; overflow: hidden; page-break-after: always; break-after: page; }
      .sheet:last-child { page-break-after: auto; break-after: auto; }
      .t { position: absolute; white-space: nowrap; font-family: '${L.font}', 'Dancing Script', cursive; font-size: ${L.size}pt; color: #000; }
      .g { position: absolute; }
      .lbl { position: absolute; font: 7pt Arial, sans-serif; color: #e33; }
      .tick { position: absolute; font: 6pt Arial, sans-serif; color: #888; padding: 0.5mm; }
      @media screen { body { background: #ccc; } .sheet { background: #fff; margin: 8mm auto; box-shadow: 0 2px 8px rgba(0,0,0,0.3); } }
    </style></head><body>${certs.map(page).join('')}</body></html>`)
  w.document.close()
  // wait for the handwriting font before printing, or the first page prints in the fallback font
  const go = () => { try { w.focus(); w.print() } catch { /* */ } }
  if (w.document.fonts?.ready) w.document.fonts.ready.then(() => setTimeout(go, 300)); else setTimeout(go, 1200)
}
