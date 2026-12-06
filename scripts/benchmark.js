#!/usr/bin/env node
/**
 * Benchmark de eficiencia de TuneMatch (plan Días 03–05).
 *
 * Mide las comparaciones que pide el informe:
 *   1. K-NN sobre todo el catálogo vs. sobre los estilos cercanos de Kruskal.
 *   2. Filtrado de ánimo dentro de un estilo vs. en todo el catálogo.
 *   3. Mochila 0/1 (PD) vs. golosa vs. aleatoria, y ~60 candidatas vs. catálogo.
 *   4. Merge Sort, Quicksort e Insertion Sort en mejor/promedio/peor caso.
 *
 * Uso:
 *   npm run benchmark
 *   npm run benchmark -- --json              # escribe benchmark-results.json
 *   npm run benchmark -- --json=salida.json  # escribe en otra ruta
 *
 * El script es determinista: usa un generador pseudoaleatorio con semilla fija,
 * así los tamaños de entrada y las selecciones aleatorias se repiten.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'

import { cosine, toVector } from '../src/algorithms/cosineSimilarity.js'
import { knapsack } from '../src/algorithms/knapsack.js'
import { knn } from '../src/algorithms/knn.js'
import { mergeSort } from '../src/algorithms/mergeSort.js'
import { quicksort } from '../src/algorithms/quicksort.js'
import {
  buildStyleModel,
  rankStylesForProfile,
  selectSongsForStyles,
} from '../src/algorithms/styles.js'
import { prepareSong } from '../src/algorithms/songVector.js'
import { getMoodForSong, MOOD_LABELS } from '../src/services/moodService.js'
import {
  buildCandidates,
  buildPlaylistFromCandidates,
  songMinutes,
  PLAYLIST_DURATIONS,
} from '../src/services/playlistService.js'

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const CATALOG_URL = new URL('../public/data/catalog.json', import.meta.url)
const MOODS_URL = new URL('../public/data/moods.json', import.meta.url)

/** PRNG determinista (mulberry32). */
function mulberry32(seed) {
  return function random() {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle(arr, random) {
  const out = arr.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

function clamp01(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1, n))
}

/** Ejecuta `fn` varias veces y devuelve la mediana (y el mínimo) en ms. */
function bench(fn, { runs = 5, warmup = 1 } = {}) {
  for (let i = 0; i < warmup; i++) fn()

  const times = []
  let result
  for (let i = 0; i < runs; i++) {
    const start = performance.now()
    result = fn()
    times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  return {
    ms: times[Math.floor(times.length / 2)],
    minMs: times[0],
    runs,
    result,
  }
}

const round = (value, digits = 3) => Number(value.toFixed(digits))
const pct = (value) => `${round(value * 100, 1)}%`
const ms = (value) => `${round(value, 3)} ms`

function section(title) {
  console.log(`\n${'─'.repeat(72)}\n${title}\n${'─'.repeat(72)}`)
}

// ---------------------------------------------------------------------------
// Ordenamientos auxiliares para el benchmark
// ---------------------------------------------------------------------------

/** Insertion sort estable, copia el arreglo. O(n²) peor caso. */
function insertionSort(arr, compare = (a, b) => a - b) {
  const out = arr.slice()
  for (let i = 1; i < out.length; i++) {
    const value = out[i]
    let j = i - 1
    while (j >= 0 && compare(out[j], value) > 0) {
      out[j + 1] = out[j]
      j--
    }
    out[j + 1] = value
  }
  return out
}

/** Golosa por relación valor/peso. O(n log n). */
function greedyKnapsack(items, capacity, getWeight, getValue) {
  const ordered = items
    .map((item, index) => {
      const weight = getWeight(item)
      const value = getValue(item)
      return { item, index, weight, value, ratio: weight > 0 ? value / weight : Infinity }
    })
    .sort((a, b) => b.ratio - a.ratio || a.index - b.index)

  let remaining = capacity
  let value = 0
  let totalWeight = 0
  const chosen = []
  for (const { item, weight, value: itemValue } of ordered) {
    if (weight <= remaining) {
      remaining -= weight
      value += itemValue
      totalWeight += weight
      chosen.push(item)
    }
  }
  return { value, totalWeight, items: chosen }
}

/** Selección aleatoria factible: mezcla y toma mientras quepa. */
function randomKnapsack(items, capacity, getWeight, getValue, random) {
  const ordered = shuffle(items, random)
  let remaining = capacity
  let value = 0
  let totalWeight = 0
  const chosen = []
  for (const item of ordered) {
    const weight = getWeight(item)
    if (weight <= remaining) {
      remaining -= weight
      value += getValue(item)
      totalWeight += weight
      chosen.push(item)
    }
  }
  return { value, totalWeight, items: chosen }
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------

const rawCatalog = JSON.parse(readFileSync(CATALOG_URL, 'utf8'))
const moods = JSON.parse(readFileSync(MOODS_URL, 'utf8'))
const catalog = rawCatalog.map(prepareSong)

// Perfil fijo tipo «rock/electrónico»: alto energy y danceability, bajo acústico.
const PROFILE = toVector({
  energy: 0.82,
  danceability: 0.71,
  acousticness: 0.18,
  instrumentalness: 0.08,
  valence: 0.63,
})

const K = 50
const STYLE_LIMIT = 3
const CAPACITY = 30
const RANDOM_TRIALS = 200

const summary = {
  generatedAt: new Date().toISOString(),
  catalog: { songs: catalog.length },
}

// ---------------------------------------------------------------------------
// Preparación de estilos (Kruskal) — costo que se paga una sola vez
// ---------------------------------------------------------------------------

section('Preparación · Kruskal sobre géneros')
const styleBuild = bench(() => buildStyleModel(catalog), { runs: 3, warmup: 0 })
const styleModel = styleBuild.result
summary.catalog.styles = styleModel.styles.length
console.log(`Canciones: ${catalog.length}`)
console.log(`Estilos formados: ${styleModel.styles.length}`)
console.log(`Construcción del modelo: ${ms(styleBuild.ms)} (mediana de ${styleBuild.runs} corridas)`)

// ---------------------------------------------------------------------------
// Combinación 1 · Recomendaciones
// ---------------------------------------------------------------------------

section('Combinación 1 · K-NN completo vs. filtrado por estilos de Kruskal')

const styleFilterRun = bench(() => {
  const closest = rankStylesForProfile(PROFILE, styleModel.styles, STYLE_LIMIT)
  return selectSongsForStyles(
    catalog,
    styleModel.styleBySongId,
    closest.map((style) => style.id)
  )
}, { runs: 20 })

const filteredSongs = styleFilterRun.result
const fullKnn = bench(() => knn(PROFILE, catalog, K), { runs: 20 })
const filteredKnn = bench(() => knn(PROFILE, filteredSongs, K), { runs: 20 })

const fullIds = new Set(fullKnn.result.map(({ song }) => String(song.id)))
const filteredIds = new Set(filteredKnn.result.map(({ song }) => String(song.id)))
const common = [...filteredIds].filter((id) => fullIds.has(id)).length
const overlapPct = K > 0 ? common / K : 0
const discarded = [...fullIds].filter((id) => !filteredIds.has(id)).length
const speedup = filteredKnn.ms > 0 ? fullKnn.ms / filteredKnn.ms : Infinity

console.table([
  {
    escenario: 'K-NN catálogo completo',
    canciones: catalog.length,
    ms: round(fullKnn.ms, 3),
    'top-50': fullKnn.result.length,
  },
  {
    escenario: `K-NN ${STYLE_LIMIT} estilos cercanos`,
    canciones: filteredSongs.length,
    ms: round(filteredKnn.ms, 3),
    'top-50': filteredKnn.result.length,
  },
])
console.log(`Filtro de estilos (rank + select): ${ms(styleFilterRun.ms)}`)
console.log(`Coincidencia del top-50: ${common}/${K} (${pct(overlapPct)})`)
console.log(`Canciones del top-50 completo descartadas por el filtro: ${discarded}`)
console.log(`Reducción de entrada: ${catalog.length} → ${filteredSongs.length} canciones (${pct(filteredSongs.length / catalog.length)})`)
console.log(`Aceleración del K-NN: ${round(speedup, 2)}×`)

summary.combination1 = {
  k: K,
  styleLimit: STYLE_LIMIT,
  styleFilterMs: round(styleFilterRun.ms, 3),
  full: { songsEvaluated: catalog.length, ms: round(fullKnn.ms, 3) },
  filtered: { songsEvaluated: filteredSongs.length, ms: round(filteredKnn.ms, 3) },
  overlap: { common, of: K, pct: round(overlapPct * 100, 1) },
  discardedFromFullTop: discarded,
  speedup: round(speedup, 2),
}

// ---------------------------------------------------------------------------
// Combinación 2 · Estilos + ánimo
// ---------------------------------------------------------------------------

section('Combinación 2 · Filtrar ánimo dentro del estilo vs. todo el catálogo')

const mood = MOOD_LABELS[0] // Energía
const targetStyle = styleModel.styles[0] // el estilo más grande
const byAffinity = (a, b) => cosine(PROFILE, b.features) - cosine(PROFILE, a.features)

const inStyleFilter = bench(
  () => targetStyle.songs.filter((song) => getMoodForSong(moods, song) === mood),
  { runs: 20 }
)
const wholeCatalogFilter = bench(
  () => catalog.filter((song) => getMoodForSong(moods, song) === mood),
  { runs: 20 }
)

const inStyleSort = bench(() => mergeSort(inStyleFilter.result, byAffinity), { runs: 10 })
const wholeCatalogSort = bench(() => mergeSort(wholeCatalogFilter.result, byAffinity), { runs: 10 })

console.table([
  {
    escenario: `Dentro del estilo «${targetStyle.name}»`,
    procesadas: targetStyle.songs.length,
    coincidencias: inStyleFilter.result.length,
    'filtro ms': round(inStyleFilter.ms, 3),
    'sort ms': round(inStyleSort.ms, 3),
    'total ms': round(inStyleFilter.ms + inStyleSort.ms, 3),
  },
  {
    escenario: 'Todo el catálogo',
    procesadas: catalog.length,
    coincidencias: wholeCatalogFilter.result.length,
    'filtro ms': round(wholeCatalogFilter.ms, 3),
    'sort ms': round(wholeCatalogSort.ms, 3),
    'total ms': round(wholeCatalogFilter.ms + wholeCatalogSort.ms, 3),
  },
])
console.log(`Ánimo medido: «${mood}» · estilo más grande: «${targetStyle.name}»`)

summary.combination2 = {
  mood,
  style: targetStyle.name,
  inStyle: {
    processed: targetStyle.songs.length,
    matches: inStyleFilter.result.length,
    filterMs: round(inStyleFilter.ms, 3),
    sortMs: round(inStyleSort.ms, 3),
  },
  wholeCatalog: {
    processed: catalog.length,
    matches: wholeCatalogFilter.result.length,
    filterMs: round(wholeCatalogFilter.ms, 3),
    sortMs: round(wholeCatalogSort.ms, 3),
  },
}

// ---------------------------------------------------------------------------
// Combinación 3 · Mochila 0/1
// ---------------------------------------------------------------------------

section('Combinación 3 · Mochila PD vs. golosa vs. aleatoria')

// Favoritos del final del catálogo para que no se solapen con el top-50.
const favorites = catalog.slice(-10)
const recommendations = knn(PROFILE, catalog, K).map(({ song, score }) => ({
  song,
  score: clamp01(score),
}))

const candidateBuild = bench(() => buildCandidates(favorites, recommendations), { runs: 20 })
const candidates = candidateBuild.result

const weightOf = (entry) => songMinutes(entry.song)
const valueOf = (entry) => entry.affinity

const dpCandidates = bench(() => buildPlaylistFromCandidates(candidates, CAPACITY), { runs: 20 })
const greedy = bench(
  () => greedyKnapsack(candidates, CAPACITY, weightOf, valueOf),
  { runs: 20 }
)

const random = mulberry32(2024)
let randomValue = 0
let randomBest = Number.NEGATIVE_INFINITY
let randomWorst = Number.POSITIVE_INFINITY
let randomMs = 0
for (let i = 0; i < RANDOM_TRIALS; i++) {
  const start = performance.now()
  const result = randomKnapsack(candidates, CAPACITY, weightOf, valueOf, random)
  randomMs += performance.now() - start
  randomValue += result.value
  if (result.value > randomBest) randomBest = result.value
  if (result.value < randomWorst) randomWorst = result.value
}

const fullEntries = catalog.map((song) => ({
  song,
  affinity: clamp01(cosine(PROFILE, song.features)),
}))
const favoriteIds = new Set(favorites.map((song) => String(song.id)))
for (const entry of fullEntries) {
  if (favoriteIds.has(String(entry.song.id))) entry.affinity = 1
}
const dpFullCatalog = bench(
  () => buildPlaylistFromCandidates(fullEntries, CAPACITY),
  { runs: 5, warmup: 0 }
)

console.log(`Candidatas: ${candidates.length} (${favorites.length} favoritos + top-${K}, deduplicadas con hash)`)
console.log(`Construcción de candidatas (hash + merge sort): ${ms(candidateBuild.ms)}`)
console.log(`Capacidad comparada: ${CAPACITY} minutos\n`)

console.table([
  {
    estrategia: 'Mochila 0/1 (PD)',
    'candidatas': candidates.length,
    ms: round(dpCandidates.ms, 3),
    'valor afinidad': round(dpCandidates.result.value, 3),
    'peso usado': dpCandidates.result.totalWeight,
  },
  {
    estrategia: 'Golosa valor/peso',
    'candidatas': candidates.length,
    ms: round(greedy.ms, 3),
    'valor afinidad': round(greedy.result.value, 3),
    'peso usado': greedy.result.totalWeight,
  },
  {
    estrategia: `Aleatoria (${RANDOM_TRIALS} tiradas)`,
    'candidatas': candidates.length,
    ms: round(randomMs / RANDOM_TRIALS, 3),
    'valor afinidad': round(randomValue / RANDOM_TRIALS, 3),
    'peso usado': '—',
  },
  {
    estrategia: 'Mochila 0/1 (PD)',
    'candidatas': catalog.length,
    ms: round(dpFullCatalog.ms, 3),
    'valor afinidad': round(dpFullCatalog.result.value, 3),
    'peso usado': dpFullCatalog.result.totalWeight,
  },
])
console.log(`Aleatoria: mejor ${round(randomBest, 3)} · peor ${round(randomWorst, 3)} de ${RANDOM_TRIALS} tiradas`)

const gapVsGreedy = dpCandidates.result.value > 0
  ? ((dpCandidates.result.value - greedy.result.value) / dpCandidates.result.value) * 100
  : 0
console.log(`La PD supera a la golosa en ${round(gapVsGreedy, 1)}% de valor`)
console.log(`PD sobre ${catalog.length} canciones vs. ${candidates.length} candidatas: ${round(dpFullCatalog.ms / Math.max(dpCandidates.ms, 1e-6), 2)}× más lenta`)

// Caso adverso clásico: la golosa por valor/peso no siempre es óptima.
const adverseItems = [
  { nombre: 'A', weight: 6, value: 6 },
  { nombre: 'B', weight: 5, value: 5 },
  { nombre: 'C', weight: 5, value: 5 },
]
const adverseCapacity = 10
const adverseDp = knapsack(
  adverseItems,
  adverseCapacity,
  (item) => item.weight,
  (item) => item.value
)
const adverseGreedy = greedyKnapsack(
  adverseItems,
  adverseCapacity,
  (item) => item.weight,
  (item) => item.value
)
console.log(
  `\nCaso adverso (capacidad ${adverseCapacity}): ` +
  `PD = ${adverseDp.value} (${adverseDp.items.map((i) => i.nombre).join('+')}) · ` +
  `golosa = ${adverseGreedy.value} (${adverseGreedy.items.map((i) => i.nombre).join('+')})`
)

const dpByDuration = PLAYLIST_DURATIONS.map((minutes) => {
  const run = bench(() => buildPlaylistFromCandidates(candidates, minutes), { runs: 20 })
  return {
    minutos: minutes,
    canciones: run.result.songs.length,
    ms: round(run.ms, 3),
    'valor afinidad': round(run.result.value, 3),
    'peso usado': run.result.totalWeight,
  }
})
console.log('\nPD sobre las candidatas por duración:')
console.table(dpByDuration)

summary.combination3 = {
  capacity: CAPACITY,
  candidateCount: candidates.length,
  candidateBuildMs: round(candidateBuild.ms, 3),
  dpCandidates: {
    ms: round(dpCandidates.ms, 3),
    value: round(dpCandidates.result.value, 3),
    totalWeight: dpCandidates.result.totalWeight,
  },
  greedy: {
    ms: round(greedy.ms, 3),
    value: round(greedy.result.value, 3),
    totalWeight: greedy.result.totalWeight,
  },
  random: {
    trials: RANDOM_TRIALS,
    avgMs: round(randomMs / RANDOM_TRIALS, 3),
    avgValue: round(randomValue / RANDOM_TRIALS, 3),
    bestValue: round(randomBest, 3),
    worstValue: round(randomWorst, 3),
  },
  dpFullCatalog: {
    songs: catalog.length,
    ms: round(dpFullCatalog.ms, 3),
    value: round(dpFullCatalog.result.value, 3),
    totalWeight: dpFullCatalog.result.totalWeight,
  },
  byDuration: dpByDuration,
  adverseCase: {
    capacity: adverseCapacity,
    dp: { value: adverseDp.value, items: adverseDp.items.map((i) => i.nombre) },
    greedy: { value: adverseGreedy.value, items: adverseGreedy.items.map((i) => i.nombre) },
  },
}

// ---------------------------------------------------------------------------
// Ordenamientos
// ---------------------------------------------------------------------------

section('Ordenamientos · Merge Sort vs. Quicksort vs. Insertion Sort')

const SORT_SIZES = [1000, 5000, 10000]
const ALGORITHMS = [
  ['Merge Sort', mergeSort],
  ['Quicksort', quicksort],
  ['Insertion Sort', insertionSort],
]
const sortingRows = []

for (const n of SORT_SIZES) {
  const base = Array.from({ length: n }, (_, i) => i)
  const cases = [
    ['mejor (ordenado)', base],
    ['promedio (aleatorio)', shuffle(base, mulberry32(1000 + n))],
    ['peor (inverso)', base.slice().reverse()],
  ]

  for (const [caseName, data] of cases) {
    for (const [name, sort] of ALGORITHMS) {
      // Insertion sort en 10 000 inverso es O(n²) caro: menos corridas.
      const runs = name === 'Insertion Sort' && caseName.startsWith('peor') && n >= 10000 ? 3 : 5
      const run = bench(() => sort(data), { runs, warmup: 0 })
      sortingRows.push({
        n,
        caso: caseName,
        algoritmo: name,
        'mediana ms': round(run.ms, 3),
        'mínimo ms': round(run.minMs, 3),
      })
    }
  }
}
console.table(sortingRows)

section('Escala · n = 100 000 (solo Merge Sort y Quicksort)')
const SCALE_SIZE = 100000
const scaleBase = Array.from({ length: SCALE_SIZE }, (_, i) => i)
const scaleRows = []
for (const [caseName, data] of [
  ['mejor (ordenado)', scaleBase],
  ['promedio (aleatorio)', shuffle(scaleBase, mulberry32(99))],
  ['peor (inverso)', scaleBase.slice().reverse()],
]) {
  for (const [name, sort] of [['Merge Sort', mergeSort], ['Quicksort', quicksort]]) {
    const run = bench(() => sort(data), { runs: 3, warmup: 0 })
    scaleRows.push({
      n: SCALE_SIZE,
      caso: caseName,
      algoritmo: name,
      'mediana ms': round(run.ms, 3),
      'mínimo ms': round(run.minMs, 3),
    })
  }
}
console.table(scaleRows)
console.log('Insertion Sort se omite a n = 100 000: O(n²) implicaría ~5·10⁹ comparaciones.')

summary.sorting = {
  sizes: SORT_SIZES,
  rows: sortingRows,
  scale: { n: SCALE_SIZE, rows: scaleRows },
}

// ---------------------------------------------------------------------------
// Exportación opcional
// ---------------------------------------------------------------------------

const jsonArg = process.argv.slice(2).find((arg) => arg === '--json' || arg.startsWith('--json='))
if (jsonArg) {
  const path = jsonArg.includes('=') ? jsonArg.slice(jsonArg.indexOf('=') + 1) : 'benchmark-results.json'
  writeFileSync(path, JSON.stringify(summary, null, 2))
  console.log(`\nResumen JSON escrito en ${path}`)
}

section('Fin del benchmark')
console.log('Nota: tiempos de milisegundos sub-1 son sensibles al ruido del entorno;')
console.log('se reporta la mediana de varias corridas y el mínimo como referencia.')
