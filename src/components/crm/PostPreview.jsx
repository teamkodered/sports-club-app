import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BRANDS } from '../../lib/postIdeas.js'
import { ATHLETES } from '../../lib/athletes.js'
import { draw } from './PostGraphic.jsx'
import { dbx } from './MediaLibrary.jsx'
import { supabase } from '../../lib/supabase.js'

// 👁 How a post will look in the feed: the picture (the chosen Library photo/video if it has passed
// the consent check, otherwise the club-style graphic) with the caption under it, phone-sized.
// Nothing is posted from here.
const HANDLE = { KR: 'teamkodered', PKA: 'pka.kickboxing', KRBA: 'krba.boxing', F2F: 'fit2fight', ...Object.fromEntries(ATHLETES.map(a => [a.code, a.handle])) }

export default function PostPreview({ post, onClose }) {
  const brand = BRANDS[post.brand] || BRANDS.KR
  const ref = useRef(null)
  const [slides, setSlides] = useState([])     // [{ thumb, kind }] chosen, consent-checked Library files (a carousel when several)
  const [at, setAt] = useState(0)
  const [skipped, setSkipped] = useState(0)     // chosen but not passed the consent check -> not shown
  const media = slides[at] || null
  const [more, setMore] = useState(false)

  useEffect(() => {
    const ids = post.use_graphic ? [] : (post.media_item_ids || [])
    if (!ids.length) return
    ;(async () => {
      const { data } = await supabase.from('media_items').select('id, path, kind, status, consent_ok, no_socials').in('id', ids)
      const ok = ids.map(id => (data || []).find(r => r.id === id)).filter(it => it && it.status === 'checked' && it.consent_ok && !it.no_socials)   // never preview media that hasn't passed
      setSkipped(ids.length - ok.length)
      if (!ok.length) return
      try {
        const r = await dbx('thumbs', { paths: ok.map(it => it.path), size: 'w640h480' })
        setSlides(ok.map(it => ({ thumb: r.thumbs?.[it.path], kind: it.kind })).filter(x => x.thumb))
      } catch { /* graphic instead */ }
    })()
  }, [post.id])

  useEffect(() => {
    if (media?.thumb || !ref.current) return
    draw(ref.current, { size: 'square', brand: post.brand || 'KR', headline: post.headline || post.title, subline: post.subline || '', names: post.names || '', showNames: post.showNames ?? true })
  }, [media, post])

  const caption = post.caption || ''
  const short = caption.length > 140 && !more
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 1002, background: 'rgba(0,0,0,0.8)', overflowY: 'auto', padding: 12 }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div style={{ maxWidth: 400, margin: '20px auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff', marginBottom: 8, fontSize: 13 }}>
          <span>👁 Preview — how it will look in the feed</span>
          <button className="btn btn-sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ background: '#000', color: '#f5f5f5', borderRadius: 14, overflow: 'hidden', border: '1px solid #262626', fontFamily: '-apple-system, Segoe UI, Roboto, sans-serif' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px' }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#111', border: `2px solid ${brand.colour}`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <img src={brand.logo} alt="" style={{ width: 24, height: 24, objectFit: 'contain' }} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{HANDLE[post.brand] || HANDLE.KR}</div>
            <div style={{ marginLeft: 'auto', fontSize: 18 }}>⋯</div>
          </div>
          <div style={{ position: 'relative', aspectRatio: '1 / 1', background: '#111' }}>
            {media?.thumb ? <img src={media.thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              : <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block' }} />}
            {media?.kind === 'video' && <span style={{ position: 'absolute', top: 10, left: 10, fontSize: 18 }}>🎬</span>}
            {slides.length > 1 && <>
              <span style={{ position: 'absolute', top: 10, right: 10, fontSize: 12, background: 'rgba(0,0,0,0.6)', borderRadius: 12, padding: '2px 8px' }}>{at + 1}/{slides.length}</span>
              {at > 0 && <button onClick={() => setAt(at - 1)} style={{ position: 'absolute', left: 6, top: '50%', transform: 'translateY(-50%)', width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.85)', fontSize: 16, cursor: 'pointer' }}>‹</button>}
              {at < slides.length - 1 && <button onClick={() => setAt(at + 1)} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.85)', fontSize: 16, cursor: 'pointer' }}>›</button>}
            </>}
          </div>
          {slides.length > 1 && <div style={{ display: 'flex', justifyContent: 'center', gap: 4, paddingTop: 8 }}>{slides.map((_, n) => <span key={n} onClick={() => setAt(n)} style={{ width: 6, height: 6, borderRadius: '50%', cursor: 'pointer', background: n === at ? '#0095f6' : '#555' }} />)}</div>}
          <div style={{ padding: '8px 12px 2px', fontSize: 22, display: 'flex', gap: 14 }}><span>♡</span><span>💬</span><span>➤</span><span style={{ marginLeft: 'auto' }}>🔖</span></div>
          <div style={{ padding: '4px 12px 14px', fontSize: 14, lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>
            <b>{HANDLE[post.brand] || HANDLE.KR}</b> {short ? caption.slice(0, 140).trimEnd() + '… ' : caption}
            {short && <span style={{ color: '#a8a8a8', cursor: 'pointer' }} onClick={() => setMore(true)}>more</span>}
          </div>
        </div>
        <div style={{ color: '#bbb', fontSize: 12, marginTop: 8, lineHeight: 1.4 }}>
          {slides.length ? `Pictures: ${slides.length} chosen Library file${slides.length === 1 ? '' : 's'} (passed the consent check).` : 'Picture: the club-style graphic — choose photos or videos to use instead.'}
          {skipped > 0 && ` ${skipped} chosen picture${skipped === 1 ? ' isn’t' : 's aren’t'} shown — consent not checked or not passed yet.`}
          {' '}Only people with media consent are ever in photos or videos; anyone else is named as first name + initial only.
        </div>
      </div>
    </div>, document.body)
}
