import { getCatalog } from './songService.js'
import { buildStyleModel } from '../algorithms/styles.js'
import { prepareSong } from '../algorithms/songVector.js'

let styleCatalogPromise = null

/**
 * Catálogo + estilos formados con Kruskal. Se calcula una sola vez por sesión.
 * @returns {Promise<{songs: object[], styles: object[], styleBySongId: Map<string,string>, styleByGenre: Map<string,string>}>}
 */
export function getStyleCatalog() {
  if (!styleCatalogPromise) {
    styleCatalogPromise = getCatalog()
      .then((rawSongs) => {
        const songs = rawSongs.map(prepareSong)
        return { songs, ...buildStyleModel(songs) }
      })
      .catch((error) => {
        styleCatalogPromise = null
        throw error
      })
  }
  return styleCatalogPromise
}

/** Solo para pruebas o para forzar un recálculo tras cambiar el catálogo. */
export function resetStyleCatalog() {
  styleCatalogPromise = null
}
