import { toVector } from './cosineSimilarity.js'

/**
 * Orden en el que `scripts/build-catalog.js` guarda `song.features`.
 * No es el mismo orden que `FEATURES` (el que usa el coseno), así que hay que
 * traducirlo antes de calcular perfiles o estilos.
 */
export const CATALOG_FEATURES = [
  'danceability',
  'energy',
  'valence',
  'acousticness',
  'instrumentalness',
]

/** Convierte una fila del catálogo (features como arreglo) a campos con nombre. */
export function namedFeatures(song) {
  const out = {}
  if (Array.isArray(song?.features)) {
    for (let i = 0; i < CATALOG_FEATURES.length; i++) {
      out[CATALOG_FEATURES[i]] = song.features[i]
    }
    return out
  }
  for (const feature of CATALOG_FEATURES) out[feature] = song?.[feature]
  return out
}

/**
 * Deja una canción lista para K-NN, estilos y árbol de decisión:
 * - conserva los campos originales,
 * - agrega las features con nombre,
 * - reemplaza `features` por el vector en el orden de `FEATURES`.
 */
export function prepareSong(song) {
  if (!song) return song
  const named = namedFeatures(song)
  return { ...song, ...named, features: toVector(named) }
}

/** Vector de una canción ya preparada. */
export function vectorOfSong(song) {
  if (!song) return []
  return Array.isArray(song.features) ? song.features : toVector(song)
}
