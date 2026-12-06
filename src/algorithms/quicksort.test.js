import { describe, expect, it } from 'vitest'
import { quicksort } from './quicksort.js'

describe('quicksort', () => {
  it('ordena números y no modifica el arreglo original', () => {
    const original = [5, 1, 4, 2, 3]
    const sorted = quicksort(original)

    expect(sorted).toEqual([1, 2, 3, 4, 5])
    expect(original).toEqual([5, 1, 4, 2, 3])
  })

  it('acepta un comparador propio', () => {
    const songs = [
      { title: 'Zeta' },
      { title: 'Alfa' },
      { title: 'Marea' },
    ]
    const sorted = quicksort(songs, (a, b) => a.title.localeCompare(b.title))
    expect(sorted.map((s) => s.title)).toEqual(['Alfa', 'Marea', 'Zeta'])
  })

  it('maneja duplicados, vacío y un solo elemento', () => {
    expect(quicksort([])).toEqual([])
    expect(quicksort([7])).toEqual([7])
    expect(quicksort([3, 1, 3, 2, 1, 3])).toEqual([1, 1, 2, 3, 3, 3])
  })

  it('funciona con arreglos ya ordenados y en orden inverso', () => {
    const ascending = Array.from({ length: 200 }, (_, i) => i)
    const descending = ascending.slice().reverse()

    expect(quicksort(ascending)).toEqual(ascending)
    expect(quicksort(descending)).toEqual(ascending)
  })

  it('coincide con el sort nativo en arreglos aleatorios', () => {
    let seed = 123456789
    const random = () => {
      seed = (1103515245 * seed + 12345) % 2147483648
      return seed / 2147483648
    }

    for (let round = 0; round < 25; round++) {
      const values = Array.from({ length: 300 }, () => Math.floor(random() * 100))
      expect(quicksort(values)).toEqual(values.slice().sort((a, b) => a - b))
    }
  })

  it('rechaza entradas que no son arreglos', () => {
    expect(() => quicksort(null)).toThrow(TypeError)
  })
})
