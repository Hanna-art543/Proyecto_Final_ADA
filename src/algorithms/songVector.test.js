import { describe, expect, it } from 'vitest'
import { FEATURES } from './cosineSimilarity.js'
import { CATALOG_FEATURES, namedFeatures, prepareSong, vectorOfSong } from './songVector.js'

describe('songVector', () => {
  it('traduce el orden del catálogo al orden de FEATURES', () => {
    // catálogo: [danceability, energy, valence, acousticness, instrumentalness]
    const song = { id: 1, features: [0.1, 0.2, 0.3, 0.4, 0.5] }
    const named = namedFeatures(song)

    expect(named.danceability).toBe(0.1)
    expect(named.energy).toBe(0.2)
    expect(named.valence).toBe(0.3)
    expect(named.acousticness).toBe(0.4)
    expect(named.instrumentalness).toBe(0.5)
  })

  it('deja features en el orden de FEATURES al preparar', () => {
    const song = { id: 1, features: [0.1, 0.2, 0.3, 0.4, 0.5] }
    const prepared = prepareSong(song)

    expect(prepared.features).toHaveLength(FEATURES.length)
    // FEATURES = energy, danceability, acousticness, instrumentalness, valence
    expect(prepared.features).toEqual([0.2, 0.1, 0.4, 0.5, 0.3])
    expect(prepared.energy).toBe(0.2)
    expect(prepared.danceability).toBe(0.1)
  })

  it('acepta canciones con features con nombre', () => {
    const song = {
      id: 2,
      energy: 0.8,
      danceability: 0.6,
      acousticness: 0.1,
      instrumentalness: 0.05,
      valence: 0.7,
    }
    const prepared = prepareSong(song)

    expect(prepared.features).toEqual([0.8, 0.6, 0.1, 0.05, 0.7])
    expect(vectorOfSong(prepared)).toEqual([0.8, 0.6, 0.1, 0.05, 0.7])
  })

  it('tolera valores faltantes', () => {
    const prepared = prepareSong({ id: 3, features: [0.2] })
    // 0.2 cae en danceability; el resto de dimensiones queda en 0.
    expect(prepared.features).toEqual([0, 0.2, 0, 0, 0])
    expect(prepareSong(null)).toBeNull()
    expect(vectorOfSong(null)).toEqual([])
  })

  it('documenta el orden del catálogo', () => {
    expect(CATALOG_FEATURES).toEqual([
      'danceability',
      'energy',
      'valence',
      'acousticness',
      'instrumentalness',
    ])
  })
})
