import { Graph } from './graph.js'
import { kruskal } from './kruskal.js'
import { cosine, meanVector } from './cosineSimilarity.js'

export const DEFAULT_STYLE_COUNT = 24
export const FALLBACK_GENRE = 'Sin género'

function genreKey(song) {
  const raw = String(song?.genre ?? '').trim()
  return raw ? raw.toLowerCase() : FALLBACK_GENRE.toLowerCase()
}

function genreName(song) {
  const raw = String(song?.genre ?? '').trim()
  return raw || FALLBACK_GENRE
}

function vectorOf(song) {
  return Array.isArray(song?.features) ? song.features : null
}

function meanOf(songs) {
  return meanVector(songs.map(vectorOf).filter(Boolean))
}

function countBy(values) {
  const counts = new Map()
  for (const value of values) {
    const key = String(value)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

function topEntry(counts, fallback = '') {
  let best = fallback
  let bestCount = -1
  for (const [key, count] of counts) {
    if (count > bestCount || (count === bestCount && key.localeCompare(best) < 0)) {
      best = key
      bestCount = count
    }
  }
  return best
}

/**
 * Forma estilos con Kruskal sobre un grafo de géneros.
 *
 * Cada género es un vértice con su centroide de features. Para no crear un
 * componente gigante, cada género se conecta solo con sus `neighborLinks`
 * géneros más parecidos; las aristas pesan `1 - coseno`. Kruskal une los más
 * cercanos y se detiene cuando quedan `targetStyleCount` componentes.
 * Cada componente es un estilo; sus canciones son las de todos sus géneros.
 *
 * @param {Array<{id:any, genre?:string, artist?:string, title?:string, features:number[]}>} songs
 *   Canciones ya preparadas con `prepareSong` (features en el orden de FEATURES).
 * @param {{ targetStyleCount?: number, neighborLinks?: number }} [options]
 */
export function buildStyleModel(songs, options = {}) {
  if (!Array.isArray(songs)) throw new TypeError('songs debe ser un arreglo')
  const targetStyleCount = Number.isInteger(options.targetStyleCount)
    ? options.targetStyleCount
    : DEFAULT_STYLE_COUNT
  const neighborLinks = Number.isInteger(options.neighborLinks) && options.neighborLinks > 0
    ? options.neighborLinks
    : 1

  const genreGroups = new Map()
  for (const song of songs) {
    if (!song || !vectorOf(song)) continue
    const key = genreKey(song)
    if (!genreGroups.has(key)) {
      genreGroups.set(key, { key, name: genreName(song), songs: [] })
    }
    genreGroups.get(key).songs.push(song)
  }

  const groups = [...genreGroups.values()]
  if (groups.length === 0) {
    return { styles: [], styleBySongId: new Map(), styleByGenre: new Map() }
  }

  const graph = new Graph()
  for (const group of groups) {
    group.centroid = meanOf(group.songs)
    graph.addVertex(group.key, group)
  }

  for (const group of groups) {
    const nearest = groups
      .filter((other) => other.key !== group.key)
      .map((other) => ({ other, similarity: cosine(group.centroid, other.centroid) }))
      .sort((a, b) => b.similarity - a.similarity || a.other.key.localeCompare(b.other.key))
      .slice(0, neighborLinks)

    for (const { other, similarity } of nearest) {
      graph.addEdge(group.key, other.key, Math.max(0, 1 - similarity))
    }
  }

  const target = Math.max(1, Math.min(targetStyleCount, groups.length))
  const { components } = kruskal(graph, target)

  const drafts = components.map((componentKeys) => {
    const componentGroups = componentKeys.map((key) => genreGroups.get(key)).filter(Boolean)
    const componentSongs = componentGroups.flatMap((group) => group.songs)
    const genreCounts = countBy(componentSongs.map(genreName))
    const artistCounts = countBy(
      componentSongs.map((song) => String(song.artist || 'Artista desconocido'))
    )
    const topGenre = topEntry(genreCounts, FALLBACK_GENRE)
    const topArtist = topEntry(artistCounts)
    const examples = [...componentSongs]
      .sort((a, b) => String(a.title).localeCompare(String(b.title)))
      .slice(0, 4)

    return {
      name: topArtist ? `${topGenre} · ${topArtist}` : topGenre,
      topGenre,
      topArtist,
      count: componentSongs.length,
      genres: componentGroups.map((group) => group.name).sort(),
      centroid: meanOf(componentSongs),
      songs: componentSongs,
      examples,
    }
  })

  drafts.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  const styles = drafts.map((draft, index) => ({ id: `style-${index + 1}`, ...draft }))

  const styleBySongId = new Map()
  const styleByGenre = new Map()
  for (const style of styles) {
    for (const song of style.songs) styleBySongId.set(String(song.id), style.id)
    for (const genre of style.genres) styleByGenre.set(genre.toLowerCase(), style.id)
  }

  return { styles, styleBySongId, styleByGenre }
}

/** Ordena estilos por cercanía coseno al perfil del usuario. */
export function rankStylesForProfile(profile, styles, limit = 3) {
  if (!Array.isArray(profile) || !Array.isArray(styles)) return []
  const ranked = styles.map((style) => ({
    ...style,
    score: cosine(profile, style.centroid),
  }))
  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  return limit == null ? ranked : ranked.slice(0, Math.max(0, limit))
}

/** Deja solo las canciones que pertenecen a alguno de los estilos indicados. */
export function selectSongsForStyles(songs, styleBySongId, styleIds) {
  const allowed = new Set(styleIds)
  return songs.filter((song) => allowed.has(styleBySongId.get(String(song.id))))
}
