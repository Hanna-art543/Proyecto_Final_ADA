/**
 * Combinación 3 · Playlists por tiempo.
 *
 * Flujo:
 *   1. HEREDADO DE LA COMBINACIÓN 1: top-50 de Recomendaciones.
 *   2. HASH: Favoritos + top-50 sin repetidos (O(n) promedio).
 *   3. MOCHILA 0/1: peso = minutos de cada canción, valor = afinidad.
 *      La programación dinámica elige el subconjunto óptimo para 15, 30 o 60 min.
 *
 * Las funciones puras (buildCandidates, buildPlaylistFromCandidates) no tocan
 * Supabase; getPlaylistForUser / getPlaylistSummaries cargan los datos reales.
 */
import { HashTable } from '../algorithms/hashTable.js'
import { knapsack } from '../algorithms/knapsack.js'
import { mergeSort } from '../algorithms/mergeSort.js'

export const PLAYLIST_DURATIONS = [15, 30, 60]
export const FAVORITE_AFFINITY = 1
const MS_PER_MINUTE = 60_000

/** Convierte el id de la ruta o el selector a una duración válida. */
export function normalizeDuration(value) {
  const n = Number(value)
  return PLAYLIST_DURATIONS.includes(n) ? n : null
}

/** Minutos enteros que ocupa una canción en la mochila. */
export function songMinutes(song) {
  const ms = Number(song?.duration_ms)
  if (!Number.isFinite(ms) || ms <= 0) return 1
  return Math.max(1, Math.ceil(ms / MS_PER_MINUTE))
}

/** Duración real en milisegundos (0 si falta el dato). */
export function songDurationMs(song) {
  const ms = Number(song?.duration_ms)
  return Number.isFinite(ms) && ms > 0 ? ms : 0
}

/**
 * Une Favoritos + top-50 usando una tabla hash por id.
 * Si una canción está en ambos lados se conserva una sola vez y se marca con
 * las dos fuentes; la afinidad de un favorito es 1 (elección explícita).
 *
 * @param {object[]} favoriteSongs canciones favoritas (catálogo)
 * @param {{song: object, score: number}[]|object[]} recommendations ítems de recommendForUser
 * @returns {{song: object, affinity: number, sources: string[]}[]}
 */
export function buildCandidates(favoriteSongs = [], recommendations = []) {
  const table = new HashTable()

  for (const song of favoriteSongs || []) {
    if (!song || song.id == null) continue
    table.set(song.id, {
      song,
      affinity: FAVORITE_AFFINITY,
      sources: ['favorito'],
    })
  }

  for (const item of recommendations || []) {
    const song = item?.song ?? item
    if (!song || song.id == null) continue

    const rawScore = Number(item?.score)
    const affinity = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(1, rawScore))
      : 0
    const existing = table.get(song.id)

    if (existing) {
      if (!existing.sources.includes('recomendación')) existing.sources.push('recomendación')
      if (affinity > existing.affinity) existing.affinity = affinity
      continue
    }

    table.set(song.id, {
      song,
      affinity,
      sources: ['recomendación'],
    })
  }

  // Orden determinista: mayor afinidad y, a igualdad, título/id.
  return mergeSort(table.values(), (a, b) =>
    b.affinity - a.affinity ||
    String(a.song.title ?? '').localeCompare(String(b.song.title ?? '')) ||
    String(a.song.id).localeCompare(String(b.song.id))
  )
}

/**
 * Resuelve la mochila 0/1 para una duración concreta.
 * @param {{song: object, affinity: number, sources?: string[]}[]} candidates
 * @param {number|string} minutes 15, 30 o 60
 */
export function buildPlaylistFromCandidates(candidates = [], minutes) {
  const capacity = normalizeDuration(minutes)
  if (capacity == null) {
    throw new RangeError(`duración inválida: ${minutes} (usa 15, 30 o 60)`)
  }

  const entries = (candidates || []).filter((entry) => entry && entry.song)
  const result = knapsack(
    entries,
    capacity,
    (entry) => songMinutes(entry.song),
    (entry) => (Number.isFinite(entry.affinity) ? entry.affinity : 0)
  )

  // La mochila recupera los ítems en orden de entrada; para la pantalla se
  // muestran primero los de mayor afinidad (Merge Sort estable).
  const items = mergeSort(result.items, (a, b) =>
    b.affinity - a.affinity ||
    String(a.song.title ?? '').localeCompare(String(b.song.title ?? '')) ||
    String(a.song.id).localeCompare(String(b.song.id))
  )
  const totalMs = items.reduce((sum, entry) => sum + songDurationMs(entry.song), 0)

  return {
    minutes: capacity,
    items,
    songs: items.map((entry) => entry.song),
    totalWeight: result.totalWeight,
    totalMs,
    value: result.value,
    candidateCount: entries.length,
  }
}

/**
 * Carga Favoritos y top-50. Si el usuario entra directo a Playlists,
 * recommendForUser calcula el top-50 internamente.
 */
export async function loadPlaylistCandidates(userId) {
  const [{ getCatalog }, { getInteractions }, { recommendForUser }] = await Promise.all([
    import('./songService.js'),
    import('./interactionService.js'),
    import('./recommendationService.js'),
  ])

  const [catalog, interactions, recommendations] = await Promise.all([
    getCatalog(),
    getInteractions(userId),
    recommendForUser(userId, 50),
  ])

  const byId = new Map(catalog.map((song) => [String(song.id), song]))
  const favoriteSongs = []
  for (const row of interactions || []) {
    if (!row.is_favorite) continue
    const song = byId.get(String(row.song_id))
    if (song) favoriteSongs.push(song)
  }

  const candidates = buildCandidates(favoriteSongs, recommendations.items)
  return {
    candidates,
    meta: {
      favoriteCount: favoriteSongs.length,
      recommendationCount: recommendations.items.length,
      candidateCount: candidates.length,
      coldStart: recommendations.coldStart,
      styleFilter: recommendations.styleFilter,
    },
  }
}

/** Playlist óptima para una duración (entrada directa a /playlists/:id). */
export async function getPlaylistForUser(userId, minutes) {
  const { candidates, meta } = await loadPlaylistCandidates(userId)
  return { ...buildPlaylistFromCandidates(candidates, minutes), meta }
}

/** Las tres playlists (15, 30 y 60) reutilizando una sola carga de candidatas. */
export async function getPlaylistSummaries(userId) {
  const { candidates, meta } = await loadPlaylistCandidates(userId)
  return {
    meta,
    playlists: PLAYLIST_DURATIONS.map((minutes) => ({
      ...buildPlaylistFromCandidates(candidates, minutes),
      meta,
    })),
  }
}
