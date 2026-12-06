import { describe, expect, it } from 'vitest'
import {
  FAVORITE_AFFINITY,
  PLAYLIST_DURATIONS,
  buildCandidates,
  buildPlaylistFromCandidates,
  normalizeDuration,
  songMinutes,
} from './playlistService.js'

function song(id, minutes, title = `Canción ${id}`) {
  return { id, title, artist: `Artista ${id}`, duration_ms: minutes * 60_000 }
}

describe('playlistService · duraciones y pesos', () => {
  it('solo acepta 15, 30 y 60 minutos', () => {
    expect(PLAYLIST_DURATIONS).toEqual([15, 30, 60])
    expect(normalizeDuration(15)).toBe(15)
    expect(normalizeDuration('30')).toBe(30)
    expect(normalizeDuration(60)).toBe(60)
    expect(normalizeDuration(10)).toBeNull()
    expect(normalizeDuration('abc')).toBeNull()
    expect(normalizeDuration(null)).toBeNull()
  })

  it('redondea los minutos hacia arriba y tolera datos faltantes', () => {
    expect(songMinutes({ duration_ms: 60_000 })).toBe(1)
    expect(songMinutes({ duration_ms: 60_001 })).toBe(2)
    expect(songMinutes({ duration_ms: 229_400 })).toBe(4)
    expect(songMinutes({ duration_ms: 0 })).toBe(1)
    expect(songMinutes({})).toBe(1)
    expect(songMinutes(null)).toBe(1)
  })
})

describe('playlistService · candidatas con tabla hash', () => {
  it('une Favoritos y top-50 sin repetidos y marca las dos fuentes', () => {
    const favorites = [song(1, 4), song(2, 3)]
    const recommendations = [
      { song: song(1, 4), score: 0.4 },
      { song: song(3, 3), score: 0.8 },
      { song: song(4, 3), score: 0.6 },
      { song: song(4, 3), score: 0.9 },
    ]

    const candidates = buildCandidates(favorites, recommendations)

    expect(candidates).toHaveLength(4)
    const byId = Object.fromEntries(candidates.map((entry) => [entry.song.id, entry]))

    expect(byId[1].affinity).toBe(FAVORITE_AFFINITY)
    expect(byId[1].sources).toEqual(['favorito', 'recomendación'])
    expect(byId[2].sources).toEqual(['favorito'])
    expect(byId[3].affinity).toBeCloseTo(0.8, 12)
    expect(byId[4].affinity).toBeCloseTo(0.9, 12)
    expect(byId[4].sources).toEqual(['recomendación'])
  })

  it('ordena por afinidad y limita los puntajes a 0..1', () => {
    const candidates = buildCandidates(
      [song(1, 3)],
      [
        { song: song(2, 3), score: 1.5 },
        { song: song(3, 3), score: -0.5 },
      ]
    )

    expect(candidates.map((entry) => entry.song.id)).toEqual([1, 2, 3])
    expect(candidates[1].affinity).toBe(1)
    expect(candidates[2].affinity).toBe(0)
  })

  it('acepta canciones sueltas como recomendaciones', () => {
    const candidates = buildCandidates([], [song(9, 3)])
    expect(candidates).toHaveLength(1)
    expect(candidates[0].affinity).toBe(0)
  })
})

describe('playlistService · mochila 0/1', () => {
  const candidates = [
    { song: song(1, 8), affinity: 0.9, sources: ['recomendación'] },
    { song: song(2, 7), affinity: 0.8, sources: ['favorito'] },
    { song: song(3, 7), affinity: 0.85, sources: ['favorito'] },
    { song: song(4, 20), affinity: 1, sources: ['favorito'] },
  ]

  it('elige el subconjunto de mayor afinidad que cabe en 15 minutos', () => {
    const playlist = buildPlaylistFromCandidates(candidates, 15)

    expect(playlist.minutes).toBe(15)
    expect(playlist.items.map((entry) => entry.song.id)).toEqual([1, 3])
    expect(playlist.totalWeight).toBe(15)
    expect(playlist.value).toBeCloseTo(1.75, 12)
    expect(playlist.totalMs).toBe(15 * 60_000)
    expect(playlist.candidateCount).toBe(4)
  })

  it('descarta canciones que no entran en la duración', () => {
    const playlist = buildPlaylistFromCandidates(candidates, 15)
    expect(playlist.songs.some((item) => item.id === 4)).toBe(false)
    expect(playlist.totalWeight).toBeLessThanOrEqual(15)
    expect(playlist.totalMs).toBeLessThanOrEqual(15 * 60_000)
  })

  it('devuelve una playlist vacía si no hay candidatas', () => {
    const playlist = buildPlaylistFromCandidates([], 30)
    expect(playlist.items).toEqual([])
    expect(playlist.songs).toEqual([])
    expect(playlist.totalWeight).toBe(0)
    expect(playlist.value).toBe(0)
  })

  it('rechaza duraciones inválidas', () => {
    expect(() => buildPlaylistFromCandidates(candidates, 10)).toThrow(RangeError)
    expect(() => buildPlaylistFromCandidates(candidates, 'x')).toThrow(RangeError)
  })

  it('respeta la capacidad con pesos redondeados hacia arriba', () => {
    const odd = [{ song: { id: 1, duration_ms: 15 * 60_000 + 1 }, affinity: 1 }]
    const playlist = buildPlaylistFromCandidates(odd, 15)
    expect(playlist.items).toEqual([])
    expect(playlist.totalMs).toBe(0)
  })
})
