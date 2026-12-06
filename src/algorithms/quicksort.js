/**
 * Quicksort con pivote mediana-de-tres y corte a inserción para arreglos chicos.
 * Devuelve una copia ordenada; no modifica el arreglo original.
 * Tiempo promedio O(n log n), peor caso O(n²).
 *
 * @template T
 * @param {T[]} arr
 * @param {(a: T, b: T) => number} [compare] negativo si a va antes que b
 * @returns {T[]}
 */
export function quicksort(arr, compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)) {
  if (!Array.isArray(arr)) throw new TypeError('quicksort espera un arreglo')
  const out = arr.slice()
  sortRange(out, 0, out.length - 1, compare)
  return out
}

const INSERTION_THRESHOLD = 12

function sortRange(arr, lo, hi, compare) {
  while (lo < hi) {
    if (hi - lo < INSERTION_THRESHOLD) {
      insertionSort(arr, lo, hi, compare)
      return
    }

    const pivot = medianOfThree(arr, lo, hi, compare)
    const p = partition(arr, lo, hi, pivot, compare)

    // p es el inicio de la partición derecha: [lo, p-1] y [p, hi].
    // Recursión sobre el lado más chico: acota la pila a O(log n).
    if (p - lo < hi - p + 1) {
      sortRange(arr, lo, p - 1, compare)
      lo = p
    } else {
      sortRange(arr, p, hi, compare)
      hi = p - 1
    }
  }
}

function insertionSort(arr, lo, hi, compare) {
  for (let i = lo + 1; i <= hi; i++) {
    const value = arr[i]
    let j = i - 1
    while (j >= lo && compare(arr[j], value) > 0) {
      arr[j + 1] = arr[j]
      j--
    }
    arr[j + 1] = value
  }
}

function medianOfThree(arr, lo, hi, compare) {
  const mid = (lo + hi) >> 1
  if (compare(arr[mid], arr[lo]) < 0) swap(arr, mid, lo)
  if (compare(arr[hi], arr[lo]) < 0) swap(arr, hi, lo)
  if (compare(arr[hi], arr[mid]) < 0) swap(arr, hi, mid)
  return arr[mid]
}

function partition(arr, lo, hi, pivot, compare) {
  let i = lo
  let j = hi
  while (i <= j) {
    while (compare(arr[i], pivot) < 0) i++
    while (compare(arr[j], pivot) > 0) j--
    if (i <= j) {
      swap(arr, i, j)
      i++
      j--
    }
  }
  return i
}

function swap(arr, i, j) {
  const tmp = arr[i]
  arr[i] = arr[j]
  arr[j] = tmp
}

export default quicksort
