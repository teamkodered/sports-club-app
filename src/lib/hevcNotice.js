// 🎞 Videos filmed in HEVC (H.265) play as sound with a black picture in browsers that can't decode
// it (Edge / Chrome on many Windows PCs, older phones). Instead of that glitch, show a message on top
// of the video with what to do. Installed once for the whole app: it watches every <video>.
const MS_STORE = 'https://apps.microsoft.com/detail/9nmzlz57r3t7'

function show(v) {
  if (!v || v.dataset.hevcNotice) return
  v.dataset.hevcNotice = '1'
  const host = v.parentElement
  if (!host) return
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const src = v.currentSrc || v.src
  const box = document.createElement('div')
  box.setAttribute('role', 'alert')
  box.style.cssText = 'position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:12px;overflow:auto;min-height:180px;background:rgba(0,0,0,0.88);color:#fff;font-size:14px;line-height:1.45;text-align:left;border-radius:inherit'
  box.innerHTML = `
    <div style="max-width:420px">
      <div style="font-weight:700;font-size:15px;margin-bottom:6px">🎞 This video can’t be shown on this device</div>
      <div style="margin-bottom:8px;color:#ddd">It was filmed in HEVC (H.265), which this browser can’t play. You can:</div>
      <div>📱 Watch it on your phone (iPhone, or a recent Android)</div>
      ${src && !src.startsWith('blob:') ? `<div>⬇ <a href="${src}" target="_blank" rel="noopener" style="color:#7cc4ff">Download it</a> and play it on this computer</div>` : ''}
      <div>💻 On a Windows PC: install <a href="${MS_STORE}" target="_blank" rel="noopener" style="color:#7cc4ff">HEVC Video Extensions</a> (Microsoft Store), then reload</div>
      <button type="button" style="margin-top:10px;padding:4px 12px;border-radius:8px;border:1px solid #888;background:transparent;color:#fff;cursor:pointer">Close</button>
    </div>`
  box.querySelector('button').onclick = e => { e.stopPropagation(); box.remove() }
  try { v.pause() } catch { /* ignore */ }
  host.appendChild(box)
}

export function installHevcNotice() {
  if (typeof document === 'undefined' || window.__hevcNotice) return
  window.__hevcNotice = true
  // playing with sound but no picture = the browser couldn't decode the video track
  document.addEventListener('playing', e => {
    const v = e.target
    if (!(v instanceof HTMLVideoElement) || v.srcObject) return
    setTimeout(() => { if (!v.paused && v.readyState >= 2 && v.videoWidth === 0) show(v) }, 900)
  }, true)
}
