// 📌 The club's own notice posters that say "DATE TBC": the real date is written into the box.
// Each is found by the number in its file name; spots are in the poster's own pixels.
const pad = n => String(n).padStart(2, '0')
const face = px => `italic 800 ${px}px "Saira Condensed", sans-serif`
function words(x, text, cx, cy, maxW, px, colour) {
  x.font = face(px); if ('letterSpacing' in x) x.letterSpacing = `${Math.round(px * 0.035)}px`
  while (x.measureText(text).width > maxW && px > 20) x.font = face(px -= 2)
  x.fillStyle = colour; x.textAlign = 'center'; x.textBaseline = 'alphabetic'
  const m = x.measureText(text)
  const y = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  x.strokeStyle = colour; x.lineWidth = px * 0.045; x.lineJoin = 'round'; x.strokeText(text, cx, y)      // as heavy as the poster's own lettering
  x.fillText(text, cx, y)
}
const POSTERS = {
  // P.K.A. Grading: red box, "21/11/26" as on the November poster
  1786698380588: { w: 1054, h: 1492, paint(x, img, d) {
    x.drawImage(img, 737, 920, 6, 97, 306, 920, 434, 97)               // the box's own red, stretched over the old words
    words(x, `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`, 521, 968, 400, 110, '#F4F2F0')
  } },
  // PKA Photoshoot: black box on a slight tilt, two lines
  1786698082535: { w: 1024, h: 1536, paint(x, img, d) {
    x.save(); x.translate(505, 922); x.rotate(-0.045)
    x.fillStyle = '#060606'; x.fillRect(-146, -112, 292, 216)
    words(x, d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }).toUpperCase(), 0, -52, 262, 108, '#EDEDED')
    words(x, d.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase(), 0, 52, 262, 108, '#C4090F')
    x.restore()
  } },
}
const find = url => Object.entries(POSTERS).find(([k]) => (url || '').includes(`/${k}-`))?.[1]
export const takesDate = url => !!find(url)
export async function datedPoster(url, date) {
  const p = find(url)
  const img = await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('it couldn’t be opened')); i.src = url + (url.includes('?') ? '&' : '?') + 'd=1' })
  if (img.naturalWidth !== p.w || img.naturalHeight !== p.h) throw new Error('the picture has changed size')
  try { await document.fonts.load(face(100)) } catch { /* the fallback font */ }
  const c = document.createElement('canvas'); c.width = p.w; c.height = p.h
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); p.paint(x, img, new Date(date + 'T12:00:00'))
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('it couldn’t be saved')), 'image/jpeg', 0.93))
}
