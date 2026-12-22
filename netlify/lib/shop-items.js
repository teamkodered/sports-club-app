// ➕ Adding items to krsportz.co.uk from the app (admins only; called through shop-stock.js).
// A new item goes on as a hidden DRAFT with every size already linked to its Cimac code, and only shows to customers
// once an admin presses Publish. Also finishes products that are on the shop with no price or sizes ("set up").
const COLOUR = 2, SIZE = 1          // the shop's own Colour and Size attributes
const TAG = '_kc_added'             // 'new' = made here (can be removed here) · 'setup' = was already on the shop
const bad = msg => Object.assign(new Error(msg), { status: 400 })
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const money = v => { const n = Number(v); if (!(n > 0 && n < 2000)) throw bad('Enter a price in pounds, e.g. 28.99.'); return n.toFixed(2) }
const tagOf = p => (p.meta_data || []).find(m => m.key === TAG)?.value || null

function checkSizes(rows, price) {
  if (!Array.isArray(rows) || !rows.length) throw bad('Pick at least one size from the Cimac list.')
  if (rows.length > 60) throw bad('That is more than 60 sizes. Split it into two items.')
  const out = rows.map(r => ({ code: text(r.code, 60), colour: text(r.colour, 40), size: text(r.size, 40), price: r.price ? money(r.price) : price }))
  if (out.some(r => r.colour) && out.some(r => !r.colour)) throw bad('Give every size a colour, or none of them.')
  if (out.some(r => r.size) && out.some(r => !r.size)) throw bad('Every line needs a size.')
  if (!out[0].size) out.forEach(r => { r.size = 'One size' })
  const seen = new Set(), codes = new Set()
  for (const r of out) {
    const k = `${r.colour}|${r.size}`.toLowerCase()
    if (seen.has(k)) throw bad(`${[r.colour, r.size].filter(Boolean).join(' ')} is on there twice.`)
    if (codes.has(r.code)) throw bad(`Cimac code ${r.code} is on there twice.`)
    seen.add(k); codes.add(r.code)
  }
  return out
}

module.exports = ({ d, auth, woo, pushStock }) => {
  const w = (path, method, body) => woo(auth, path, method ? { method, body: body ? JSON.stringify(body) : undefined } : {})
  const linksOf = id => d.db(`web_shop_links?product_id=eq.${id}&select=variation_id`)
  const ours = async id => {
    if (!/^\d+$/.test(String(id))) throw bad('Which item?')
    const p = await w(`products/${id}`)
    if (!tagOf(p)) throw bad('That item was not added from the app.')
    return p
  }

  return {
    async catalog() {
      const [cats, drafts, simple] = await Promise.all([
        w('products/categories?per_page=100&_fields=id,name'),
        w('products?status=draft&per_page=100&_fields=id,name,meta_data,images,categories'),
        w('products?status=publish&type=simple&per_page=100&_fields=id,name,price,images'),
      ])
      return {
        categories: cats.map(c => ({ id: c.id, name: c.name })),
        drafts: drafts.filter(tagOf).map(p => ({ id: p.id, name: p.name, kind: tagOf(p), image: p.images?.[0]?.src || null, category: p.categories?.[0]?.name || '' })),
        unfinished: simple.filter(p => !Number(p.price)).map(p => ({ id: p.id, name: p.name, image: p.images?.[0]?.src || null })),
      }
    },

    async create(b) {
      const price = money(b.price)
      const sizes = checkSizes(b.sizes, price)
      const existing = b.product_id ? String(b.product_id) : null
      const inList = `in.(${encodeURIComponent(sizes.map(s => `"${s.code.replace(/["\\]/g, '')}"`).join(','))})`
      const [known, used] = await Promise.all([d.db(`supplier_stock?select=code&code=${inList}`), d.db(`web_shop_links?select=supplier_code,product&supplier_code=${inList}`)])
      const have = new Set(known.map(r => r.code))
      const missing = sizes.find(s => !have.has(s.code))
      if (missing) throw bad(`${missing.code} isn't on Cimac's list.`)
      if (used.length) throw bad(`${used[0].supplier_code} is already on the website (${used[0].product}).`)

      const colours = [...new Set(sizes.map(s => s.colour).filter(Boolean))]
      const attributes = [
        ...(colours.length ? [{ id: COLOUR, visible: true, variation: true, options: colours }] : []),
        { id: SIZE, visible: true, variation: true, options: [...new Set(sizes.map(s => s.size))] },
      ]
      const body = { type: 'variable', status: 'draft', attributes, meta_data: [{ key: TAG, value: existing ? 'setup' : 'new' }] }
      let before = null
      if (existing) {
        if (!/^\d+$/.test(existing)) throw bad('Which item?')
        before = await w(`products/${existing}`)
        if (before.type !== 'simple' || Number(before.price)) throw bad('That item is already set up.')
      } else {
        body.name = text(b.name, 120)
        if (!body.name) throw bad('Give the item a name.')
        const desc = String(b.description || '').trim().slice(0, 4000)
        if (desc) body.description = desc.split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
        let cat = Number(b.category_id) || null
        if (!cat) {
          const name = text(b.new_category, 40)
          if (!name) throw bad('Pick a category.')
          const same = (await w('products/categories?per_page=100&_fields=id,name')).find(c => c.name.toLowerCase() === name.toLowerCase())
          cat = (same || await w('products/categories', 'POST', { name })).id
        }
        body.categories = [{ id: cat }]
      }

      const p = existing ? await w(`products/${existing}`, 'PUT', body) : await w('products', 'POST', body)
      try {
        const res = await w(`products/${p.id}/variations/batch`, 'POST', { create: sizes.map(s => ({
          sku: s.code, regular_price: s.price, manage_stock: true, stock_quantity: 0, backorders: 'no',
          attributes: [...(s.colour ? [{ id: COLOUR, option: s.colour }] : []), { id: SIZE, option: s.size }],
        })) })
        const made = res.create || []
        const failed = made.find(v => v.error || !v.id)
        if (failed || made.length !== sizes.length) throw new Error(failed?.error?.message || 'the website did not accept every size')
        const last = (await d.db('web_shop_links?select=sort&order=sort.desc&limit=1'))?.[0]?.sort || 0
        await d.db('web_shop_links', { method: 'POST', body: JSON.stringify(sizes.map((s, i) => ({
          variation_id: made[i].id, product_id: p.id, product: p.name, option: [s.colour, s.size].filter(Boolean).join(' · '), supplier_code: s.code, rule: 'cimac', sort: last + i + 1 }))) })
      } catch (e) {
        // never leave a half-made item behind
        if (existing) {
          const v = await w(`products/${p.id}/variations?per_page=100&_fields=id`).catch(() => [])
          if (v.length) await w(`products/${p.id}/variations/batch`, 'POST', { delete: v.map(x => x.id) }).catch(() => {})
          await w(`products/${p.id}`, 'PUT', { type: 'simple', status: before.status }).catch(() => {})
        } else await w(`products/${p.id}`, 'DELETE').catch(() => {})
        throw new Error(`Not added: ${e.message}`)
      }
      const stock = await pushStock(d, { productId: p.id })
      return { id: p.id, name: p.name, sizes: sizes.length, out: stock.out, failed: stock.failed }
    },

    // separate from create: the website fetches the picture itself, which can take a while
    async photo(b) {
      const p = await ours(b.product_id)
      const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
      if (!String(b.url || '').startsWith(`${url}/storage/v1/object/public/athlete-media/shop/`)) throw bad('That photo is not from the app.')
      await w(`products/${p.id}`, 'PUT', { images: [{ src: b.url, alt: p.name }] })
      return { ok: true }
    },

    async publish(b) {
      const p = await ours(b.product_id)
      if (p.status !== 'draft') throw bad('That item is already on the website.')
      if (!(await linksOf(p.id)).length) throw bad('That item has no sizes linked to Cimac.')
      const stock = await pushStock(d, { productId: p.id })   // today's stock before anyone can buy
      if (stock.failed.length) throw new Error(`Stock could not be set, so it was not published: ${stock.failed.join('; ')}`)
      const done = await w(`products/${p.id}`, 'PUT', { status: 'publish' })
      return { name: done.name, link: done.permalink, out: stock.out }
    },

    async remove(b) {
      const p = await ours(b.product_id)
      if (p.status !== 'draft' || tagOf(p) !== 'new') throw bad('Only hidden items made in the app can be removed here.')
      await w(`products/${p.id}`, 'DELETE')   // to the website's bin, not deleted for good
      await d.db(`web_shop_links?product_id=eq.${p.id}`, { method: 'DELETE' })
      return { name: p.name }
    },
  }
}
Object.assign(module.exports, { checkSizes })
