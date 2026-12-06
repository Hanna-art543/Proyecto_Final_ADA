// Genera public/data/moods.json a partir de public/data/catalog.json.
// Uso: node scripts/build-moods.js
//
// Las etiquetas son una referencia didáctica basada en las features de audio.
// Luego se entrena un árbol de decisión con Gini y se reporta la precisión
// sobre un 20 % de canciones reservadas para prueba.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FEATURES } from '../src/algorithms/cosineSimilarity.js'
import { prepareSong } from '../src/algorithms/songVector.js'
import { predict, trainDecisionTree } from '../src/algorithms/decisionTree.js'

export const MOODS = ['Energía', 'Calma', 'Concentración', 'Noche']

/**
 * Etiqueta de referencia. El orden de las reglas define prioridades:
 * primero lo instrumental/concentración, luego energía, calma y noche.
 */
export function moodLabel(song) {
  const { energy, danceability, valence, acousticness, instrumentalness } = song

  if (instrumentalness >= 0.55 && energy < 0.8) return 'Concentración'
  if (energy >= 0.7 && danceability >= 0.45 && valence >= 0.35) return 'Energía'
  if (energy < 0.5 && acousticness >= 0.45) return 'Calma'
  return 'Noche'
}

const here = dirname(fileURLToPath(import.meta.url))
const catalogPath = join(here, '..', 'public', 'data', 'catalog.json')
const outPath = join(here, '..', 'public', 'data', 'moods.json')

const rawCatalog = JSON.parse(readFileSync(catalogPath, 'utf8'))
const songs = rawCatalog.map(prepareSong)
const samples = songs.map((song) => ({
  id: song.id,
  features: song.features,
  label: moodLabel(song),
}))

// 80 % entrenamiento / 20 % prueba, mezclando por posición para no dejar
// todos los géneros de un mismo lado.
const train = []
const test = []
samples.forEach((sample, index) => {
  if (index % 5 === 0) test.push(sample)
  else train.push(sample)
})

const tree = trainDecisionTree(train, {
  maxDepth: 10,
  minSamples: 16,
  minSamplesPerLeaf: 6,
  maxThresholds: 48,
  featureNames: FEATURES,
})

const accuracy = test.length
  ? test.filter((sample) => predict(tree, sample.features) === sample.label).length / test.length
  : 1

const bySongId = {}
const labelCounts = {}
for (const sample of samples) {
  const predicted = predict(tree, sample.features)
  bySongId[String(sample.id)] = predicted
  labelCounts[predicted] = (labelCounts[predicted] ?? 0) + 1
}

const output = {
  generatedAt: new Date().toISOString(),
  labels: MOODS,
  featureNames: FEATURES,
  accuracy: Number(accuracy.toFixed(4)),
  trainSize: train.length,
  testSize: test.length,
  labelCounts,
  tree,
  bySongId,
}

writeFileSync(outPath, JSON.stringify(output))
console.log(
  `moods.json listo: ${songs.length} canciones, precisión ${(accuracy * 100).toFixed(2)} % ` +
  `(train ${train.length}, test ${test.length})`
)
