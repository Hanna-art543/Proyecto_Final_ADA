/**
 * Servicio de recomendaciones (Combinación 1).
 *
 * Flujo:
 *   1. GOLOSO: Kruskal agrupa el catálogo en estilos y deja solo los estilos
 *      más cercanos al perfil del usuario.
 *   2. K-NN con MinHeap y coseno sobre ese subconjunto, para obtener un top-50.
 *   3. DIVIDE ET IMPERA: Merge Sort estable sobre el top-50 por afinidad.
 *
 * Las funciones puras no dependen de Supabase; recommendForUser lo carga solo
 * cuando se usa.
 */
import { FEATURES, toVector } from '../algorithms/cosineSimilarity.js'
import { knn } from '../algorithms/knn.js'
import { mergeSort } from '../algorithms/mergeSort.js'
import { prepareSong } from '../algorithms/songVector.js'

/**
 * Peso de una interacción del usuario con una canción.
 * Ratings 1 o 2 se descartan (null).
 * w = 0.5·liked + 0.4·(rating/5) + 0.1·min(play_count, 10)/10
 * Acepta `liked` (tests) o `is_favorite` (columna de Supabase).
 */
export function interactionWeight({
  rating = null,
  liked = false,
  is_favorite = false,
  play_count = 0,
} = {}) {
  if (rating === 1 || rating === 2) return null
  const likedPart = liked || is_favorite ? 1 : 0
  const ratingPart = rating == null ? 0 : rating / 5
  const plays = play_count == null || play_count < 0 ? 0 : play_count
  const playsPart = (plays < 10 ? plays : 10) / 10
  return 0.5 * likedPart + 0.4 * ratingPart + 0.1 * playsPart
}

/**
 * Peso de las preferencias declaradas según cuántas interacciones contaron.
 * 1 sin interacciones → 0.3 con 10 o más.
 */
export function computeBeta(n) {
  const m = n < 10 ? n : 10
  return 1 - (0.7 * m) / 10
}

/**
 * Construye el vector de perfil del usuario: u = beta·p + (1 - beta)·h
 */
export function buildUserProfile(preferences, interactions, getSong) {
  const p = toVector(preferences)
  const dims = FEATURES.length
  const h = new Array(dims).fill(0)
  let totalWeight = 0
  let n = 0

  const list = interactions || []
  for (let k = 0; k < list.length; k++) {
    const it = list[k]
    const w = interactionWeight(it)
    if (w == null || w === 0) continue
    const song = getSong(it.song_id)
    if (!song) continue
    const v = toVector(song)
    for (let i = 0; i < dims; i++) h[i] += w * v[i]
    totalWeight += w
    n++
  }

  // Arranque en frío: solo las preferencias declaradas
  if (totalWeight === 0) return p

  for (let i = 0; i < dims; i++) h[i] /= totalWeight
  const beta = computeBeta(n)
  const u = new Array(dims)
  for (let i = 0; i < dims; i++) u[i] = beta * p[i] + (1 - beta) * h[i]
  return u
}

const NEUTRAL = Object.fromEntries(FEATURES.map((f) => [f, 0.5]))

/** Preferencias completas: lo que falte (o sea null) se llena con 0.5. */
export function completePreferences(prefs) {
  const out = { ...NEUTRAL }
  if (prefs) for (const f of FEATURES) if (prefs[f] != null) out[f] = prefs[f]
  return out
}

/**
 * Carga catálogo, preferencias e interacciones, y devuelve el perfil listo
 * para coseno. También lo usa la pantalla Estilos para ordenar por afinidad.
 */
export async function loadUserProfile(userId) {
  // imports dinámicos: así los tests de las funciones puras no cargan Supabase
  const [{ getCatalog }, { getPreferences }, { getInteractions }] = await Promise.all([
    import('./songService.js'),
    import('./preferenceService.js'),
    import('./interactionService.js'),
  ])

  const [rawCatalog, preferences, interactions] = await Promise.all([
    getCatalog(),
    getPreferences(userId),
    getInteractions(userId),
  ])

  const catalog = rawCatalog.map(prepareSong)
  const byId = new Map(catalog.map((song) => [String(song.id), song]))
  const profile = buildUserProfile(
    completePreferences(preferences),
    interactions,
    (id) => byId.get(String(id))
  )

  return {
    profile,
    catalog,
    preferences,
    interactions,
    coldStart: !preferences && !(interactions || []).length,
  }
}

const TOP_POOL = 50
const DEFAULT_STYLE_LIMIT = 3

/**
 * Top-K canciones para el usuario, con afinidad 0..1.
 * @returns {Promise<{
 *   coldStart: boolean,
 *   items: {song: object, score: number}[],
 *   styleFilter: {applied: boolean, styles: {id:string,name:string,score:number}[], candidateCount:number, totalCount:number, reason?:string}
 * }>}
 */
export async function recommendForUser(userId, k = 20) {
  const { profile, catalog, interactions, coldStart } = await loadUserProfile(userId)
  const requested = Number.isInteger(k) && k > 0 ? k : 20

  const rated = new Set(
    (interactions || []).filter((i) => i.rating != null).map((i) => String(i.song_id))
  )
  const onlyPlayable = catalog.some((song) => song.youtube_video_id)
  const exclude = (song) => rated.has(String(song.id)) || (onlyPlayable && !song.youtube_video_id)

  let candidates = catalog
  let styleFilter = {
    applied: false,
    styles: [],
    candidateCount: catalog.length,
    totalCount: catalog.length,
    reason: coldStart ? 'cold-start' : undefined,
  }

  if (!coldStart && catalog.length > TOP_POOL) {
    const [{ getStyleCatalog }, { rankStylesForProfile, selectSongsForStyles }] = await Promise.all([
      import('./styleService.js'),
      import('../algorithms/styles.js'),
    ])
    const styleCatalog = await getStyleCatalog()
    const closest = rankStylesForProfile(profile, styleCatalog.styles, DEFAULT_STYLE_LIMIT)
    const filtered = selectSongsForStyles(
      catalog,
      styleCatalog.styleBySongId,
      closest.map((style) => style.id)
    )

    if (filtered.length >= TOP_POOL) {
      candidates = filtered
      styleFilter = {
        applied: true,
        styles: closest.map(({ id, name, score }) => ({ id, name, score })),
        candidateCount: filtered.length,
        totalCount: catalog.length,
      }
    } else {
      styleFilter = {
        ...styleFilter,
        reason: 'few-candidates',
        styles: closest.map(({ id, name, score }) => ({ id, name, score })),
      }
    }
  }

  const pool = knn(profile, candidates, Math.max(requested, TOP_POOL), { exclude })
  const ordered = mergeSort(
    pool,
    (a, b) =>
      b.score - a.score ||
      String(a.song.title).localeCompare(String(b.song.title)) ||
      String(a.song.id).localeCompare(String(b.song.id))
  )

  return { coldStart, items: ordered.slice(0, requested), styleFilter }
}
