import { useState } from 'react'
import MediaViewer from '../shared/MediaViewer.jsx'

// A picture you can open full screen: tap it, start to pinch it, or press Open. Then pinch to zoom.
export default function ZoomPhoto({ src, name = '', maxHeight = '60vh' }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <img src={src} alt={name} onClick={() => setOpen(true)} onTouchStart={e => { if (e.touches.length === 2) setOpen(true) }}
        style={{ width: '100%', maxHeight, objectFit: 'contain', borderRadius: 8, background: '#000', display: 'block', cursor: 'zoom-in', touchAction: 'pan-y' }} />
      <button type="button" className="btn btn-sm" onClick={() => setOpen(true)} style={{ position: 'absolute', right: 8, bottom: 8, background: 'rgba(0,0,0,0.7)', color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}>⤢ Open</button>
      {open && <MediaViewer z={1300} items={[{ url: src, type: 'image/jpeg', name }]} onClose={() => setOpen(false)} />}
    </div>
  )
}
