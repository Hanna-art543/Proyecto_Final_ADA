import { predict } from '../algorithms/decisionTree.js'

export const MOOD_LABELS = ['Energía', 'Calma', 'Concentración', 'Noche']

let moodsPromise = null

/** Carga `public/data/moods.json` una sola vez. */
export function getMoods() {
  if (!moodsPromise) {
    moodsPromise = fetch('/data/moods.json')
      .then((response) => {
        if (!response.ok) throw new Error(`No se pudo cargar moods.json (${response.status})`)
        return response.json()
      })
      .catch((error) => {
        moodsPromise = null
        throw error
      })
  }
  return moodsPromise
}

/** Mood guardado para una canción; si falta, lo predice con el árbol. */
export function getMoodForSong(moods, song) {
  if (!song) return null
  const stored = moods?.bySongId?.[String(song.id)]
  if (stored) return stored
  if (moods?.tree && Array.isArray(song.features)) return predict(moods.tree, song.features)
  return null
}
