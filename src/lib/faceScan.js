// 🙈 "No faces found" check for Library photos (Dec 2026).
// Runs in the admin's browser. It only COUNTS faces in a preview of each photo -- the face
// recognition model is never loaded, so it can't tell who anyone is, and nothing biometric is
// stored (just a number). A photo with no faces found is only a SUGGESTION for
// "No one recognisable": an admin always looks at it and confirms.

let detectorPromise = null
async function detector() {
  if (!detectorPromise) detectorPromise = (async () => {
    const faceapi = await import('@vladmandic/face-api')
    try { await faceapi.tf.setBackend('webgl') } catch { /* falls back to the CPU */ }
    await faceapi.tf.ready()
    await faceapi.nets.ssdMobilenetv1.loadFromUri('/face-models')   // face DETECTION only
    return faceapi
  })()
  return detectorPromise
}

function loadImage(src) {
  return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = src })
}

// Low confidence on purpose: better to call a photo "has faces" by mistake than miss one.
export async function countFaces(dataUrl) {
  const faceapi = await detector()
  const im = await loadImage(dataUrl)
  const found = await faceapi.detectAllFaces(im, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.25, maxResults: 50 }))
  return found.length
}

// Scan the next batch of not-yet-scanned, not-yet-checked photos. Returns how many were scanned.
export async function scanBatch(supabase, dbx, size = 10) {
  const { data: rows, error } = await supabase.from('media_items').select('id, path')
    .eq('kind', 'photo').eq('status', 'unchecked').eq('missing', false).eq('is_duplicate', false).is('faces_checked_at', null)
    .order('taken_at', { ascending: false, nullsFirst: false }).limit(size)
  if (error) throw error
  if (!rows?.length) return 0
  let thumbs = {}
  try { thumbs = (await dbx('thumbs', { paths: rows.map(r => r.path), size: 'w640h480' })).thumbs || {} } catch { /* treated as unreadable below */ }
  const now = new Date().toISOString()
  for (const r of rows) {
    let n = -1                                   // -1 = couldn't read the preview (e.g. RAW / PSD files)
    if (thumbs[r.path]) { try { n = await countFaces(thumbs[r.path]) } catch { n = -1 } }
    await supabase.from('media_items').update({ face_count: n, faces_checked_at: now }).eq('id', r.id)
  }
  return rows.length
}
