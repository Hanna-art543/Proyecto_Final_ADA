import { describe, expect, it } from 'vitest'
import { buildStyleModel, rankStylesForProfile, selectSongsForStyles } from './styles.js'

// Vectores en el orden de FEATURES:
// ['energy', 'danceability', 'acousticness', 'instrumentalness', 'valence']
function song(id, genre, features) {
  return { id, genre, artist: `Artista ${id}`, title: `Canción ${id}`, features }
}

function fixtureSongs() {
  return [
    song(1, 'rock', [0.9, 0.7, 0.1, 0.05, 0.8]),
    song(2, 'rock', [0.85, 0.65, 0.15, 0.1, 0.75]),
    song(3, 'metal', [0.95, 0.5, 0.05, 0.2, 0.6]),
    song(4, 'ambient', [0.2, 0.3, 0.8, 0.9, 0.4]),
    song(5, 'ambient', [0.15, 0.25, 0.85, 0.95, 0.35]),
    song(6, 'classical', [0.25, 0.35, 0.7, 0.85, 0.45]),
  ]
}

describe('styles', () => {
  it('agrupa géneros en estilos y mapea cada canción', () => {
    const model = buildStyleModel(fixtureSongs(), { targetStyleCount: 2 })

    expect(model.styles).toHaveLength(2)
    expect(model.styleBySongId.size).toBe(6)
    for (const songItem of fixtureSongs()) {
      expect(model.styleBySongId.get(String(songItem.id))).toMatch(/^style-\d+$/)
    }

    const total = model.styles.reduce((sum, style) => sum + style.count, 0)
    expect(total).toBe(6)
    for (const style of model.styles) {
      expect(style.genres.length).toBeGreaterThan(0)
      expect(style.centroid).toHaveLength(5)
    }
  })

  it('puede unir todos los géneros en un solo estilo', () => {
    // Con dos vecinos por género el grafo queda conectado y Kruskal puede
    // llegar a un único componente.
    const model = buildStyleModel(fixtureSongs(), { targetStyleCount: 1, neighborLinks: 2 })

    expect(model.styles).toHaveLength(1)
    expect(model.styles[0].count).toBe(6)
    expect(model.styles[0].genres).toHaveLength(4)
  })

  it('ordena los estilos por cercanía al perfil', () => {
    const model = buildStyleModel(fixtureSongs(), { targetStyleCount: 2 })
    const rockProfile = [0.9, 0.7, 0.1, 0.05, 0.8]
    const calmProfile = [0.2, 0.3, 0.8, 0.9, 0.4]

    const rockRanked = rankStylesForProfile(rockProfile, model.styles, 2)
    const calmRanked = rankStylesForProfile(calmProfile, model.styles, 2)

    expect(rockRanked[0].id).not.toBe(calmRanked[0].id)
    expect(rockRanked[0].score).toBeGreaterThanOrEqual(rockRanked[1].score)
    expect(calmRanked[0].score).toBeGreaterThanOrEqual(calmRanked[1].score)
  })

  it('filtra canciones por los estilos elegidos', () => {
    const songs = fixtureSongs()
    const model = buildStyleModel(songs, { targetStyleCount: 2 })
    const chosen = model.styles[0]

    const filtered = selectSongsForStyles(songs, model.styleBySongId, [chosen.id])

    expect(filtered).toHaveLength(chosen.count)
    expect(
      filtered.every((songItem) => model.styleBySongId.get(String(songItem.id)) === chosen.id)
    ).toBe(true)
  })

  it('devuelve un modelo vacío sin canciones', () => {
    const model = buildStyleModel([])
    expect(model.styles).toEqual([])
    expect(model.styleBySongId.size).toBe(0)
    expect(model.styleByGenre.size).toBe(0)
  })

  it('valida la entrada', () => {
    expect(() => buildStyleModel(null)).toThrow(TypeError)
  })
})
