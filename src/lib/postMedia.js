// What kind of media suits a calendar post, worked out from its brand and title.
// Used to ask the database (kc_media_suggest) for Library options.

import { athleteOf } from './athletes.js'

const has = (t, words) => words.some(w => new RegExp(`\\b${w}\\b`).test(t))

export const aboutFight = post => has(`${post.title || ''}`.toLowerCase(), ['bouts?', 'fights?', 'results?', 'podium', 'medals?', 'nationals', 'comps?'])
// PKA media that shows fighting: left out unless the post is about a fight
export const offTarget = (post, item) => post.brand === 'PKA' && !aboutFight(post) && ['fight', 'sparring'].includes(item?.category)

export function postMediaHints(post) {
  const t = `${post.title || ''} ${post.notes || ''}`.toLowerCase()
  const discipline = ['KR', 'KRBA', 'PKA', 'F2F'].includes(post.brand) ? post.brand : 'KR'
  if (post.format === 'reel') return { discipline, category: ['KR', 'KRBA'].includes(discipline) ? 'fight' : 'training', kind: 'video' }
  let category = 'training'
  if (has(t, ['grading', 'black belts?', 'belts?'])) category = 'grading'
  else if (has(t, ['free first class', 'starters', 'join', 'come and train', 'offer', 'book'])) category = 'promo'
  else if (has(t, ['throwback', 'bouts?', 'fights?', 'win', 'wins', 'worlds', 'british', 'europeans', 'results?', 'podium', 'medals?', 'champions?', 'comps?'])) category = 'fight'
  else if (has(t, ['christmas', 'new year', 'party', 'awards', 'open day', 'events?'])) category = 'event'
  // 🥋 PKA only gets fight media when the post is about a result or a bout; throwbacks use the club's own event photos
  if (discipline === 'PKA' && category === 'fight' && !aboutFight(post)) category = has(t, ['throwback']) ? 'event' : 'training'
  const kind = has(t, ['clips?', 'reels?', 'videos?', 'footage', 'montage', 'bouts?', 'combination', 'padwork', 'tips?']) ? 'video' : 'photo'
  return { discipline, category, kind }
}

export async function suggestMedia(supabase, post, exclude = []) {
  const who = athleteOf(post.brand)
  if (who) return athleteMedia(supabase, who, post, exclude, 3).then(l => l.map(x => x.id))
  const h = postMediaHints(post)
  const out = []
  // the database gives one per folder, so ask again until there are three
  for (let i = 0; i < 3 && out.length < 3; i++) {
    const { data, error } = await supabase.rpc('kc_media_suggest', {
      p_post: post.id, p_discipline: h.discipline, p_category: h.category, p_kind: h.kind,
      p_exclude: [...exclude, ...out], p_seed: Math.floor(Math.random() * 1e6), p_limit: 3 - out.length,
    })
    if (error) throw error
    if (!data?.length) break
    out.push(...data.map(r => (typeof r === 'string' ? r : r.kc_media_suggest)))
  }
  return [...new Set(out)]
}

// 🖼 Suggested Library photos/videos for an idea on 💡 Ideas, best first:
//   1. photos/videos already checked and tagged with the people in the idea (consent passed)
//   2. the right folder for the kind of post (Class champ belt winners, awards / EoY, gradings)
//   3. taken on the day (gradings), or the Class Champs groups from that month (winners first)
//   4. the right brand + type for content-plan ideas
// Never: binned files, anything marked 🚫 Not for socials, spare copies, missing files, or anything that failed the consent check.
const FOLDER_HINT = { champs: '%class champ%', awards: '%award%', grading: '%grading%', record: null, pb: null }
const base = supabase => supabase.from('media_items').select('id, path, kind, category, status, consent_ok, student_ids, taken_at')
  .eq('missing', false).eq('is_duplicate', false).eq('no_socials', false).or('bout_result.is.null,bout_result.neq.loss').neq('status', 'binned').or('status.neq.checked,consent_ok.eq.true')
  .not('path', 'ilike', '%zoom%')
const noFights = (q, post) => post.brand === 'PKA' && !aboutFight(post) ? q.or('category.is.null,category.not.in.(fight,sparring)') : q

// 🥊 Only pictures of that athlete: tagged ones first, then files with their name on (still to be checked before use)
async function athleteMedia(supabase, who, post, exclude = [], n = 8) {
  const q = who.find ? base(supabase).or(`student_ids.cs.{${who.id}},path.ilike.%${who.find}%,event_name.ilike.%${who.find}%`) : base(supabase).contains('student_ids', [who.id]).eq('status', 'checked').eq('consent_ok', true)
  const { data, error } = await q.limit(400)
  if (error) throw error
  const kind = postMediaHints(post).kind, score = r => (r.student_ids?.includes(who.id) ? 2 : 0) + (r.status === 'checked' ? 1 : 0) + (r.kind === kind ? 3 : 0) + Math.random() * 2
  return (data || []).filter(r => !exclude.includes(r.id)).map(r => [score(r), r]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1])
}

export async function suggestForIdea(supabase, idea, max = 8) {
  const who = athleteOf(idea.brand)
  if (who) return athleteMedia(supabase, who, idea, [], max).catch(() => [])
  const out = [], seen = new Set()
  const take = rows => (rows || []).forEach(r => { if (!seen.has(r.id) && out.length < max) { seen.add(r.id); out.push(r) } })
  const people = (idea.people || []).filter(p => !p.noConsent).map(p => p.id)
  try {
    if (people.length) {
      const { data } = await noFights(base(supabase), idea).eq('status', 'checked').eq('consent_ok', true).overlaps('student_ids', people)
        .order('taken_at', { ascending: false, nullsFirst: false }).limit(4)
      take(data)
    }
    // 🏅 Class Champs: the Library's own groups ("Class Champs 5 Jun 2025 - winners" / "- group"),
    // that month first, then the newest from other months; winner photos before whole-class ones
    if (idea.type === 'champs') {
      const month = idea.key?.split(':')[1]
      const champs = () => base(supabase).order('taken_at', { ascending: false, nullsFirst: false })
      const pick = async (like, inMonth, n) => {
        let q = champs().ilike('event_name', like)
        if (inMonth) { const [y, m] = month.split('-').map(Number); q = q.gte('taken_at', `${month}-01`).lt('taken_at', new Date(Date.UTC(y, m, 1)).toISOString()) }
        const { data } = await q.limit(n); take(data)
      }
      const known = /^\d{4}-\d{2}$/.test(month || '')
      if (known) { await pick('class champs%winners', true, 6); await pick('class champs%', true, 6) }
      if (out.length < 4) await pick('class champs%winners', false, 4)
      if (out.length < 6) await pick('class champs%group', false, 2)
    }
    const hint = idea.type === 'champs' ? null : FOLDER_HINT[idea.type] ?? (idea.type === 'awards' ? '%award%' : null)
    if (hint) {
      const { data } = await base(supabase).ilike('path', hint).order('taken_at', { ascending: false, nullsFirst: false }).limit(12)
      take((data || []).sort((a, b) => (b.status === 'checked') - (a.status === 'checked')).slice(0, 4))
      if (idea.type === 'awards') { const { data: eoy } = await base(supabase).ilike('path', '%eoy%').order('taken_at', { ascending: false, nullsFirst: false }).limit(3); take(eoy) }
    }
    if (idea.type === 'grading' && idea.date) {
      const d = new Date(idea.date + 'T12:00:00'), from = new Date(d - 2 * 864e5).toISOString(), to = new Date(+d + 3 * 864e5).toISOString()
      const { data } = await base(supabase).gte('taken_at', from).lt('taken_at', to).limit(6); take(data)
    }
    if (out.length < 3) {
      const h = postMediaHints(idea)
      let q = base(supabase).eq('discipline', h.discipline).eq('category', h.category)
      if (idea.type === 'plan') q = q.eq('kind', h.kind)
      const { data } = await q.order('taken_at', { ascending: false, nullsFirst: false }).limit(40)
      take((data || []).sort(() => Math.random() - 0.5).slice(0, 4))
    }
  } catch { /* suggestions are optional */ }
  return out
}

// 🎨 With a graphic uploaded: Library photos for the same kind of post, closest to it in colour and layout first
export async function similarFor(supabase, post, wanted, thumbsFor, { exclude = [], count = 2 } = {}) {
  const h = postMediaHints(post)
  const photos = async (category, n) => {
    const q = () => { let x = noFights(base(supabase), post).eq('discipline', h.discipline).eq('kind', 'photo'); return category ? x.eq('category', category) : x.not('category', 'is', null) }
    // a different slice of the Library each time, so pressing it again finds others
    const { count } = await supabase.from('media_items').select('id', { count: 'exact', head: true }).eq('discipline', h.discipline).eq('kind', 'photo')[category ? 'eq' : 'neq']('category', category || '')
    const from = Math.max(0, Math.floor(Math.random() * ((count || 0) * 0.7 - n)))
    let { data, error } = await q().order('id').range(from, from + n - 1)
    if (error || !data?.length) ({ data, error } = await q().order('id').limit(n))
    if (error) throw error
    return data || []
  }
  // the right kind of photo first, then others from the same club, so there's enough to compare
  const who = athleteOf(post.brand)
  let rows = who ? (await athleteMedia(supabase, who, post, exclude, 60)).filter(r => r.kind === 'photo') : await photos(h.category, 40)
  if (!who && rows.length < 40) rows = [...rows, ...(await photos(null, 60)).filter(r => !rows.some(x => x.id === r.id))]
  rows = rows.filter(r => !exclude.includes(r.id)).slice(0, 60)
  const { closestFirst } = await import('./similar.js')
  return (await closestFirst(rows, await thumbsFor(rows.map(r => r.path)), wanted)).slice(0, count)
}
