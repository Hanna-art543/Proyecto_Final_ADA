/**
 * Árbol de decisión para clasificar canciones por ánimo.
 * Implementación didáctica: impureza de Gini, mejor división por umbral y poda
 * por profundidad / tamaño mínimo de hoja.
 */

const EPSILON = 1e-12

/** Cuenta cuántas veces aparece cada etiqueta. */
export function countLabels(labels) {
  const counts = new Map()
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1)
  return counts
}

/** Impureza de Gini: 0 = puro, se acerca a 1 con clases repartidas. */
export function gini(labels) {
  if (!labels.length) return 0
  let sum = 0
  for (const count of countLabels(labels).values()) {
    const p = count / labels.length
    sum += p * p
  }
  return 1 - sum
}

function majorityLabel(samples) {
  let best = null
  let bestCount = -1
  for (const [label, count] of countLabels(samples.map((sample) => sample.label))) {
    if (count > bestCount || (count === bestCount && String(label) < String(best))) {
      best = label
      bestCount = count
    }
  }
  return best
}

function thresholdsFor(values, maxThresholds) {
  const unique = [...new Set(values)].sort((a, b) => a - b)
  if (unique.length <= 1) return []
  if (unique.length <= maxThresholds + 1) {
    return unique.slice(1).map((value, index) => (unique[index] + value) / 2)
  }

  const thresholds = []
  for (let i = 1; i <= maxThresholds; i++) {
    const index = Math.floor((i * unique.length) / (maxThresholds + 1))
    const left = unique[index - 1]
    const right = unique[index]
    if (left === undefined || right === undefined || left === right) continue
    thresholds.push((left + right) / 2)
  }
  return [...new Set(thresholds)]
}

/**
 * Busca la división que más baja la impureza ponderada.
 * @param {{features:number[], label:string}[]} samples
 */
export function findBestSplit(samples, options = {}) {
  const { maxThresholds = 32, minSamplesPerLeaf = 1 } = options
  if (!samples.length) return null

  const numFeatures = samples[0].features.length
  const total = samples.length
  let best = null

  for (let feature = 0; feature < numFeatures; feature++) {
    const values = samples
      .map((sample) => sample.features[feature])
      .filter((value) => Number.isFinite(value))
    for (const threshold of thresholdsFor(values, maxThresholds)) {
      const left = []
      const right = []
      for (const sample of samples) {
        if (sample.features[feature] <= threshold) left.push(sample)
        else right.push(sample)
      }
      if (left.length < minSamplesPerLeaf || right.length < minSamplesPerLeaf) continue

      const score = (
        left.length * gini(left.map((sample) => sample.label))
        + right.length * gini(right.map((sample) => sample.label))
      ) / total

      if (!best || score < best.score - EPSILON) {
        best = { feature, threshold, score, left, right }
      }
    }
  }

  return best
}

/**
 * Entrena un árbol de decisión.
 * @param {{features:number[], label:string}[]} samples
 * @param {{
 *   maxDepth?: number,
 *   minSamples?: number,
 *   minSamplesPerLeaf?: number,
 *   maxThresholds?: number,
 *   featureNames?: string[]
 * }} [options]
 */
export function trainDecisionTree(samples, options = {}) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new TypeError('trainDecisionTree necesita al menos una muestra')
  }

  const {
    maxDepth = 8,
    minSamples = 20,
    minSamplesPerLeaf = 8,
    maxThresholds = 32,
    featureNames = null,
  } = options

  function build(subset, depth) {
    const labels = subset.map((sample) => sample.label)
    const counts = countLabels(labels)
    const node = {
      label: majorityLabel(subset),
      samples: subset.length,
      counts: Object.fromEntries(counts),
    }

    if (depth >= maxDepth || subset.length < minSamples || counts.size <= 1) return node

    const split = findBestSplit(subset, { maxThresholds, minSamplesPerLeaf })
    if (!split || split.score >= gini(labels) - EPSILON) return node

    return {
      ...node,
      feature: split.feature,
      featureName: featureNames?.[split.feature] ?? `feature_${split.feature}`,
      threshold: split.threshold,
      gini: split.score,
      left: build(split.left, depth + 1),
      right: build(split.right, depth + 1),
    }
  }

  return build(samples, 0)
}

/** Predice la etiqueta de un vector de features. */
export function predict(tree, features) {
  let node = tree
  while (node && node.feature !== undefined) {
    node = features[node.feature] <= node.threshold ? node.left : node.right
  }
  return node?.label ?? null
}

/**
 * Devuelve la etiqueta y el camino de decisiones, útil para explicar el mood.
 * @returns {{label: string|null, path: {feature:string, value:number, threshold:number, direction:'left'|'right'}[]}}
 */
export function explainPrediction(tree, features) {
  const path = []
  let node = tree
  while (node && node.feature !== undefined) {
    const value = features[node.feature]
    const direction = value <= node.threshold ? 'left' : 'right'
    path.push({
      feature: node.featureName,
      value,
      threshold: node.threshold,
      direction,
    })
    node = direction === 'left' ? node.left : node.right
  }
  return { label: node?.label ?? null, path }
}
