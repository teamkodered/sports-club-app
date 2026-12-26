// 🎨 How alike two pictures are in colour and layout. It compares colours, not what's in the picture.
const N = 24
function load(src) {
  return new Promise((ok, no) => {
    const i = new Image()
    if (!src.startsWith('data:')) { i.crossOrigin = 'anonymous'; src += (src.includes('?') ? '&' : '?') + 'c=1' }
    i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src
  })
}
async function signature(src) {
  const img = await load(src), c = document.createElement('canvas'); c.width = c.height = N
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N)
  const d = x.getImageData(0, 0, N, N).data
  const hues = new Array(15).fill(0), light = new Array(16).fill(0)
  for (let k = 0; k < N * N; k++) {
    const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), df = hi - lo
    if (df < 40 || hi < 40) hues[12 + (hi < 85 ? 0 : hi < 175 ? 1 : 2)]++                       // black, grey, white
    else {
      const h = hi === r ? ((g - b) / df + 6) % 6 : hi === g ? (b - r) / df + 2 : (r - g) / df + 4
      hues[Math.floor(h * 2) % 12]++
    }
    light[Math.floor(Math.floor(k / N) / 6) * 4 + Math.floor((k % N) / 6)] += (r + g + b) / 765 / 36
  }
  return { hues: hues.map(v => v / (N * N)), light }
}
const gap = (a, b) => a.hues.reduce((s, v, i) => s + Math.abs(v - b.hues[i]), 0) + a.light.reduce((s, v, i) => s + Math.abs(v - b.light[i]), 0) / 8

// rows: [{path}], thumbs: path -> picture, wanted: the uploaded graphics. Closest first; ones without a preview last.
export async function closestFirst(rows, thumbs, wanted) {
  const goal = (await Promise.all(wanted.map(s => signature(s).catch(() => null)))).filter(Boolean)
  if (!goal.length) return rows
  const scored = await Promise.all(rows.map(async r => {
    if (!thumbs[r.path]) return [9, r]
    try { const s = await signature(thumbs[r.path]); return [Math.min(...goal.map(g => gap(g, s))), r] } catch { return [9, r] }
  }))
  return scored.sort((a, b) => a[0] - b[0]).map(x => x[1])
}
