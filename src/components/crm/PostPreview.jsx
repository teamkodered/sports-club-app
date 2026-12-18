import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BRANDS } from '../../lib/postIdeas.js'
import { draw } from './PostGraphic.jsx'
import { dbx } from './MediaLibrary.jsx'
import { supabase } from '../../lib/supabase.js'

// 👁 How a post will look in the feed: the picture (the chosen Library photo/video if it has passed
// the consent check, otherwise the club-style graphic) with the caption under it, phone-sized.
// Nothing is posted from here.
const HANDLE = { KR: 'teamkodered', PKA: 'pka.kickboxing', KRBA: 'krba.boxing', F2F: 'fit2fight' }

export default function PostPreview({ post, onClose }) {
  const brand = BRANDS[post.brand] || BRANDS.KR
  const ref = useRef(null)
  const [media, setMedia] = useState(null)      // { thumb, kind } of the chosen, consent-checked Library file
  const [more, setMore] = useState(false)

  useEffect(() => {
    const id = (post.media_item_ids || [])[0]
    if (!id || post.use_graphic) return
    ;(async () => {
      const { data } = await supabase.from('media_items').select('path, kind, status, consent_ok').eq('id', id).limit(1)
      const it = data?.[0]
      if (!it || it.status !== 'checked' || !it.consent_ok) return          // never preview media that hasn't passed
      try { const r = await dbx('thumbs', { paths: [it.path], size: 'w640h480' }); setMedia({ thumb: r.thumbs?.[it.path], kind: it.kind }) } catch { /* graphic instead */ }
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
            {media?.kind === 'video' && <span style={{ position: 'absolute', top: 10, right: 10, fontSize: 18 }}>🎬</span>}
          </div>
          <div style={{ padding: '8px 12px 2px', fontSize: 22, display: 'flex', gap: 14 }}><span>♡</span><span>💬</span><span>➤</span><span style={{ marginLeft: 'auto' }}>🔖</span></div>
          <div style={{ padding: '4px 12px 14px', fontSize: 14, lineHeight: 1.4, whiteSpace: 'pre-wrap' }}>
            <b>{HANDLE[post.brand] || HANDLE.KR}</b> {short ? caption.slice(0, 140).trimEnd() + '… ' : caption}
            {short && <span style={{ color: '#a8a8a8', cursor: 'pointer' }} onClick={() => setMore(true)}>more</span>}
          </div>
        </div>
        <div style={{ color: '#bbb', fontSize: 12, marginTop: 8, lineHeight: 1.4 }}>
          {media?.thumb ? 'Picture: the chosen Library file (passed the consent check).' : 'Picture: the club-style graphic — choose a photo or video in the post’s Look to use one instead.'}
          {' '}Only people with media consent are ever in photos or videos; anyone else is named as first name + initial only.
        </div>
      </div>
    </div>, document.body)
}
