// What kind of media suits a calendar post, worked out from its brand and title.
// Used to ask the database (kc_media_suggest) for Library options.

const has = (t, words) => words.some(w => new RegExp(`\\b${w}\\b`).test(t))

export function postMediaHints(post) {
  const t = `${post.title || ''} ${post.notes || ''}`.toLowerCase()
  const discipline = ['KR', 'KRBA', 'PKA', 'F2F'].includes(post.brand) ? post.brand : 'KR'
  let category = 'training'
  if (has(t, ['grading', 'black belts?', 'belts?'])) category = 'grading'
  else if (has(t, ['free first class', 'starters', 'join', 'come and train', 'offer', 'book'])) category = 'promo'
  else if (has(t, ['throwback', 'bouts?', 'fights?', 'win', 'wins', 'worlds', 'british', 'europeans', 'results?', 'podium', 'medals?', 'champions?', 'comps?'])) category = 'fight'
  else if (has(t, ['christmas', 'new year', 'party', 'awards', 'open day', 'events?'])) category = 'event'
  const kind = has(t, ['clips?', 'reels?', 'videos?', 'footage', 'montage', 'bouts?', 'combination', 'padwork', 'tips?']) ? 'video' : 'photo'
  return { discipline, category, kind }
}

export async function suggestMedia(supabase, post, exclude = []) {
  const h = postMediaHints(post)
  const { data, error } = await supabase.rpc('kc_media_suggest', {
    p_post: post.id, p_discipline: h.discipline, p_category: h.category, p_kind: h.kind,
    p_exclude: exclude, p_seed: Math.floor(Math.random() * 1e6), p_limit: 2,
  })
  if (error) throw error
  return (data || []).map(r => (typeof r === 'string' ? r : r.kc_media_suggest))
}
