import { describe, it, expect, vi } from 'vitest'

// topRatedService importa Supabase; se simula para probar solo las funciones puras
vi.mock('../src/lib/supabase.js', () => ({ supabase: {} }))

import { adjustedScore, rankTopRated } from '../src/services/topRatedService.js'

describe('adjustedScore', () => {
  it('con muchos votos se parece al promedio real', () => {
    expect(adjustedScore(4, 1000, 3, 3)).toBeCloseTo(3.997, 2)
  })
  it('con pocos votos se acerca al promedio global', () => {
    expect(adjustedScore(5, 1, 3, 3)).toBeCloseTo(3.5, 5)
  })
})

describe('rankTopRated', () => {
  const rows = [
    { song_id: 'a', avg: 5, votes: 1, likes: 1 },
    { song_id: 'b', avg: 4.6, votes: 100, likes: 80 },
    { song_id: 'c', avg: 3, votes: 50, likes: 5 },
  ]
  it('una sola calificación de 5 no supera a una con cien votos', () => {
    const top = rankTopRated(rows, 3)
    expect(top[0].song_id).toBe('b')
  })
  it('respeta el límite k', () => {
    expect(rankTopRated(rows, 2)).toHaveLength(2)
  })
  it('sin datos devuelve una lista vacía', () => {
    expect(rankTopRated([], 10)).toEqual([])
    expect(rankTopRated(null, 10)).toEqual([])
  })
})